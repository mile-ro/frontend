"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { landmarkNames, christmasLandmark } from "@/entities/christmas-map/landmark";
import { UNLOCK_AT, cityCount, isUnlocked } from "@/entities/christmas-map/unlock";
import { isInTransit, type MapPin, type MileMap } from "@/entities/christmas-map/model";
import { createIsland, type LandmarkPlacement } from "@/entities/christmas-map/island";
import { drawStoryCard } from "@/shared/lib/story-card";
import { CaptureView } from "@/shared/ui";
import { useBackToClose } from "@/shared/lib/back-to-close";
import { api, isApiError } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";
import styles from "./MapScene.module.css";

const districtCode=z.string().regex(/^\d{5}$/);
const kindKey=z.string().regex(/^[0-3]$/);
const layoutSchema=z.object({
  placements:z.record(kindKey,z.object({code:districtCode,site:z.number().int().nonnegative().nullable(),turn:z.number().int().min(0).max(3)})),
  grown:z.array(kindKey),
});
type Layout=z.infer<typeof layoutSchema>;
const EMPTY_LAYOUT:Layout={placements:{},grown:[]};
const saveChains=new Map<string,Promise<unknown>>(); // 지도 id → 마지막 저장 요청. 저장은 한 줄로 이어서 보낸다
/**
 * /map 의 3D 지도. 지도 그림과 3D 전용 도구(랜드마크 보관함 · 스토리 카드)만 그려요.
 * 데이터 조회 · 헤더 · 「편지 받기」 · 편지 팝업은 MyMapPage 가 맡아요 (2D 지도 MapCanvas 와 같은 자리).
 * - onPinClick: 도착한 편지 오브제를 누르면 불려요. 주인이고 열 수 있는 때만 넘겨요 (MapCanvas 와 같은 규칙)
 * - focusLetterId: 지금 보는 편지. 지도가 그 편지의 지역으로 가요 (null 이면 전체)
 * - onEditingChange: 보관함 · 카드 화면이 열리면 true. 그동안 MyMapPage 가 헤더 · 버튼을 숨겨요
 * - tools: false 면 보관함 · 스토리 카드 버튼을 안 그려요 (친구가 보는 지도처럼 구경만 하는 화면)
 */
