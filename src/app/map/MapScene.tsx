"use client";
import { useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { LetterPopup } from "@/features/christmas-open/ui/LetterPopup";
import { SIGUNGU, regionLabel } from "@/entities/sigungu/lib/regions";
import { landmarkNames, landmarkKind, christmasLandmark } from "@/entities/christmas-map/landmark";
import { isInTransit } from "@/entities/christmas-map/model";
import { createIsland, type LandmarkPlacement } from "@/entities/christmas-map/island";
import { DEFAULT_RAIL, railwaySchema, type RailPoints } from "@/entities/christmas-map/railway";
import { drawStoryCard } from "@/shared/lib/story-card";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import styles from "@/features/christmas-map/MapScene.module.css";

const schema=z.object({isOwner:z.boolean(),status:z.string(),name:z.string(),ownerSigunguCode:z.string(),letterCount:z.number(),pins:z.array(z.object({letterId:z.number().nullable(),senderNickname:z.string(),departureSigunguCode:z.string(),envelopeDesign:z.string().nullable(),envelopeImageUrl:z.string().nullable().default(null),departedAt:z.string().nullish(),arrivedAt:z.string().nullish(),openedAt:z.string().nullish()}))});
const districtCode=z.string().regex(/^\d{5}$/);
const kindKey=z.string().regex(/^[0-3]$/);
const layoutSchema=z.object({
  placements:z.record(kindKey,z.object({code:districtCode,site:z.number().int().nonnegative().nullable(),turn:z.number().int().min(0).max(3)})),
  grown:z.array(kindKey),
});
type Layout=z.infer<typeof layoutSchema>;
const EMPTY_LAYOUT:Layout={placements:{},grown:[]};
const unlockRegions=landmarkNames.map((_,kind)=>SIGUNGU.filter(d=>landmarkKind(d.code)===kind));
const preview:z.infer<typeof schema>={isOwner:false,status:"COLLECTING",name:"겨울 섬",ownerSigunguCode:"26350",letterCount:2,pins:[
  {letterId:null,envelopeImageUrl:null,senderNickname:"산타",departureSigunguCode:"11110",envelopeDesign:"MAIL"},{letterId:null,envelopeImageUrl:null,senderNickname:"산타",departureSigunguCode:"52111",envelopeDesign:"GIFT"}
]};
export default function MapScene(){
  const [client]=useState(()=>new QueryClient());
  const query=useQuery({queryKey:["my-milemap"],retry:false,refetchInterval:30000,queryFn:async({signal})=>{
    const me=await api(endpoints.me,z.object({milemapId:z.string().nullable()}),signal);
    return me.milemapId?{mapId:me.milemapId,map:await api(endpoints.map(me.milemapId),schema,signal)}:null;
  }},client);
  const current=query.data;
  return <MapView key={current?.mapId??"preview"} data={current?.map??preview}
    mapId={current?.mapId} client={client} pending={query.isPending} failed={query.isError} refresh={()=>void query.refetch()}/>;
}

function MapView({data,mapId,client,pending,failed,refresh}:{
  data:z.infer<typeof schema>;mapId?:string;client:QueryClient;pending:boolean;failed:boolean;refresh:()=>void;
}){
  // 받은(도착한) 편지 지역만 배치 대상이고, 랜드마크 해금도 여기서 정한다. 이동 중인 편지는 제외.
  const regions=[...new Set(data.pins.filter(pin=>!isInTransit(pin)).map(pin=>pin.departureSigunguCode))];
  // 장식 배치는 주인만 서버에서 읽고 쓴다. 저장 중이거나 방금 바꾼 값은 edited에 두고, 나머지는 서버 응답을 그대로 쓴다.
  const layoutQuery=useQuery({queryKey:["landmarks",mapId],enabled:!!mapId && data.isOwner,retry:false,
    queryFn:({signal})=>api(endpoints.landmarks(mapId!),layoutSchema,signal)},client);
  const [edited,setEdited]=useState<Layout|null>(null);
  const collection=edited??layoutQuery.data??EMPTY_LAYOUT;
  const {placements,grown}=collection;
  const [inventoryOpen,setInventoryOpen]=useState(false);
  const [stage,setStage]=useState<"shelf"|"place"|"done">("shelf");
  const [options,setOptions]=useState<{selectedSite:number|null;choices:number[];replaces:Record<number,number>}>({selectedSite:null,choices:[],replaces:{}});
  // 빈자리를 누르면 바로 놓는다. 다른 랜드마크가 있는 자리면 교체할지 먼저 묻는다.
  const [replaceAsk,setReplaceAsk]=useState<{site:number;kind:number}|null>(null);
  const [dropPoint,setDropPoint]=useState<{x:number;z:number}|null>(null);
  const [site,setSite]=useState<number|null>(null);
  const [turn,setTurn]=useState(0);
  const [editing,setEditing]=useState<number|null>(null);
  const [destination,setDestination]=useState(data.ownerSigunguCode);
  const [saveError,setSaveError]=useState(false);
  // 기찻길 편집(주인만). draft는 편집 중인 점, saved는 서버에 저장된 점(없으면 기본 경로).
  const railQuery=useQuery({queryKey:["railway",mapId],enabled:!!mapId && data.isOwner,retry:false,
    queryFn:({signal})=>api(endpoints.railway(mapId!),railwaySchema,signal)},client);
  const [railDraft,setRailDraft]=useState<RailPoints|null>(null);
  const [railSel,setRailSel]=useState<number|null>(null);
  const [railSaved,setRailSaved]=useState<RailPoints|null>(null);
  const [railError,setRailError]=useState(false);
  const savedRail:RailPoints|undefined=railSaved ?? (railQuery.data && railQuery.data.points.length ? railQuery.data.points as RailPoints : undefined);
  // 지도 효과(useEffect)는 데이터가 바뀔 때만 다시 만들어지므로, 최신 기찻길 상태는 ref로 넘긴다.
  const railView=useRef<{draft:RailPoints|null;sel:number|null;saved:RailPoints|undefined;pick:(i:number)=>void;move:(x:number,z:number)=>void;setRail?:(p?:RailPoints)=>void;refresh?:()=>void}>({draft:null,sel:null,saved:undefined,pick:()=>{},move:()=>{}});
  useEffect(()=>{
    railView.current.pick=i=>setRailSel(cur=>cur===i?null:i);
    railView.current.move=(x,z)=>{const i=railView.current.sel;if(i===null)return;const c=(v:number)=>Math.round(Math.max(-10,Math.min(10,v))*1000)/1000;
      setRailDraft(d=>d&&d.map((p,j)=>j===i?[c(x),c(z)]:p) as RailPoints|null);};
  },[]);
  useEffect(()=>{const r=railView.current;r.saved=savedRail;r.draft=railDraft;r.setRail?.(railDraft??savedRail);},[railDraft,savedRail]);
  useEffect(()=>{const r=railView.current;r.sel=railSel;r.refresh?.();},[railSel,railDraft]);
  function startRail(){setRailDraft((savedRail??DEFAULT_RAIL).map(p=>[...p]) as RailPoints);setRailSel(null);}
  function cancelRail(){setRailDraft(null);setRailSel(null);setRailError(false);}
  function resetRail(){setRailDraft(DEFAULT_RAIL.map(p=>[...p]) as RailPoints);setRailSel(null);}
  function saveRail(){
    if(!railDraft || !mapId)return;
    const points=railDraft;
    setRailSaved(points);setRailDraft(null);setRailSel(null);
    api(endpoints.railway(mapId),railwaySchema,new AbortController().signal,"PUT",{points})
      .then(()=>setRailError(false),()=>setRailError(true));
  }
  const destinations=regions;
  const previewKind=stage==="place" && data.isOwner && editing!==null && regions.some(r=>landmarkKind(r)===editing) ? editing : null;
  const placeOnMap=useRef<(values:Record<string,LandmarkPlacement>,kind:number|null,growth:number,keepView:boolean,point:{x:number;z:number}|null)=>void>(()=>{});
  function save(kind:number,code:string|null,site:number|null,replaceKind:number|null){
    if(!data.isOwner || !mapId || !regions.some(r=>landmarkKind(r)===kind) || (code && !destinations.includes(code)))return;
    if(code && site===null)return;
    const next={...placements};
    if(code && replaceKind!==null)delete next[replaceKind];
    if(code)next[kind]={code,site,turn};else delete next[kind];
    const updated={placements:next,grown:code?[...new Set([...grown,String(kind)])]:grown};
    setReplaceAsk(null);setEdited(updated);setStage(code?"done":"shelf");
    api(endpoints.landmarks(mapId),layoutSchema,new AbortController().signal,"PUT",updated)
      .then(()=>setSaveError(false),()=>setSaveError(true));
  }
  // 빈자리 클릭은 지도 세팅(placeOnMap)에서 오래 살아 있으므로, 매 렌더마다 최신 값을 가리키게 둔다.
  const spotPick=useRef<(site:number,replaces:number|null)=>void>(()=>{});
  useEffect(()=>{
    spotPick.current=(spot,replaces)=>{
      if(editing===null)return;
      if(replaces!==null){setReplaceAsk({site:spot,kind:replaces});return;}
      save(editing,destination,spot,null);
    };
  });
  const [start,setStart]=useState<number|null>(null);
  const [focus,setFocus]=useState<number|null>(null);
  const [landmarkName,setLandmarkName]=useState<string|null>(null);
  const chooseRegion=useRef<(code:string|null)=>void>(()=>{});
  const gallery=useRef<HTMLDivElement>(null);
  const dragIcon=useRef<HTMLImageElement>(null);
  const overview=useRef<()=>void>(()=>{});
  const [dropHint,setDropHint]=useState("");
  const spotLayer=useRef<HTMLDivElement>(null);
  const railLayer=useRef<HTMLDivElement>(null);
  const labels=useRef<HTMLDivElement>(null);
  const focusCamera=useRef<(code:string|null)=>void>(()=>{});
  const received=data.pins.flatMap(pin=>pin.letterId===null || isInTransit(pin)?[]:[{...pin,letterId:pin.letterId}]);
  const readable=data.isOwner && ["OPENED","CLOSED","READY_TO_OPEN"].includes(data.status);
  function close(){setStart(null);setFocus(null);chooseRegion.current(null);}
  useEffect(()=>{
    focusCamera.current(data.pins.find(pin=>pin.letterId===focus)?.departureSigunguCode??null);
  },[data,focus]);
  const canvasRef=useRef<HTMLCanvasElement>(null);
  // 지도 한 장면을 PNG 주소로 바꾼다. 효과(useEffect)가 그리기 함수를 채운다.
  const snapshot=useRef<()=>string>(()=>"");
  const [card,setCard]=useState<string|null>(null);
  const [cardBusy,setCardBusy]=useState(false);
  async function makeCard(){
    setCardBusy(true);
    try{
      const blob=await drawStoryCard({eyebrow:data.name+" 마일맵",title:`편지 ${data.letterCount}통`,imageSrc:snapshot.current()});
      setCard(URL.createObjectURL(blob));
    }catch{setCard(null);}
    setCardBusy(false);
  }
  useEffect(()=>{
    const canvas=canvasRef.current;
    if(!canvas)return;
    const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
    // 모바일 배터리·발열을 위해 픽셀 비율 상한을 1.5로 낮춘다(1.75 → 1.5)
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    const scene=new THREE.Scene();
    const {group:island,animate,select,selectionOutline,placeLandmarks,updateSightlines,districtCodeAt,setRailway,railHeight}=createIsland(data.ownerSigunguCode,data.pins,railView.current.draft??railView.current.saved);
    const railState=railView.current;
    railLayer.current?.replaceChildren();
    let railEls:HTMLButtonElement[]=[];
    // 편집 중인 점마다 화면 위치에 버튼을 둔다. 점 개수가 바뀔 때만 버튼을 새로 만든다.
    function syncRailHandles(){
      const pts=railState.draft;
      const layer=railLayer.current;
      if(!layer)return;
      if(!pts){layer.replaceChildren();railEls=[];return;}
      if(railEls.length!==pts.length){
        layer.replaceChildren();
        railEls=pts.map((_,i)=>{
          const b=document.createElement("button");b.type="button";b.className=styles.railHandle;
          b.setAttribute("aria-label","기찻길 점 "+(i+1));b.onclick=()=>railState.pick(i);
          layer.appendChild(b);return b;});
      }
      const w=canvas!.clientWidth,h=canvas!.clientHeight;
      pts.forEach(([x,z],i)=>{
        const v=island.localToWorld(new THREE.Vector3(x,railHeight(x,z),z)).project(camera);
        const b=railEls[i];b.style.left=(1+v.x)*w/2+"px";b.style.top=(1-v.y)*h/2+"px";
        b.setAttribute("aria-pressed",String(railState.sel===i));
      });
    }
    railState.setRail=setRailway;railState.refresh=syncRailHandles;
    snapshot.current=()=>{renderer.render(scene,camera);return canvas!.toDataURL("image/png");};

    scene.add(island,new THREE.HemisphereLight(0xfffae9,0x998060,1.6));
    const sun=new THREE.DirectionalLight(0xffe3af,2.1);
    sun.position.set(-4,7,3);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.015;scene.add(sun);
    const camera=new THREE.OrthographicCamera();camera.position.set(.15,8,7);camera.lookAt(0,.1,0);
    const controls=new OrbitControls(camera,canvas);
    controls.enablePan=false;controls.enableDamping=true;controls.minZoom=.8;controls.maxZoom=4;
    controls.maxPolarAngle=Math.PI*.53;
    const cameraHome=camera.position.clone();
    const refreshSightlines=()=>{updateSightlines(camera);syncRailHandles();};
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
    landmarkNames.forEach((_,kind)=>{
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
      if(railState.draft && railState.sel!==null){
        start=null;
        const hit=rayAt(e.clientX,e.clientY).intersectObject(island,true)[0];
        if(hit){const p=island.worldToLocal(hit.point.clone());railState.move(p.x,p.z);}
        return;
      }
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
        const id=data.pins[pinIndex].letterId;
        const index=data.pins.filter(pin=>pin.letterId!==null).findIndex(pin=>pin.letterId===id);
        if(readable && index>=0)setStart(index);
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
    const resize=()=>{
      const w=canvas.clientWidth,h=canvas.clientHeight,span=Math.max(7.3,11*w/h);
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
          const y=(1-projected.y)*canvas.clientHeight/2;
          if(y<edgeY){edgeY=y;edgeX=(1+projected.x)*canvas.clientWidth/2;}
        }
        const x=THREE.MathUtils.clamp(edgeX+22,60,canvas.clientWidth-60),y=edgeY-24;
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
        const x=(1+v.x)*canvas.clientWidth/2,y=(1-v.y)*canvas.clientHeight/2;
        tag.hidden=occupied.some(p=>Math.abs(p.x-x)<75 && Math.abs(p.y-y)<22);
        if(!tag.hidden){tag.style.left=x+"px";tag.style.top=y+"px";occupied.push({x,y});}
      }
    });
    return ()=>{cancelDrag();ghost.remove();
      root.removeEventListener("pointerdown",beginDrag,true);root.removeEventListener("pointermove",dragMove,true);
      root.removeEventListener("pointerup",endDrag,true);root.removeEventListener("pointercancel",lostDrag,true);
      root.removeEventListener("lostpointercapture",lostDrag,true);
      container.replaceChildren();controls.dispose();canvas.removeEventListener("pointerdown",down);
      canvas.removeEventListener("pointermove",move);canvas.removeEventListener("pointerup",up);
      canvas.removeEventListener("pointercancel",cancel);observer.disconnect();visibility.disconnect();renderer.setAnimationLoop(null);scene.traverse(o=>{
      if(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}
    });sun.shadow.dispose();renderer.dispose();};
  },[data,readable]);
  useEffect(()=>{
    const landed=data.pins.filter(p=>!isInTransit(p));
    const unlocked=new Set(landed.map(p=>landmarkKind(p.departureSigunguCode)));
    const shown=Object.fromEntries(Object.entries(placements).filter(([kind,p])=>unlocked.has(Number(kind)) && landed.some(pin=>pin.departureSigunguCode===p.code)));
    if(previewKind!==null)shown[previewKind]={code:destination,site,turn};
    placeOnMap.current(shown,previewKind,grown.length,stage==="done",dropPoint);
  },[data,placements,previewKind,destination,site,turn,grown,stage,dropPoint]);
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
  return <main className={styles.screen}><canvas className={styles.canvas} ref={canvasRef} aria-label="눈 산맥과 주인 트리가 있는 공중섬"/>
    <div ref={spotLayer} className={styles.spotLayer} />
    <div ref={railLayer} className={styles.spotLayer} />
    {data.isOwner && !inventoryOpen && railDraft===null && <button type="button" className={styles.railToggle} onClick={startRail}>기찻길 편집</button>}
    {!inventoryOpen && railDraft===null && card===null && <button type="button" className={styles.cardToggle} disabled={cardBusy} onClick={makeCard}>{cardBusy?"만드는 중":"스토리 카드"}</button>}
    {card && <div className={styles.cardView} role="dialog" aria-label="스토리 카드">
      {/* 블롭 주소라 next/image 최적화 대상이 아니다 */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={card} alt="스토리에 올릴 마일맵 카드 1080×1920" />
      <p>이미지를 길게 눌러 저장하세요</p>
      <button type="button" onClick={()=>{URL.revokeObjectURL(card);setCard(null);}}>닫기</button>
    </div>}
    {railDraft!==null && !inventoryOpen && <div className={styles.railBar} role="region" aria-label="기찻길 편집">
      <p>{railSel===null?"점을 누르고 지도를 누르면 옮겨져요":"지도를 눌러 이 점을 옮기세요"}</p>
      <div>
        <button type="button" onClick={resetRail}>기본 경로</button>
        <button type="button" onClick={cancelRail}>취소</button>
        <button type="button" className={styles.primary} onClick={saveRail}>저장</button>
      </div>
      {railError && <small role="status">기찻길을 서버에 저장하지 못했어요.</small>}
    </div>}
    {!inventoryOpen && <header className={styles.header}><div><h1>{data.name}의 마일맵</h1><p>편지 {data.letterCount}통 · 내 트리 {grown.length+1}단계</p></div></header>}
    {!mapId && <div className={styles.caption}>{pending?"마일맵 불러오는 중":failed?"내 지도를 불러오지 못했어요 · 예시 섬":"미리보기 · 예시 섬"}</div>}
    {landmarkName && !inventoryOpen && <button className={styles.landmarkBack} onClick={()=>chooseRegion.current(null)} aria-label={landmarkName+" · 전체 지도 보기"}>전체 지도 보기</button>}
    {!inventoryOpen && railDraft===null && <button type="button" className={styles.inventoryToggle} aria-controls="landmark-inventory"
      onClick={()=>{chooseRegion.current(null);setStage("shelf");setInventoryOpen(true);selectItem(regions.length?landmarkKind(regions[0]):0);}}>랜드마크 보관함</button>}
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
      <p>{stage==="shelf"?"모델 4종 중 "+new Set(regions.map(landmarkKind)).size+"종 열림":
        stage==="done"?regionLabel(destination)+"에 배치했어요.":
        dropHint?dropHint:options.choices.length?"모델을 지역 이름 위로 끌어 놓거나 지역을 눌러 주세요.":"빈자리가 부족해요. 지도에서 다른 지역을 눌러 주세요."}</p>
      <div ref={gallery} hidden={stage!=="shelf"} className={styles.cards}>
        {landmarkNames.map((name,kind)=>{
          const unlocked=regions.some(code=>landmarkKind(code)===kind);
          return <button key={name} data-locked={!unlocked} aria-label={name+(unlocked?"":" · 잠김")} aria-pressed={editing===kind} onClick={()=>selectItem(kind)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-kind={kind} alt="" width="52" height="52"/>
            {unlocked?(placements[kind]?"배치됨 · ":""):"잠김 · "}{["통나무집","눈사람","종탑","가로등"][kind]}
          </button>;
        })}
      </div>
      {editing!==null && (stage==="shelf"?regions.some(code=>landmarkKind(code)===editing)?
        data.isOwner && <div className={styles.actions}>
          {placements[editing] && <button onClick={()=>save(editing,null,null,null)}>회수</button>}
          <button className={styles.primary} onClick={()=>setStage("place")}>{placements[editing]?"다시 옮기기":"배치 시작"}</button>
        </div>:
        <details key={editing}><summary>잠금 해제 조건</summary><p>다음 지역 중 한 곳에서 첫 편지를 받으면 열려요.</p>{unlockRegions[editing].map(d=>regionLabel(d.code)).join(" · ")}</details>:
        stage==="place"?<div className={styles.actions}>
          <button disabled={!options.choices.length} onClick={()=>setTurn((turn+1)%4)}>↻ 방향</button>
          <button className={styles.primary} disabled={options.selectedSite===null} onClick={()=>options.selectedSite!==null && spotPick.current(options.selectedSite,options.replaces[options.selectedSite]??null)}>여기에 놓기</button>
        </div>:<div className={styles.actions}><button className={styles.primary} onClick={()=>{selectItem(editing);setStage("place");}}>다시 옮기기</button></div>)}
      {replaceAsk && editing!==null && <div role="alertdialog" aria-label="교체 확인" className={styles.actions}>
        <p style={{gridColumn:"1 / -1"}}>이미 {landmarkNames[replaceAsk.kind]}이(가) 있는데 교체하시겠습니까?</p>
        <button onClick={()=>setReplaceAsk(null)}>아니요</button>
        <button className={styles.primary} onClick={()=>save(editing,destination,replaceAsk.site,replaceAsk.kind)}>예</button>
      </div>}
      {saveError && <small role="status">배치를 서버에 저장하지 못했어요. 이번 화면에만 남아 있어요.</small>}
    </section>
    <div ref={labels} hidden={inventoryOpen} className={styles.regionLabels} />
    {!inventoryOpen && <button className={styles.cta} disabled={!readable || !received.length} onClick={()=>setStart(0)}>편지함 · {data.letterCount}</button>}
    {start!==null && readable && received.length>0 && <QueryClientProvider client={client}>
      <LetterPopup letters={received} start={start} onFocus={setFocus} onClose={close}
        onSessionLost={()=>{close();refresh();}} onPreviewExpired={refresh}/>
    </QueryClientProvider>}
  </main>;
}