export function MapScene({data:mapData,focusLetterId=null,onPinClick,onEditingChange,tools=true}:{
  data:MileMap;focusLetterId?:number|null;onPinClick?:(pins:MapPin[])=>void;onEditingChange?:(editing:boolean)=>void;tools?:boolean;
}){
  const mapId=mapData.milemapId;
  // 3D 섬은 출발 지역이 있어야 그릴 수 있어요. 봉인된 편지는 항상 있지만 타입이 null 을 허용해서 주인 지역으로 대신해요(순서는 그대로)
  const data=useMemo(()=>({...mapData,pins:mapData.pins.map(pin=>({...pin,departureSigunguCode:pin.departureSigunguCode??mapData.ownerSigunguCode}))}),[mapData]);
  // 장면(WebGL)을 다시 만들지 정하는 키. 3D 에 쓰는 값만 담아서, 스티커 주소(presigned URL)처럼 3D 에 안 쓰는 값이 바뀌어도 장면을 새로 만들지 않는다.
  const sceneKey=useMemo(()=>JSON.stringify([data.ownerSigunguCode,data.isOwner,data.pins.map(p=>[p.envelopeDesign,p.departureSigunguCode,p.departedAt,p.arrivedAt,p.openedAt,p.letterId])]),[data]);
  const pinClick=useRef(onPinClick);
  useEffect(()=>{pinClick.current=onPinClick;}); // 3D 장면은 data 가 바뀔 때만 다시 만들어요. 콜백은 ref 로 최신 것을 불러요
  // 지도에 놓을 수 있는 지역 = 편지가 도착한 지역. 이동 중인 편지의 지역은 제외 (해금 점수는 아래 score 에서 따로 센다).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sceneKey 가 data 에서 3D 에 쓰는 값을 대신한다 (스티커 주소 등 안 쓰는 값이 바뀔 때는 다시 만들지 않는다)
  const regions=useMemo(()=>[...new Set(data.pins.filter(pin=>!isInTransit(pin)).map(pin=>pin.departureSigunguCode))],[sceneKey]);
  // 해금 점수는 서버가 센다: 편지가 온 서로 다른 시 · 군 수 + 서로 다른 보낸 사람 10명 이상이 보낸 시 · 군 수(이동 중인 편지도 포함).
  // 구서버(unlockScore 없음)에서는 시 · 군 수만 직접 센다. 지도에 놓는 것은 도착한 지역(위 regions)에서만 해요
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sceneKey 가 data 에서 3D 에 쓰는 값을 대신한다 (스티커 주소 등 안 쓰는 값이 바뀔 때는 다시 만들지 않는다)
  const score=useMemo(()=>data.unlockScore??cityCount(data.pins.map(pin=>pin.departureSigunguCode)),[sceneKey,data.unlockScore]);
  const unlocked=(kind:number)=>isUnlocked(kind,score);
  // 장식 배치는 주인만 서버에서 읽고 쓴다. 저장 중이거나 방금 바꾼 값은 edited에 두고, 나머지는 서버 응답을 그대로 쓴다.
  const layoutQuery=useQuery({queryKey:queryKeys.landmarks(mapId),enabled:!!mapId && data.isOwner,retry:false,
    queryFn:({signal})=>api.get(endpoints.landmarks(mapId),layoutSchema,{signal})});
  const [edited,setEdited]=useState<Layout|null>(null);
  const collection=edited??layoutQuery.data??EMPTY_LAYOUT;
  const {placements,grown}=collection;
  const [inventoryOpen,setInventoryOpen]=useState(false);
  const [stage,setStage]=useState<"shelf"|"place"|"done">("shelf");
  // 인앱 브라우저에서 뒤로 가기를 누르면 보관함만 닫고 지도에 남는다
  useBackToClose(inventoryOpen,()=>{setInventoryOpen(false);setStage("shelf");});
  const [options,setOptions]=useState<{selectedSite:number|null;choices:number[];replaces:Record<number,number>}>({selectedSite:null,choices:[],replaces:{}});
  // 빈자리를 누르면 바로 놓는다. 다른 랜드마크가 있는 자리면 교체할지 먼저 묻는다.
  const [replaceAsk,setReplaceAsk]=useState<{site:number;kind:number;by:number;code:string}|null>(null); // by · code: 물은 때의 종류 · 지역. 달라지면 옛 질문은 보이지 않는다
  const [dropPoint,setDropPoint]=useState<{x:number;z:number}|null>(null);
  const [site,setSite]=useState<number|null>(null);
  const [turn,setTurn]=useState(0);
  const [editing,setEditing]=useState<number|null>(null);
  const [destination,setDestination]=useState(data.ownerSigunguCode);
  const [saveError,setSaveError]=useState(false);
  const destinations=regions;
  const previewKind=stage==="place" && data.isOwner && editing!==null && unlocked(editing) ? editing : null;
  const placeOnMap=useRef<(values:Record<string,LandmarkPlacement>,kind:number|null,growth:number,keepView:boolean,point:{x:number;z:number}|null)=>void>(()=>{});
  // 기존 배치를 읽기 전에(또는 읽기에 실패하고) 저장하면 빈 배치로 서버의 배치를 덮어쓰게 되므로, 읽은 뒤에만 편집한다.
  const layoutReady=layoutQuery.isSuccess;
  // 저장 요청은 한 줄로 이어서 보낸다. 빠르게 배치 · 회수해도 서버에 마지막 편집이 마지막으로 닿는다.
  // 화면을 나갔다 다시 들어와도 앞 요청 뒤에 보내도록 지도마다 모듈 전역으로 둔다.
  const queryClient=useQueryClient();
  function save(kind:number,code:string|null,site:number|null,replaceKind:number|null){
    if(!layoutReady || !data.isOwner || !mapId || !unlocked(kind) || (code && !destinations.includes(code)))return;
    if(code && site===null)return;
    const next={...placements};
    if(code && replaceKind!==null)delete next[replaceKind];
    if(code)next[kind]={code,site,turn};else delete next[kind];
    const updated={placements:next,grown:code?[...new Set([...grown,String(kind)])]:grown};
    setReplaceAsk(null);setEdited(updated);if(!code)setStage("shelf");
    const chain=(saveChains.get(mapId)??Promise.resolve())
      .then(()=>api.put(endpoints.landmarks(mapId),updated,layoutSchema))
      // 성공하면 쿼리 캐시도 새 값으로 바꿔서, 다시 들어왔을 때 옛 배치가 저장분을 덮어쓰지 않게 한다
      .then(saved=>{queryClient.setQueryData(queryKeys.landmarks(mapId),saved);setSaveError(false);setStage(s=>s==="place"?"done":s);},e=>{
        setSaveError(true);
        if(isApiError(e,"NO_SESSION"))void queryClient.invalidateQueries({queryKey:queryKeys.me}); // 쿠키를 잃었어요 → 내 지도 화면이 C09 로 보낸다
      });
    saveChains.set(mapId,chain);
  }
  // 빈자리 클릭은 지도 세팅(placeOnMap)에서 오래 살아 있으므로, 매 렌더마다 최신 값을 가리키게 둔다.
  const spotPick=useRef<(site:number,replaces:number|null)=>void>(()=>{});
  useEffect(()=>{
    spotPick.current=(spot,replaces)=>{
      if(editing===null)return;
      if(replaces!==null){setReplaceAsk({site:spot,kind:replaces,by:editing,code:destination});return;}
      save(editing,destination,spot,null);
    };
  });
  const [landmarkName,setLandmarkName]=useState<string|null>(null);
  const chooseRegion=useRef<(code:string|null)=>void>(()=>{});
  const gallery=useRef<HTMLDivElement>(null);
  const dragIcon=useRef<HTMLImageElement>(null);
  const overview=useRef<()=>void>(()=>{});
  const [dropHint,setDropHint]=useState("");
  const spotLayer=useRef<HTMLDivElement>(null);
  const labels=useRef<HTMLDivElement>(null);
  const focusCamera=useRef<(code:string|null)=>void>(()=>{});
  const canvasRef=useRef<HTMLCanvasElement>(null);
  // 지도 한 장면을 PNG 주소로 바꾼다. 효과(useEffect)가 그리기 함수를 채운다.
  const snapshot=useRef<()=>string>(()=>"");
  const [card,setCard]=useState<string|null>(null);
  const [cardBusy,setCardBusy]=useState(false);
  const [cardError,setCardError]=useState(false);
  const cardUrl=useRef<string|null>(null); // 화면을 떠나거나 생성이 늦게 끝나도 블롭 주소를 풀어 주려고 따로 들고 있는다
  const cardGone=useRef(false);
  useEffect(()=>{cardGone.current=false;return()=>{cardGone.current=true;if(cardUrl.current)URL.revokeObjectURL(cardUrl.current);};},[]);
  function closeCard(){if(cardUrl.current)URL.revokeObjectURL(cardUrl.current);cardUrl.current=null;setCard(null);}
  // 3D 를 못 그리는 브라우저(WebGL 꺼짐 · 자원 부족 · 컨텍스트 손실)에서는 빈 화면 대신 안내와 다시 시도 버튼을 보여 준다
  const [glFailed,setGlFailed]=useState(false);
  const [glAttempt,setGlAttempt]=useState(0);
  const tooling=inventoryOpen||card!==null; // 3D 도구 화면이 열려 있음
  useEffect(()=>{onEditingChange?.(tooling);},[tooling,onEditingChange]);
  useEffect(()=>()=>onEditingChange?.(false),[onEditingChange]); // 지도가 사라지면 숨겼던 헤더 · 버튼을 되돌려요
  async function makeCard(){
    setCardBusy(true);setCardError(false);
    try{
      const blob=await drawStoryCard({eyebrow:data.name+" 마일섬",title:`편지 ${data.letterCount}통`,imageSrc:snapshot.current()},document.documentElement);
      if(cardGone.current)return; // 만드는 사이에 화면을 떠났으면 주소를 만들지 않는다
      cardUrl.current=URL.createObjectURL(blob);
      setCard(cardUrl.current);
    }catch{setCard(null);setCardError(true);}
    setCardBusy(false);
  }
  useEffect(()=>{
    const canvas=canvasRef.current;
    if(!canvas)return;
    let renderer:THREE.WebGLRenderer;
    try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});}
    catch{queueMicrotask(()=>setGlFailed(true));return;} // 못 만들면 아래 안내 화면으로 (이 효과는 다시 시도 때 다시 돈다)
    const glLost=(e:Event)=>{e.preventDefault();setGlFailed(true);};
    canvas.addEventListener("webglcontextlost",glLost);
    // 모바일 배터리·발열을 위해 픽셀 비율 상한을 1.5로 낮춘다(1.75 → 1.5)
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    const scene=new THREE.Scene();
    const {group:island,animate,select,selectionOutline,placeLandmarks,updateSightlines,districtCodeAt}=createIsland(data.ownerSigunguCode,data.pins,data.isOwner);
    snapshot.current=()=>{renderer.render(scene,camera);return canvas!.toDataURL("image/png");};

    scene.add(island,new THREE.HemisphereLight(0xfffae9,0x998060,1.6));
    const sun=new THREE.DirectionalLight(0xffe3af,2.1);
    sun.position.set(-4,7,3);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.015;scene.add(sun);
    const camera=new THREE.OrthographicCamera();camera.position.set(.15,8,7);camera.lookAt(0,.1,0);
    const controls=new OrbitControls(camera,canvas);
    controls.enablePan=false;controls.enableDamping=true;controls.minZoom=.8;controls.maxZoom=4;
    controls.maxPolarAngle=Math.PI*.53;
    const cameraHome=camera.position.clone();
    const refreshSightlines=()=>updateSightlines(camera);
    controls.addEventListener("change",refreshSightlines);
    let previewing=false;
    let framedRegion:string|null=null;
    let activeKind:number|null=null;
    let drag:{id:number;startX:number;startY:number;moving:boolean;source:HTMLElement}|null=null;
    const root=canvas.parentElement!;
    const ghost=document.createElement("img");
    ghost.className=styles.dragGhost;ghost.alt="";ghost.hidden=true;root.appendChild(ghost);
    const regionButtons=new Map<string,HTMLButtonElement>();
    let focusDrop=false;
    let suppressSpotClick=false;
    function positionTargets(){
      const w=canvas!.clientWidth,h=canvas!.clientHeight;
      for(const {button,position} of spots){
        const v=island.localToWorld(position.clone()).project(camera);
        button.style.left=(1+v.x)*w/2+"px";button.style.top=(1-v.y)*h/2+"px";
      }
      for(const {marker,code} of tags){
        const button=regionButtons.get(code);
        if(!button || !marker.userData.region)continue;
        const v=marker.getWorldPosition(new THREE.Vector3());v.y+=.65;v.project(camera);
        button.style.left=(1+v.x)*w/2+"px";button.style.top=((1-v.y)*h/2-9)+"px";
      }
    }
    overview.current=()=>{
      controls.target.set(0,0,0);camera.position.copy(cameraHome);camera.zoom=1;
      camera.updateProjectionMatrix();controls.update();positionTargets();
    };
    function pickRegion(code:string,spot:number|null=null,point:{x:number;z:number}|null=null){
      focusDrop=true;setDropPoint(point);setDropHint("");setDestination(code);setSite(spot);
    }
    let spots:{button:HTMLButtonElement;position:THREE.Vector3}[]=[];
    placeOnMap.current=(values,kind,growth,keepView,point)=>{
      cancelDrag();activeKind=kind;regionButtons.clear();
      if(dragIcon.current && kind!==null){
        dragIcon.current.src=gallery.current?.querySelector<HTMLImageElement>('img[data-kind="'+kind+'"]')?.src??"";
      }
      const {target,selectedSite,spots:available}=placeLandmarks(values,kind,growth,point);
      const replaces:Record<number,number>={};
      for(const spot of available)if(spot.replaces!==null)replaces[spot.id]=spot.replaces;
      setOptions({selectedSite,choices:available.map(spot=>spot.id),replaces});
      spotLayer.current?.replaceChildren();
      spots=[];
      available.forEach(({id,position,replaces:occupant},index)=>{
        const button=document.createElement("button");
        button.type="button";button.className=styles.spot;
        button.textContent=occupant===null?"+":"↺";
        button.setAttribute("aria-label",(occupant===null?"빈자리 ":"교체 가능한 자리 ")+(index+1));
        button.setAttribute("aria-pressed",String(selectedSite===id));
        button.dataset.site=String(id);
        button.onclick=()=>{if(!suppressSpotClick)spotPick.current(id,occupant);};
        spotLayer.current?.appendChild(button);spots.push({button,position});
      });
      const region=kind===null?null:values[kind]?.code;
      if(kind!==null){
        for(const marker of island.children.filter(o=>o.userData.region)){
          const code=String(marker.userData.region);
          const button=document.createElement("button");
          button.type="button";button.className=styles.dropRegion;
          button.textContent=regionLabel(code);button.dataset.dropRegion=code;
          button.setAttribute("aria-label",regionLabel(code)+"에 배치");
          button.setAttribute("aria-pressed",String(code===region));
          button.onclick=()=>pickRegion(code);
          spotLayer.current?.appendChild(button);regionButtons.set(code,button);
        }
      }
      if(target && (focusDrop || (framedRegion && region!==framedRegion))){
        controls.target.copy(target);controls.target.y+=.18;
        camera.position.copy(cameraHome).add(controls.target);camera.zoom=3.7;
      }else if(target && region!==framedRegion){
        controls.target.set(0,0,0);camera.position.copy(cameraHome);camera.zoom=1;
      }else if(!target && !keepView && (previewing || framedRegion)){
        controls.target.set(0,0,0);camera.position.copy(cameraHome);camera.zoom=1;
      }
      focusDrop=false;
      if(!keepView)framedRegion=region;
      previewing=kind!==null;camera.updateProjectionMatrix();controls.update();refreshSightlines();positionTargets();
    };
    const markers=island.children.filter(child=>child.userData.home || child.userData.region);
    const container=labels.current!;
    const selectedTag=document.createElement("span");
    const leader=document.createElement("i");
    leader.className=styles.selectionLeader;
    container.append(leader,selectedTag);
    let outline:THREE.Vector3[]=[];
    let selectedCode:string|null=null;
    function clearCallout(){
      outline=[];selectedCode=null;
      selectedTag.hidden=true;leader.hidden=true;controls.maxZoom=4;
    }
    clearCallout();
    const tags=markers.map(marker=>{
      const code=marker.userData.home??marker.userData.region;
      const tag=document.createElement("span");tag.textContent=regionLabel(code);
      container.appendChild(tag);return {marker,tag,code};
    });
    focusCamera.current=code=>{
      clearCallout();setLandmarkName(null);
      const marker=tags.find(t=>t.code===code)?.marker;
      if(!marker){controls.target.set(0,0,0);camera.position.copy(cameraHome);camera.zoom=1;}
      else{controls.target.copy(marker.position);controls.target.z+=1.8;
        camera.position.copy(cameraHome).add(controls.target);camera.zoom=1.5;}
      camera.updateProjectionMatrix();controls.update();
    };
    chooseRegion.current=code=>{
      const center=select(code);
      if(!center || !code){focusCamera.current(null);return;}
      selectedCode=code;
      outline=selectionOutline(code);
      selectedTag.textContent=regionLabel(code);
      const hasLetters=data.pins.some(pin=>!isInTransit(pin) && pin.departureSigunguCode===code);
      let zoom=2.8;
      if(outline.length && !hasLetters){
        const bounds=new THREE.Box3().setFromPoints(outline);
        bounds.getCenter(center);
        const size=bounds.getSize(new THREE.Vector3());
        controls.maxZoom=8;
        // Frame small districts with enough surrounding land to keep their location legible.
        const targetWidth=Math.min(canvas!.clientWidth*.34,168);
        const pixelsPerUnit=canvas!.clientWidth/(camera.right-camera.left);
        zoom=THREE.MathUtils.clamp(targetWidth/(Math.max(size.x,size.z*.8)+.032)/pixelsPerUnit,2.8,controls.maxZoom);
      }else controls.maxZoom=4;
      controls.target.copy(center);
      camera.position.copy(cameraHome).add(center);
      camera.zoom=zoom;camera.updateProjectionMatrix();controls.update();
      setLandmarkName(regionLabel(code));
    };
    // Render shelf thumbnails from the same meshes that stand on the map.
    const iconScene=new THREE.Scene();
    iconScene.add(new THREE.HemisphereLight(0xfff5df,0xa69279,2));
    const key=new THREE.DirectionalLight(0xffecd7,2);key.position.set(-2,4,3);iconScene.add(key);
    const iconCamera=new THREE.OrthographicCamera(-.58,.58,.58,-.58,.01,10);
    iconCamera.position.set(.55,1.1,2.2);iconCamera.lookAt(0,.46,0);
    renderer.setSize(64,64,false);
    if(tools)landmarkNames.forEach((_,kind)=>{ // 구경만 하는 지도(친구)는 보관함이 없어 썸네일을 만들지 않는다
      const copy=christmasLandmark(kind);iconScene.add(copy);
      renderer.render(iconScene,iconCamera);
      const img=gallery.current?.querySelector<HTMLImageElement>(`img[data-kind="${kind}"]`);
      if(img)img.src=canvas.toDataURL();
      iconScene.remove(copy);copy.geometry.dispose();copy.material.dispose();
    });
    const terrain=island.children.find(o=>o.userData.terrain)!;
    function rayAt(x:number,y:number){
      const rect=canvas!.getBoundingClientRect();
      const ray=new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height),camera);
      return ray;
    }
    function dropRegion(x:number,y:number){
      const over=document.elementFromPoint(x,y);
      const label=over?.closest<HTMLElement>("[data-drop-region]");
      if(label)return label.dataset.dropRegion;
      if(over?.closest("[data-site]"))return framedRegion??undefined;
      if(over!==canvas)return;
      const hit=rayAt(x,y).intersectObject(terrain)[0];
      if(hit){
        const local=island.worldToLocal(hit.point.clone());
        const code=districtCodeAt(local.x,local.z);
        if(regionButtons.has(code))return code;
      }
    }
    function beginDrag(e:PointerEvent){
      if(activeKind===null || drag || !e.isPrimary || e.button!==0)return;
      const el=e.target;
      if(!(el instanceof HTMLElement))return;
      const fromModel=el===canvas && rayAt(e.clientX,e.clientY).intersectObject(island,true).some(hit=>hit.object.userData.preview);
      suppressSpotClick=false;
      if(!fromModel && !el.closest("[data-drag-landmark]") && !el.closest("."+styles.spot+'[aria-pressed="true"]'))return;
      e.stopPropagation();
      drag={id:e.pointerId,startX:e.clientX,startY:e.clientY,moving:false,source:el};
      el.setPointerCapture(e.pointerId);
      ghost.src=gallery.current?.querySelector<HTMLImageElement>('img[data-kind="'+activeKind+'"]')?.src??"";
      controls.enabled=false;
    }
    function dragMove(e:PointerEvent){
      if(!drag || drag.id!==e.pointerId)return;
      if(!drag.moving && Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<5)return;
      if(!drag.moving){
        overview.current();
      }
      drag.moving=true;ghost.hidden=false;
      ghost.style.left=e.clientX+"px";ghost.style.top=e.clientY+"px";
      const code=dropRegion(e.clientX,e.clientY);
      for(const [key,button] of regionButtons)button.toggleAttribute("data-over",key===code);
    }
    function cancelDrag(){
      const current=drag;drag=null;ghost.hidden=true;controls.enabled=true;
      if(current?.source.hasPointerCapture(current.id))current.source.releasePointerCapture(current.id);
      for(const button of regionButtons.values())button.removeAttribute("data-over");
    }
    function endDrag(e:PointerEvent){
      if(!drag || drag.id!==e.pointerId)return;
      const code=drag.moving?dropRegion(e.clientX,e.clientY):null;
      const spot=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-site]");
      if(drag.moving){
        suppressSpotClick=true;
        if(code){
          const hit=rayAt(e.clientX,e.clientY).intersectObject(terrain)[0];
          const at=hit && island.worldToLocal(hit.point.clone());
          pickRegion(code,spot?Number(spot.dataset.site):null,at && districtCodeAt(at.x,at.z)===code?{x:at.x,z:at.z}:null);
        }
        else setDropHint("편지를 받은 지역 이름이나 금빛 자리에 놓아 주세요.");
      }
      cancelDrag();
    }
    function lostDrag(e:PointerEvent){if(drag?.id===e.pointerId)cancelDrag();}
    root.addEventListener("pointerdown",beginDrag,true);
    root.addEventListener("pointermove",dragMove,true);
    root.addEventListener("pointerup",endDrag,true);
    root.addEventListener("pointercancel",lostDrag,true);
    root.addEventListener("lostpointercapture",lostDrag,true);
    let start:{id:number;x:number;y:number}|null=null;
    function down(e:PointerEvent){
      start=e.isPrimary?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
    }
    function move(e:PointerEvent){
      if(start && Math.hypot(start.x-e.clientX,start.y-e.clientY)>7)start=null;
    }
    function cancel(){start=null;}
    function up(e:PointerEvent){
      if(!start || start.id!==e.pointerId)return;
      if(previewing){
        const code=dropRegion(e.clientX,e.clientY);
        start=null;if(code)pickRegion(code);return;
      }
      start=null;
      const hits=rayAt(e.clientX,e.clientY).intersectObject(island,true).filter(({object})=>{
        for(let node:THREE.Object3D|null=object;node;node=node.parent){
          if(!node.visible)return false;
        }
        return true;
      });
      const front=hits[0]?.object;
      const hit=front instanceof THREE.Mesh && front.userData.landmark && front.material.transparent
        ? hits.find(({object})=>object.userData.region || object.userData.pinIndex!==undefined)??hits[0]
        : hits[0];
      if(!hit)return;
      const landmark=hit.object;
      const pinIndex=landmark.userData.pinIndex;
      if(typeof pinIndex==="number"){
        const pin=data.pins[pinIndex];
        if(pin.letterId!==null)pinClick.current?.([pin]);
        return;
      }
      const code=landmark.userData.landmark??landmark.userData.region??landmark.parent?.userData.home;
      if(code){
        chooseRegion.current(code);
      }else if(hit.object.userData.terrain){
        const p=island.worldToLocal(hit.point.clone());
        const code=districtCodeAt(p.x,p.z);
        chooseRegion.current(code);
      }
    }
    canvas.addEventListener("pointerdown",down);canvas.addEventListener("pointermove",move);
    canvas.addEventListener("pointerup",up);canvas.addEventListener("pointercancel",cancel);
    let cw=canvas.clientWidth,ch=canvas.clientHeight; // 매 프레임 clientWidth 를 읽으면 쓰기와 번갈아 강제 레이아웃이 일어나서, 크기가 바뀔 때만 읽는다
    const resize=()=>{
      const w=cw=canvas.clientWidth,h=ch=canvas.clientHeight,span=Math.max(7.3,11*w/h);
      Object.assign(camera,{left:-span/2,right:span/2,top:span*h/w/2,bottom:-span*h/w/2});
      camera.updateProjectionMatrix();renderer.setSize(w,h,false);
    };
    resize();const observer=new ResizeObserver(resize);observer.observe(canvas);
    const particles=new Float32Array(210*3);
    for(let i=0;i<particles.length;i++)particles[i]=(Math.random()-.5)*9;
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.BufferAttribute(particles,3));
    const dust=new THREE.Points(geo,new THREE.PointsMaterial({size:.025,color:0xffefc8,transparent:true,opacity:.7}));scene.add(dust);
    // 화면 밖(스크롤로 가려짐, 다른 탭 등)이면 그리지 않는다. 다시 보이면 바로 이어 그린다.
    let onScreen=true;
    const visibility=new IntersectionObserver(([entry])=>{onScreen=entry.isIntersecting;});
    visibility.observe(canvas);
    renderer.setAnimationLoop(time=>{
      if(!onScreen)return;
      animate(time/1000);
      dust.position.y=-.18*Math.sin(time*.00035);dust.rotation.y=.09*Math.sin(time*.00015);
      controls.update();island.position.y=previewing?0:.035*Math.sin(time*.001);renderer.render(scene,camera);
      if(previewing)positionTargets();
      const occupied:{x:number;y:number}[]=[];
      if(outline.length){
        const projected=new THREE.Vector3();
        let edgeX=0,edgeY=Infinity;
        for(const point of outline){
          projected.copy(point).applyMatrix4(island.matrixWorld).project(camera);
          const y=(1-projected.y)*ch/2;
          if(y<edgeY){edgeY=y;edgeX=(1+projected.x)*cw/2;}
        }
        const x=THREE.MathUtils.clamp(edgeX+22,60,cw-60),y=edgeY-24;
        selectedTag.hidden=false;leader.hidden=false;
        selectedTag.style.left=x+"px";selectedTag.style.top=y+"px";
        leader.style.left=edgeX+"px";leader.style.top=edgeY+"px";
        leader.style.width=Math.hypot(x-edgeX,y-edgeY)+"px";
        leader.style.transform="rotate("+Math.atan2(y-edgeY,x-edgeX)+"rad)";
        occupied.push({x,y});
      }else{selectedTag.hidden=true;leader.hidden=true;}
      for(const {marker,tag,code} of tags){
        if(outline.length && code===selectedCode){tag.hidden=true;continue;}
        const v=marker.getWorldPosition(new THREE.Vector3());v.y+=marker.userData.home?1.22*marker.scale.y:.65;v.project(camera);
        const x=(1+v.x)*cw/2,y=(1-v.y)*ch/2;
        tag.hidden=occupied.some(p=>Math.abs(p.x-x)<75 && Math.abs(p.y-y)<22);
        if(!tag.hidden){tag.style.left=x+"px";tag.style.top=y+"px";occupied.push({x,y});}
      }
    });
    return ()=>{canvas.removeEventListener("webglcontextlost",glLost);cancelDrag();ghost.remove();
      root.removeEventListener("pointerdown",beginDrag,true);root.removeEventListener("pointermove",dragMove,true);
      root.removeEventListener("pointerup",endDrag,true);root.removeEventListener("pointercancel",lostDrag,true);
      root.removeEventListener("lostpointercapture",lostDrag,true);
      container.replaceChildren();controls.dispose();canvas.removeEventListener("pointerdown",down);
      canvas.removeEventListener("pointermove",move);canvas.removeEventListener("pointerup",up);
      canvas.removeEventListener("pointercancel",cancel);observer.disconnect();visibility.disconnect();renderer.setAnimationLoop(null);scene.traverse(o=>{
      if(o instanceof THREE.InstancedMesh)o.dispose();
      if(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}
    });sun.shadow.dispose();renderer.dispose();};
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sceneKey 가 data 에서 3D 에 쓰는 값을 대신한다 (스티커 주소 등 안 쓰는 값이 바뀔 때는 다시 만들지 않는다)
  },[sceneKey,glAttempt,tools]);
  // 장면을 만드는 효과보다 뒤에 둬야, 장면이 새로 만들어진 같은 렌더에서도 새 카메라 함수로 포커스한다
  useEffect(()=>{
    // focusLetterId 가 없으면(친구 지도 등) 전체 보기. 편지 번호가 없는 핀(null)과 우연히 일치하지 않게 먼저 거른다
    focusCamera.current(focusLetterId===null?null:data.pins.find(pin=>pin.letterId===focusLetterId)?.departureSigunguCode??null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sceneKey 가 data 에서 3D 에 쓰는 값을 대신한다 (스티커 주소 등 안 쓰는 값이 바뀔 때는 다시 만들지 않는다)
  },[sceneKey,focusLetterId,glAttempt]);
  useEffect(()=>{
    const shown=Object.fromEntries(Object.entries(placements).filter(([kind,p])=>isUnlocked(Number(kind),score) && regions.includes(p.code)));
    if(previewKind!==null)shown[previewKind]={code:destination,site,turn};
    placeOnMap.current(shown,previewKind,grown.length,stage==="done",dropPoint);
  },[sceneKey,regions,score,placements,previewKind,destination,site,turn,grown,stage,dropPoint,glAttempt]);
  function selectItem(kind:number){
    const saved=placements[kind];
    setDropPoint(null);setDropHint("");setEditing(kind);
    setDestination(saved && regions.includes(saved.code)?saved.code:regions[0]??"");
    setSite(saved?.site??null);setTurn(saved?.turn??0);
  }
  function changeRegion(offset:number){
    const i=(regions.indexOf(destination)+offset+regions.length)%regions.length;
    setDropPoint(null);setDropHint("");setDestination(regions[i]);setSite(null);setReplaceAsk(null);
  }
  return <div className={styles.screen}><canvas key={glAttempt} className={styles.canvas} ref={canvasRef} role="img" aria-label={`${data.name}의 마일섬. 편지 ${data.letterCount}통`}/>
    {/* 3D 는 화면을 눌러야만 지역 · 편지가 열려서, 키보드 · 스크린리더용 목록을 따로 둔다 (화면에는 안 보임) */}
    <ul className={glFailed?styles.glList:styles.srOnly} aria-label="편지가 도착한 지역">
      {regions.map(code=><li key={code}>
        <button type="button" onClick={()=>chooseRegion.current(code)}>{regionLabel(code)} 편지 {data.pins.filter(p=>!isInTransit(p)&&p.departureSigunguCode===code).length}통 보기</button>
        {onPinClick && data.pins.filter(p=>!isInTransit(p)&&p.departureSigunguCode===code&&p.letterId!==null).map(p=>
          <button key={p.letterId} type="button" onClick={()=>pinClick.current?.([p])}>{p.senderNickname} 님의 편지 열기</button>)}
      </li>)}
    </ul>
    <div ref={spotLayer} className={styles.spotLayer} />
    {glFailed && <div className={styles.glFailed} role="alert">
      <p>이 기기에서는 3D 지도를 그리지 못했어요</p>
      <button type="button" onClick={()=>{setGlFailed(false);setGlAttempt(n=>n+1);}}>다시 시도</button>
    </div>}
    {/* 인앱 브라우저는 파일 저장 · 공유가 막힐 수 있어서, 화면 가득 크게 띄워 캡처하게 한다 (다른 스토리 카드 화면과 같은 방식) */}
    {card && <CaptureView src={card} alt="스토리에 올릴 마일섬 카드 1080×1920" hint="화면을 캡처해서 스토리에 올려 주세요" onClose={closeCard} />}
    {cardError && <small className={styles.cardError} role="status">카드를 만들지 못했어요. 스토리 카드 버튼을 다시 눌러 주세요.</small>}
    {tools && !glFailed && <div className={styles.tools}>
    {!inventoryOpen && card===null && <button type="button" className={styles.cardToggle} disabled={cardBusy} onClick={makeCard}>{cardBusy?"만드는 중":"스토리 카드"}</button>}
    {!inventoryOpen && <button type="button" className={styles.inventoryToggle} aria-controls="landmark-inventory"
      onClick={()=>{chooseRegion.current(null);setStage("shelf");setInventoryOpen(true);selectItem(0);}}>랜드마크 보관함</button>}
    </div>}
    {landmarkName && !inventoryOpen && <button className={styles.landmarkBack} onClick={()=>chooseRegion.current(null)} aria-label={landmarkName+" · 전체 지도 보기"}>전체 지도 보기</button>}
    {inventoryOpen && <div className={styles.buildHud}>
      <div className={styles.regionPill}>{stage==="shelf"?"랜드마크 보관함":<>
        {stage==="place" && regions.length>1 && <button aria-label="이전 지역" onClick={()=>changeRegion(-1)}>‹</button>}
        {regionLabel(destination)}
        {stage==="place" && regions.length>1 && <button aria-label="다음 지역" onClick={()=>changeRegion(1)}>›</button>}
      </>}</div>
      {stage==="place" && <button className={styles.allRegions} onClick={()=>overview.current()}>전체 지도</button>}
      <button className={styles.round} aria-label={stage==="shelf"?"보관함 닫기":"보관함으로 돌아가기"} onClick={()=>{
        if(stage==="shelf")setInventoryOpen(false);
        setStage("shelf");
      }}>{stage==="shelf"?"×":"↶"}</button>
    </div>}
    {stage==="done" && inventoryOpen && <div className={styles.toast} role="status">✦　배치 완료</div>}
    <section id="landmark-inventory" hidden={!inventoryOpen} className={styles.tray} aria-label="랜드마크 보관함">
      <div className={styles.handle}/>
      <h2>{stage==="place" && <span data-drag-landmark="" className={styles.dragHandle} title="지도 위로 끌어 놓기">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={dragIcon} alt="끌어서 옮길 랜드마크" draggable={false} width="42" height="42"/>
      </span>}{stage==="shelf"?"랜드마크 보관함":editing!==null?landmarkNames[editing]:""}</h2>
      <p>{stage==="shelf"?"모델 4종 중 "+UNLOCK_AT.filter(n=>score>=n).length+"종 열림"+(regions.length?"":" · 편지가 도착하면 지도에 놓을 수 있어요"):
        stage==="done"?regionLabel(destination)+"에 배치했어요.":
        dropHint?dropHint:options.choices.length?"모델을 지역 이름 위로 끌어 놓거나 지역을 눌러 주세요.":"빈자리가 부족해요. 지도에서 다른 지역을 눌러 주세요."}</p>
      <div ref={gallery} hidden={stage!=="shelf"} className={styles.cards}>
        {landmarkNames.map((name,kind)=>{
          const open=unlocked(kind);
          return <button key={name} data-locked={!open} aria-label={name+(open?"":" · 잠김")} aria-pressed={editing===kind} onClick={()=>selectItem(kind)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-kind={kind} alt="" width="52" height="52"/>
            {open?(placements[kind]?"배치됨 · ":""):"잠김 · "}{["통나무집","눈사람","종탑","가로등"][kind]}
          </button>;
        })}
      </div>
      {editing!==null && (stage==="shelf"?unlocked(editing)?
        data.isOwner && <div className={styles.actions}>
          {placements[editing] && <button onClick={()=>save(editing,null,null,null)}>회수</button>}
          <button className={styles.primary} disabled={!regions.length || !layoutReady} onClick={()=>setStage("place")}>{placements[editing]?"다시 옮기기":"배치 시작"}</button>
        </div>:
        <details key={editing} open><summary>잠금 해제 조건</summary><p>해금 점수가 {UNLOCK_AT[editing]}점 이상이면 열려요. 서로 다른 시·군에서 편지를 받을 때마다 1점, 한 시·군에서 서로 다른 10명이 보내면 1점이 더해져요. (지금 {score}점)</p></details>:
        stage==="place"?<div className={styles.actions}>
          <button disabled={!options.choices.length} onClick={()=>setTurn((turn+1)%4)}>↻ 방향</button>
          <button className={styles.primary} disabled={options.selectedSite===null} onClick={()=>options.selectedSite!==null && spotPick.current(options.selectedSite,options.replaces[options.selectedSite]??null)}>여기에 놓기</button>
        </div>:<div className={styles.actions}><button className={styles.primary} onClick={()=>{selectItem(editing);setStage("place");}}>다시 옮기기</button></div>)}
      {replaceAsk && editing!==null && stage==="place" && replaceAsk.by===editing && replaceAsk.code===destination && <div role="alertdialog" aria-label="교체 확인" className={styles.actions}>
        <p style={{gridColumn:"1 / -1"}}>이미 {landmarkNames[replaceAsk.kind]}이(가) 있는데 교체하시겠습니까?</p>
        <button onClick={()=>setReplaceAsk(null)}>아니요</button>
        <button className={styles.primary} onClick={()=>save(editing,destination,replaceAsk.site,replaceAsk.kind)}>예</button>
      </div>}
      {layoutQuery.isError && <small role="status">저장된 배치를 불러오지 못했어요. <button type="button" onClick={()=>layoutQuery.refetch()}>다시 불러오기</button></small>}
      {saveError && <small role="status">배치를 서버에 저장하지 못했어요. 이번 화면에만 남아 있어요.</small>}
    </section>
    <div ref={labels} hidden={inventoryOpen} className={styles.regionLabels} />
  </div>;
}
