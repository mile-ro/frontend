"use client";
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { landmarkNames, christmasLandmark } from "@/entities/christmas-map/landmark";
import { UNLOCK_AT, isUnlocked, milestoneOf } from "@/entities/christmas-map/unlock";
import type { MileMap } from "@/entities/christmas-map/model";
import { ELF_HEIGHT, createIsland, type LandmarkPlacement } from "@/entities/christmas-map/island";
import { FlatIsland } from "./FlatIsland";
import { ENVELOPE_SCALE, buildEnvelope, envelopeRestPoint } from "@/seasons/christmas/envelope-3d";
import { useBackToClose } from "@/shared/lib/back-to-close";
import { api, isApiError } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { queryKeys } from "@/shared/query/keys";
import { PixelIcon } from "@/shared/ui";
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
const FOCUS_ZOOM=4.6; // 요정을 눌렀을 때 확대(섬 전체 거리 ÷ 4.6). 요정 얼굴이 보이고 둘레 섬도 조금 보여요
const ENVELOPE_Y=-.4; // 포커스 봉투 높이(NDC). 화면 높이 70% — ElfFocus .bottom 과 맞춰요
const FOCUS_ELEV=.3; // 다가갈 때 카메라 높이각(라디안). 편지 쓰기 무대처럼 거의 앞에서 봐요
const HOME_POLAR=.98; // 섬 전체 볼 때 카메라 기울기(수직에서 잰 각). 위에서 내려다보지 않고 수평에 가깝게 → 섬 두께가 보여요 // 요정을 눌렀을 때 확대
const NAME_ZOOM=2.2; // 이만큼 확대하면 요정 머리 위에 닉네임이 떠요(전체 보기에서는 아무 태그도 없어요)
const MOVE_S=.85; // 포커스 · 돌아가기 카메라 이동 시간

/**
 * /map · /c/[mapId] 의 3D 마일섬: 편지를 보낸 사람들이 만든 마일로 요정이 사는 눈섬.
 * 지도 그림 · 요정 포커스 · 마일스톤 장식(랜드마크) 배치만 그려요. 헤더 · 버튼 · 포커스 문구는 화면(app)이 맡아요.
 * - 전체 보기에서는 지역 이름 · 태그가 없고, 요정이 없는 곳을 눌러도 아무 일도 없어요
 * - 요정을 누르면 onFocusChange(핀 번호). 화면이 focusPin 으로 돌려주면 카메라가 부드럽게 다가가고 요정이 통통 튀어요.
 *   focusPin=null 이면 섬 전체로 돌아가요. 다가가 있는 동안 요정 머리 위에 닉네임 이름표
 * - mineIndex: 친구 화면에서 「내 요정」(B7). 이름표에 「· 나」
 * - unreadMark: 안 읽은 편지 요정 머리 위 봉투(개봉 뒤 주인)
 * - decorating: 마일스톤 장식 배치 화면. tools 가 있을 때(주인)만 열 수 있어요
 * - snapshot: 스토리 카드에 넣을 지금 섬 그림(PNG 주소)을 만드는 함수를 넣어 줘요
 */
export function MapScene({data:mapData,tools=false,focusPin=null,onFocusChange,mineIndex=null,unreadMark=false,decorating=false,onDecoratingChange,snapshot,envelope=null,shake=0,onFlatChange}:{
  data:MileMap;tools?:boolean;focusPin?:number|null;onFocusChange?:(pinIndex:number|null)=>void;mineIndex?:number|null;unreadMark?:boolean;
  decorating?:boolean;onDecoratingChange?:(open:boolean)=>void;snapshot?:MutableRefObject<(()=>string)|null>;
  envelope?:"sealed"|"open"|null; // 포커스 중 화면 아래 3D 봉투(편지 쓰기 「전달할까요?」와 같은 봉투 · 크기). open 이면 금빛이 숨 쉬어요
  shake?:number; // 바뀔 때마다 봉투가 부들부들 떨어요
  onFlatChange?:(flat:boolean)=>void; // 3D 를 못 그려 2D 섬으로 바뀌었는지 (ElfFocus 가 CSS 봉투를 그려요)
}){
  const mapId=mapData.milemapId;
  // 3D 섬은 출발 지역이 있어야 그릴 수 있어요. 봉인된 편지는 항상 있지만 타입이 null 을 허용해서 주인 지역으로 대신해요(순서는 그대로)
  const data=useMemo(()=>({...mapData,pins:mapData.pins.map(pin=>({...pin,departureSigunguCode:pin.departureSigunguCode??mapData.ownerSigunguCode}))}),[mapData]);
  // 장면(WebGL)을 다시 만들지 정하는 키. 3D 에 쓰는 값만 담아서, 스티커 주소(presigned URL)처럼 3D 에 안 쓰는 값이 바뀌어도 장면을 새로 만들지 않는다.
  const sceneKey=useMemo(()=>JSON.stringify([data.ownerSigunguCode,unreadMark,mineIndex,data.pins.map(p=>[p.envelopeDesign,p.departureSigunguCode,p.departedAt,p.arrivedAt,p.openedAt,p.senderNickname])]),[data,unreadMark,mineIndex]);
  const focusChange=useRef(onFocusChange);
  useEffect(()=>{focusChange.current=onFocusChange;});
  const focusRef=useRef<{pin:number|null;mine:number|null}>({pin:focusPin,mine:mineIndex});
  useEffect(()=>{focusRef.current={pin:focusPin,mine:mineIndex};});
  // 장식을 놓을 수 있는 지역 = 요정이 있는 지역(편지를 보낸 곳)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sceneKey 가 data 에서 3D 에 쓰는 값을 대신한다
  const regions=useMemo(()=>[...new Set(data.pins.map(pin=>pin.departureSigunguCode))],[sceneKey]);
  const score=milestoneOf(mapData);
  const unlocked=(kind:number)=>isUnlocked(kind,score);
  // 장식 배치는 주인만 서버에서 읽고 쓴다. 저장 중이거나 방금 바꾼 값은 edited에 두고, 나머지는 서버 응답을 그대로 쓴다.
  const layoutQuery=useQuery({queryKey:queryKeys.landmarks(mapId),enabled:!!mapId && data.isOwner,retry:false,
    queryFn:({signal})=>api.get(endpoints.landmarks(mapId),layoutSchema,{signal})});
  const [edited,setEdited]=useState<Layout|null>(null);
  const collection=edited??layoutQuery.data??EMPTY_LAYOUT;
  const {placements,grown}=collection;
  const inventoryOpen=tools && decorating;
  const [stage,setStage]=useState<"shelf"|"place"|"done">("shelf");
  const closeInventory=()=>{onDecoratingChange?.(false);setStage("shelf");};
  // 인앱 브라우저에서 뒤로 가기를 누르면 장식 화면만 닫고 섬에 남는다
  useBackToClose(inventoryOpen,closeInventory);
  const [options,setOptions]=useState<{selectedSite:number|null;choices:number[];replaces:Record<number,number>}>({selectedSite:null,choices:[],replaces:{}});
  const [replaceAsk,setReplaceAsk]=useState<{site:number;kind:number;by:number;code:string}|null>(null);
  const [dropPoint,setDropPoint]=useState<{x:number;z:number}|null>(null);
  const [site,setSite]=useState<number|null>(null);
  const [turn,setTurn]=useState(0);
  const [editing,setEditing]=useState<number|null>(null);
  const [destination,setDestination]=useState(data.ownerSigunguCode);
  const [saveError,setSaveError]=useState(false);
  const previewKind=inventoryOpen && stage==="place" && data.isOwner && editing!==null && unlocked(editing) ? editing : null;
  const placeOnMap=useRef<(values:Record<string,LandmarkPlacement>,kind:number|null,keepView:boolean,point:{x:number;z:number}|null)=>void>(()=>{});
  const layoutReady=layoutQuery.isSuccess;
  const queryClient=useQueryClient();
  function save(kind:number,code:string|null,site:number|null,replaceKind:number|null){
    if(!layoutReady || !data.isOwner || !mapId || !unlocked(kind) || (code && !regions.includes(code)))return;
    if(code && site===null)return;
    const next={...placements};
    if(code && replaceKind!==null)delete next[replaceKind];
    if(code)next[kind]={code,site,turn};else delete next[kind];
    const updated={placements:next,grown:code?[...new Set([...grown,String(kind)])]:grown};
    setReplaceAsk(null);setEdited(updated);if(!code)setStage("shelf");
    const chain=(saveChains.get(mapId)??Promise.resolve())
      .then(()=>api.put(endpoints.landmarks(mapId),updated,layoutSchema))
      .then(saved=>{queryClient.setQueryData(queryKeys.landmarks(mapId),saved);setSaveError(false);setStage(s=>s==="place"?"done":s);},e=>{
        setSaveError(true);
        if(isApiError(e,"NO_SESSION"))void queryClient.invalidateQueries({queryKey:queryKeys.me});
      });
    saveChains.set(mapId,chain);
  }
  const spotPick=useRef<(site:number,replaces:number|null)=>void>(()=>{});
  useEffect(()=>{
    spotPick.current=(spot,replaces)=>{
      if(editing===null)return;
      if(replaces!==null){setReplaceAsk({site:spot,kind:replaces,by:editing,code:destination});return;}
      save(editing,destination,spot,null);
    };
  });
  const gallery=useRef<HTMLDivElement>(null);
  const dragIcon=useRef<HTMLImageElement>(null);
  const overview=useRef<()=>void>(()=>{});
  const [dropHint,setDropHint]=useState("");
  const spotLayer=useRef<HTMLDivElement>(null);
  const labels=useRef<HTMLDivElement>(null);
  const focusCamera=useRef<(pin:number|null)=>void>(()=>{});
  // 봉투 모드는 그리는 루프가 매 프레임 읽어요(장면을 다시 만들 때 효과 순서로 놓치지 않게)
  const envelopeMode=useRef(envelope);
  useEffect(()=>{envelopeMode.current=envelope;});
  const shakeEnvelope=useRef<()=>void>(()=>{});
  const canvasRef=useRef<HTMLCanvasElement>(null);
  // 3D 를 못 그리는 브라우저(WebGL 꺼짐 · 자원 부족 · 컨텍스트 손실)에서는 빈 화면 대신 안내와 다시 시도 버튼을 보여 준다
  const [glFailed,setGlFailed]=useState(false);
  const [glAttempt,setGlAttempt]=useState(0);
  const flatChange=useRef(onFlatChange);
  useEffect(()=>{flatChange.current=onFlatChange;});
  useEffect(()=>{flatChange.current?.(glFailed);},[glFailed]);
  useEffect(()=>{
    const canvas=canvasRef.current;
    if(!canvas)return;
    let renderer:THREE.WebGLRenderer;
    try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});}
    catch{queueMicrotask(()=>setGlFailed(true));return;}
    const glLost=(e:Event)=>{e.preventDefault();setGlFailed(true);};
    canvas.addEventListener("webglcontextlost",glLost);
    const calm=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)); // 모바일 배터리 · 발열
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFShadowMap;
    const scene=new THREE.Scene();
    const {group:island,animate,elves,hop,setView:setIslandView,placeLandmarks,updateSightlines,districtCodeAt}=createIsland(data.ownerSigunguCode,data.pins,{unreadMark,calm,always:mineIndex});

    // 빛: 편지 쓰기 무대와 같은 달빛 + 하늘/땅 반사 + 앞쪽 따뜻한 보조광
    scene.add(island,new THREE.HemisphereLight(0xcfe3ff,0x1d4534,1.5));
    const moon=new THREE.DirectionalLight(0xffffff,2.1);
    moon.position.set(-3,8,4);moon.castShadow=true;moon.shadow.mapSize.set(1024,1024);moon.shadow.normalBias=.015;moon.shadow.bias=-.0006; // 확대했을 때 앞머리 · 눈 같은 작은 조각에 그림자 얼룩이 생기지 않게
    Object.assign(moon.shadow.camera,{left:-5,right:5,top:7,bottom:-7});scene.add(moon);
    const warm=new THREE.DirectionalLight(0xffd9a0,.5);warm.position.set(3,2,6);scene.add(warm);
    // 원근 카메라(편지 쓰기 무대와 같은 fov 35): 가까운 곳은 크고 먼 곳은 작아 섬이 입체로 보여요. 봉투도 무대와 같은 크기로 그려져요
    const camera=new THREE.PerspectiveCamera(35,1,.4,80); // near 를 너무 작게 두면 깊이 정밀도가 떨어져 확대한 얼굴(앞머리)이 깨져 보여요
    const controls=new OrbitControls(camera,canvas);
    controls.enablePan=false;controls.enableDamping=true;
    controls.minPolarAngle=.3;controls.maxPolarAngle=1.34;
    const HOME_TARGET=new THREE.Vector3(.45,.55,.45); // 섬이 헤더 아래 · 버튼 위 가운데에 오게 조금 위를 봐요
    const HOME_DIR=new THREE.Vector3(0,Math.cos(HOME_POLAR),Math.sin(HOME_POLAR));
    let homeDist=20; // 섬 전체가 화면 폭에 맞는 거리. 크기가 바뀔 때 다시 재요. 확대 = homeDist ÷ 지금 거리
    const zoomNow=()=>homeDist/camera.position.distanceTo(controls.target);
    function setView(target:THREE.Vector3,zoom:number,dir:THREE.Vector3){
      controls.target.copy(target);camera.position.copy(target).addScaledVector(dir.clone().normalize(),homeDist/zoom);
    }
    const goHome=()=>setView(HOME_TARGET,1,HOME_DIR);
    goHome();
    // 스토리 카드용 그림: 섬 전체 모습을 한 번 그려 가운데를 세로로 조금 긴 네모로 잘라요(제주까지)(바탕은 투명, 카드가 밤하늘을 깔아요)
    if(snapshot)snapshot.current=()=>{
      const saved={target:controls.target.clone(),position:camera.position.clone()};
      goHome();camera.lookAt(controls.target);
      snow.visible=false;renderer.render(scene,camera);snow.visible=true;
      const w=canvas!.width,h=canvas!.height,oh=Math.min(h,Math.round(w*1.12));
      const out=Object.assign(document.createElement("canvas"),{width:w,height:oh});
      out.getContext("2d")?.drawImage(canvas!,0,(h-oh)/2,w,oh,0,0,w,oh);
      controls.target.copy(saved.target);camera.position.copy(saved.position);camera.lookAt(controls.target);
      return out.toDataURL("image/png");
    };
    const refreshSightlines=()=>updateSightlines(camera,focused!==null);
    controls.addEventListener("change",refreshSightlines);

    // 카메라 이동(포커스 · 돌아가기): 바라보는 점 · 카메라 방향 · 확대를 같이 부드럽게. 사용자가 끌면 바로 멈춰요
    // 바라보는 점 · 방향 · 거리를 같이 옮겨요(거리는 로그로 섞어서 확대가 고르게 느껴져요)
    let move:{t:number;fromTarget:THREE.Vector3;toTarget:THREE.Vector3;fromDir:THREE.Vector3;toDir:THREE.Vector3;fromDist:number;toDist:number}|null=null;
    function flyTo(target:THREE.Vector3,zoom:number,dir:THREE.Vector3){
      const offset=camera.position.clone().sub(controls.target);
      move={t:calm?1:0,fromTarget:controls.target.clone(),toTarget:target.clone(),fromDir:offset.clone().normalize(),toDir:dir.clone().normalize(),
        fromDist:offset.length(),toDist:homeDist/zoom};
    }
    controls.addEventListener("start",()=>{move=null;});
    /**
     * 다가갈 방향(방위각) 고르기: 지금 방향에서 가까우면서 카메라와 요정 사이에 다른 요정이 없는 쪽.
     * 같은 지역에 여럿 붙어 있어도 고른 요정이 앞 요정에 가리지 않아요(투명 처리 없이)
     */
    function clearAzimuth(elf:(typeof elves)[number],current:number){
      let best=current,bestScore=Infinity;
      for(let k=0;k<24;k++){
        const az=current+(k%2?1:-1)*Math.ceil(k/2)*Math.PI/12;
        let blocked=0;
        for(const other of elves){
          if(other===elf)continue;
          const dx=other.home.x-elf.home.x,dz=other.home.z-elf.home.z,d=Math.hypot(dx,dz);
          if(d>1.6||d<1e-4)continue;
          const facing=(dx*Math.sin(az)+dz*Math.cos(az))/d; // 1 = 카메라 쪽 바로 앞
          if(facing>.45)blocked+=(1.7-d)*facing;
        }
        const turn=Math.abs(Math.atan2(Math.sin(az-current),Math.cos(az-current)));
        const score=blocked*10+turn;
        if(score<bestScore){bestScore=score;best=az;}
      }
      return best;
    }
    let focused:number|null=null;
    // 요정을 누르기 직전 보던 곳. 뒤로 가면 섬 전체가 아니라 여기로 돌아와요(요정끼리 옮겨 다녀도 처음 자리를 기억해요)
    let before:{target:THREE.Vector3;dir:THREE.Vector3;zoom:number}|null=null;
    focusCamera.current=pin=>{
      const was=focused;
      focused=pin;
      const elf=pin===null?undefined:elves.find(e=>e.pinIndex===pin);
      if(!elf){
        if(was===null)return;
        if(before)flyTo(before.target,before.zoom,before.dir);
        else{ // 기억이 없으면(B7 처럼 바로 다가간 경우) 그 지역이 보이게 물러나요
          const last=elves.find(e=>e.pinIndex===was);
          const at=last?island.localToWorld(last.home.clone()):HOME_TARGET.clone();
          flyTo(at,2,HOME_DIR);
        }
        before=null;return;
      }
      if(was===null)before={target:controls.target.clone(),dir:camera.position.clone().sub(controls.target).normalize(),zoom:zoomNow()};
      // 지금 보는 방향(방위각)은 그대로, 높이만 낮춰 앞에서 봐요. 요정은 카메라 쪽으로 몸을 돌려 얼굴을 보여 줘요(island.setView)
      const at=island.localToWorld(elf.home.clone());at.y+=ELF_HEIGHT*.62; // 요정(포커스 땐 1.3배) 가운데를 봐서 화면 한가운데에 와요
      const now=camera.position.clone().sub(controls.target);
      const az=clearAzimuth(elf,Math.atan2(now.x,now.z));
      flyTo(at,FOCUS_ZOOM,new THREE.Vector3(Math.sin(az)*Math.cos(FOCUS_ELEV),Math.sin(FOCUS_ELEV),Math.cos(az)*Math.cos(FOCUS_ELEV)));
      setTimeout(()=>hop(pin!),calm?0:MOVE_S*800);
    };

    // 마일스톤 장식 배치 (예전 랜드마크 보관함)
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
    let spots:{button:HTMLButtonElement;position:THREE.Vector3}[]=[];
    const regionAnchors=new Map<string,THREE.Vector3>();
    for(const e of elves)if(!regionAnchors.has(e.code))regionAnchors.set(e.code,e.home.clone());
    function positionTargets(){
      const w=canvas!.clientWidth,h=canvas!.clientHeight;
      for(const {button,position} of spots){
        const v=island.localToWorld(position.clone()).project(camera);
        button.style.left=(1+v.x)*w/2+"px";button.style.top=(1-v.y)*h/2+"px";
      }
      for(const [code,button] of regionButtons){
        const v=island.localToWorld(regionAnchors.get(code)!.clone());v.y+=ELF_HEIGHT+.3;v.project(camera);
        button.style.left=(1+v.x)*w/2+"px";button.style.top=((1-v.y)*h/2)+"px";
      }
    }
    overview.current=()=>{
      move=null;goHome();controls.update();positionTargets();
    };
    function pickRegion(code:string,spot:number|null=null,point:{x:number;z:number}|null=null){
      focusDrop=true;setDropPoint(point);setDropHint("");setDestination(code);setSite(spot);
    }
    placeOnMap.current=(values,kind,keepView,point)=>{
      cancelDrag();activeKind=kind;regionButtons.clear();
      if(dragIcon.current && kind!==null){
        dragIcon.current.src=gallery.current?.querySelector<HTMLImageElement>('img[data-kind="'+kind+'"]')?.src??"";
      }
      const {target,selectedSite,spots:available}=placeLandmarks(values,kind,0,point);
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
        for(const code of regionAnchors.keys()){
          const button=document.createElement("button");
          button.type="button";button.className=styles.dropRegion;
          button.textContent=regionLabel(code);button.dataset.dropRegion=code;
          button.setAttribute("aria-label",regionLabel(code)+"에 배치");
          button.setAttribute("aria-pressed",String(code===region));
          button.onclick=()=>pickRegion(code);
          spotLayer.current?.appendChild(button);regionButtons.set(code,button);
        }
      }
      if(kind!==null)move=null;
      if(target && (focusDrop || (framedRegion && region!==framedRegion))){
        setView(island.localToWorld(target.clone()).add(new THREE.Vector3(0,.18,0)),3.7,HOME_DIR);
      }else if(target && region!==framedRegion){
        goHome();
      }else if(!target && !keepView && (previewing || framedRegion)){
        goHome();
      }
      focusDrop=false;
      if(!keepView)framedRegion=region;
      previewing=kind!==null;camera.updateProjectionMatrix();controls.update();refreshSightlines();positionTargets();
    };
    // 장식 썸네일: 섬에 서는 것과 같은 모형으로 그려요
    const iconScene=new THREE.Scene();
    iconScene.add(new THREE.HemisphereLight(0xfff5df,0xa69279,2));
    const key=new THREE.DirectionalLight(0xffecd7,2);key.position.set(-2,4,3);iconScene.add(key);
    const iconCamera=new THREE.OrthographicCamera(-.58,.58,.58,-.58,.01,10);
    iconCamera.position.set(.55,1.1,2.2);iconCamera.lookAt(0,.46,0);
    renderer.setSize(64,64,false);
    if(tools)landmarkNames.forEach((_,kind)=>{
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
      if(!drag.moving)overview.current();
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
        else setDropHint("요정이 있는 지역 이름이나 금빛 자리에 놓아 주세요.");
      }
      cancelDrag();
    }
    function lostDrag(e:PointerEvent){if(drag?.id===e.pointerId)cancelDrag();}
    root.addEventListener("pointerdown",beginDrag,true);
    root.addEventListener("pointermove",dragMove,true);
    root.addEventListener("pointerup",endDrag,true);
    root.addEventListener("pointercancel",lostDrag,true);
    root.addEventListener("lostpointercapture",lostDrag,true);

    // 누르기: 요정만 반응해요. 끌기(7px 넘게 움직임)는 섬 돌리기라 누르기로 치지 않아요
    let start:{id:number;x:number;y:number}|null=null;
    function down(e:PointerEvent){start=e.isPrimary?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;}
    function moveP(e:PointerEvent){if(start && Math.hypot(start.x-e.clientX,start.y-e.clientY)>7)start=null;}
    function cancel(){start=null;}
    const hitTargets=elves.map(e=>e.hit), bodies=elves.map(e=>e.body);
    function up(e:PointerEvent){
      if(!start || start.id!==e.pointerId)return;
      start=null;
      if(previewing){
        const code=dropRegion(e.clientX,e.clientY);
        if(code)pickRegion(code);return;
      }
      // 실제 요정 모양에 먼저 맞춰 보고(겹쳐 있어도 앞에 보이는 요정), 빗나가면 둘레 구로 넉넉하게
      const ray=rayAt(e.clientX,e.clientY);
      const hit=ray.intersectObjects(bodies,true)[0]??ray.intersectObjects(hitTargets,false)[0];
      const pin=hit?.object.userData.elf;
      if(typeof pin==="number")focusChange.current?.(pin);
    }
    canvas.addEventListener("pointerdown",down);canvas.addEventListener("pointermove",moveP);
    canvas.addEventListener("pointerup",up);canvas.addEventListener("pointercancel",cancel);

    let cw=canvas.clientWidth,ch=canvas.clientHeight; // 크기가 바뀔 때만 읽어요(매 프레임 읽으면 강제 레이아웃)
    const resize=()=>{
      const w=cw=canvas.clientWidth,h=ch=canvas.clientHeight;
      if(!w||!h)return;
      const zoom=zoomNow();
      camera.aspect=w/h;camera.updateProjectionMatrix();
      // 섬(폭 약 5.6 · 기울여 본 높이 약 7)이 화면 폭에 꽉 차게
      const tan=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      const next=Math.max(3/(tan*camera.aspect),3.5/tan)*.95;
      homeDist=next;controls.minDistance=next/9;controls.maxDistance=next*1.2;
      const dir=camera.position.clone().sub(controls.target).normalize();
      camera.position.copy(controls.target).addScaledVector(dir,next/zoom);
      renderer.setSize(w,h,false);
    };
    resize();const observer=new ResizeObserver(resize);observer.observe(canvas);

    // 내리는 눈 (편지 쓰기 무대와 같아요). 모션 줄이기면 멈춘 눈
    const N=360, flakes=new Float32Array(N*3);
    for(let i=0;i<N;i++){flakes[i*3]=(Math.random()-.5)*16;flakes[i*3+1]=Math.random()*12-3;flakes[i*3+2]=(Math.random()-.5)*16;}
    const snowGeo=new THREE.BufferGeometry();snowGeo.setAttribute("position",new THREE.BufferAttribute(flakes,3));
    const snow=new THREE.Points(snowGeo,new THREE.PointsMaterial({color:0xffffff,size:2.6,sizeAttenuation:false,transparent:true,opacity:.85,depthWrite:false}));
    scene.add(snow);

    // 이름표: 다가갔을 때만. 포커스한 요정은 금테 이름표, 나머지는 작은 이름
    const container=labels.current!;
    const tags=elves.map(e=>{
      const tag=document.createElement("span");
      const pin=data.pins[e.pinIndex];
      tag.textContent=pin.senderNickname;tag.hidden=true;
      container.appendChild(tag);
      return {elf:e,tag,name:pin.senderNickname};
    });
    // 포커스 중 화면 아래 봉투: 섬과 겹치지 않게 따로 그려요(깊이를 비우고 위에). 편지 쓰기 무대와 같은 자리 · 크기
    const envScene=new THREE.Scene();
    envScene.add(new THREE.HemisphereLight(0xfff5df,0x1d4534,1.6));
    const envKey=new THREE.DirectionalLight(0xffffff,1.8);envKey.position.set(2,4,6);envScene.add(envKey);
    const {envelope:env,glowMat:envGlow}=buildEnvelope();
    env.traverse(o=>{o.castShadow=false;});env.scale.setScalar(.001);envScene.add(env);
    let shakeT=-1;
    shakeEnvelope.current=()=>{shakeT=0;};
    const envAt=new THREE.Vector3();
    renderer.autoClear=false;

    const projected=new THREE.Vector3();
    let onScreen=true;
    const visibility=new IntersectionObserver(([entry])=>{onScreen=entry.isIntersecting;});
    visibility.observe(canvas);
    let lastTime=0;
    renderer.setAnimationLoop(time=>{
      if(!onScreen)return;
      const dt=Math.min(.1,(time-lastTime)/1000);lastTime=time;
      animate(time/1000);
      if(!calm){
        for(let i=0;i<N;i++){
          let y=flakes[i*3+1]-dt*(.35+(i%7)*.05);
          if(y<-3)y+=12;
          flakes[i*3+1]=y;flakes[i*3]+=Math.sin(time*.0007+i)*dt*.08;
        }
        snowGeo.attributes.position.needsUpdate=true;
      }
      if(move){
        move.t=Math.min(1,move.t+dt/MOVE_S);
        const k=move.t<.5?4*move.t**3:1-(-2*move.t+2)**3/2;
        controls.target.lerpVectors(move.fromTarget,move.toTarget,k);
        const dir=move.fromDir.clone().lerp(move.toDir,k).normalize();
        const dist=Math.exp(Math.log(move.fromDist)+(Math.log(move.toDist)-Math.log(move.fromDist))*k);
        camera.position.copy(controls.target).addScaledVector(dir,dist);
        if(move.t>=1)move=null;
      }
      controls.update();
      island.position.y=previewing||calm?0:.03*Math.sin(time*.001);
      // 요정 크기 · 방향: 확대할수록 조금씩 작게(붙어 있던 요정이 떨어져 보여요), 포커스한 요정은 크게 · 카메라 쪽으로
      const offsetNow=camera.position.clone().sub(controls.target);
      setIslandView(zoomNow(),previewing?null:focused,focused===null?null:Math.atan2(offsetNow.x,offsetNow.z));
      renderer.clear();
      renderer.render(scene,camera);
      // 봉투
      const envMode=envelopeMode.current;
      const showEnv=envMode!==null && focused!==null && !previewing;
      env.scale.setScalar(THREE.MathUtils.damp(env.scale.x,showEnv?ENVELOPE_SCALE:.001,10,dt));
      if(env.scale.x>.01){
        envelopeRestPoint(camera,envAt,ENVELOPE_Y);env.position.copy(envAt);env.quaternion.copy(camera.quaternion);
        const t=time/1000;
        if(!calm){env.rotateZ(Math.sin(t*1.6)*.05);env.position.addScaledVector(camera.up,Math.sin(t*2)*.02);}
        if(shakeT>=0){ // 부들부들: 빠르게 좌우로 떨다가 잦아들어요
          shakeT=Math.min(1,shakeT+dt/.6);const fade=1-shakeT;
          env.rotateZ(Math.sin(shakeT*70)*.16*fade);
          env.position.addScaledVector(new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),Math.sin(shakeT*55)*.035*fade);
          if(shakeT>=1)shakeT=-1;
        }
        envGlow.opacity=envMode==="open"?.22+.12*Math.sin(t*2.4):0;
        renderer.clearDepth();
        renderer.render(envScene,camera);
      }
      if(previewing){positionTargets();for(const t of tags)t.tag.hidden=true;return;}
      // 이름표 자리
      const zoomed=zoomNow()>=NAME_ZOOM;
      const {mine}=focusRef.current;
      const occupied:{x:number;y:number}[]=[];
      const order=[...tags].sort((a,b)=>Number(b.elf.pinIndex===focused)-Number(a.elf.pinIndex===focused));
      for(const t of order){
        const isFocus=t.elf.pinIndex===focused && focused!==null;
        if((!zoomed || focused!==null) && !isFocus){t.tag.hidden=true;continue;} // 다가가 있을 땐 그 요정 이름표만
        if(isFocus && move && move.t<.6){t.tag.hidden=true;continue;} // 다가가는 동안에는 이름표가 따라 흔들리지 않게 숨겨요
        t.elf.holder.getWorldPosition(projected);projected.y+=(ELF_HEIGHT*(isFocus?1.12:1.1)+t.elf.body.position.y)*t.elf.holder.scale.y;projected.project(camera);
        const x=(1+projected.x)*cw/2,y=(1-projected.y)*ch/2;
        const off=x<-40||x>cw+40||y<-40||y>ch+40||(!isFocus && y<120); // 위쪽 제목 줄과 겹치는 작은 이름은 숨겨요
        const crowded=!isFocus && occupied.some(p=>Math.abs(p.x-x)<64 && Math.abs(p.y-y)<22);
        t.tag.hidden=off||crowded;
        if(t.tag.hidden)continue;
        if(isFocus)t.tag.dataset.focus="";else delete t.tag.dataset.focus;
        t.tag.textContent=t.name+(t.elf.pinIndex===mine?" · 나":"");
        t.tag.style.transform=`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
        occupied.push({x,y});
      }
    });
    return ()=>{canvas.removeEventListener("webglcontextlost",glLost);cancelDrag();ghost.remove();
      root.removeEventListener("pointerdown",beginDrag,true);root.removeEventListener("pointermove",dragMove,true);
      root.removeEventListener("pointerup",endDrag,true);root.removeEventListener("pointercancel",lostDrag,true);
      root.removeEventListener("lostpointercapture",lostDrag,true);
      if(snapshot)snapshot.current=null;
      container.replaceChildren();controls.dispose();canvas.removeEventListener("pointerdown",down);
      canvas.removeEventListener("pointermove",moveP);canvas.removeEventListener("pointerup",up);
      canvas.removeEventListener("pointercancel",cancel);observer.disconnect();visibility.disconnect();renderer.setAnimationLoop(null);scene.traverse(o=>{
      if(o instanceof THREE.Mesh || o instanceof THREE.Points){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}
    });envScene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});moon.shadow.dispose();renderer.dispose();};
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sceneKey 가 data 에서 3D 에 쓰는 값을 대신한다 (스티커 주소 등 안 쓰는 값이 바뀔 때는 다시 만들지 않는다)
  },[sceneKey,glAttempt,tools]);
  useEffect(()=>{if(shake)shakeEnvelope.current();},[shake]);
  // 장면을 만드는 효과보다 뒤에 둬야, 장면이 새로 만들어진 같은 렌더에서도 새 카메라 함수로 포커스한다
  useEffect(()=>{
    if(!inventoryOpen)focusCamera.current(focusPin);
  },[sceneKey,focusPin,glAttempt,inventoryOpen]);
  useEffect(()=>{
    const shown=Object.fromEntries(Object.entries(placements).filter(([kind,p])=>isUnlocked(Number(kind),score) && regions.includes(p.code)));
    if(previewKind!==null)shown[previewKind]={code:destination,site,turn};
    placeOnMap.current(shown,previewKind,stage==="done",dropPoint);
  },[sceneKey,regions,score,placements,previewKind,destination,site,turn,stage,dropPoint,glAttempt]);
  // 장식 화면을 열 때 첫 장식을 골라 둬요
  useEffect(()=>{if(inventoryOpen && editing===null)selectItem(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 열릴 때 한 번
  },[inventoryOpen]);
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
  const elfCount=data.pins.length;
  return <div className={styles.screen}><canvas key={glAttempt} className={styles.canvas} ref={canvasRef} role="img" aria-label={`${data.name}의 마일섬. 요정 ${elfCount}명`}/>
    {/* 3D 는 화면을 눌러야만 요정에게 다가가서, 키보드 · 스크린리더용 목록을 따로 둔다 (화면에는 안 보임, 3D 를 못 그리면 보여요) */}
    {/* 3D 를 못 그리면(인앱 브라우저 · WebGL 꺼짐) 같은 모양의 2D 섬으로 바꿔요 */}
    {glFailed && <FlatIsland ownerCode={data.ownerSigunguCode} pins={data.pins} focusPin={focusPin} onFocus={p=>focusChange.current?.(p)} mineIndex={mineIndex}/>}
    <ul className={styles.srOnly} aria-label="섬에 있는 요정">
      {data.pins.map((p,i)=><li key={i}>
        <button type="button" onClick={()=>focusChange.current?.(i)}>{regionLabel(p.departureSigunguCode)} · {p.senderNickname}{i===mineIndex?" (나)":""}</button>
      </li>)}
    </ul>
    <div ref={spotLayer} className={styles.spotLayer} />
    {glFailed && focusPin===null && !inventoryOpen && <button type="button" className={styles.glRetry} onClick={()=>{setGlFailed(false);setGlAttempt(n=>n+1);}}>3D 로 다시 보기</button>}
    <div ref={labels} hidden={inventoryOpen} className={styles.nameTags} aria-hidden />
    {inventoryOpen && <div className={styles.buildHud}>
      <div className={styles.regionPill}>{stage==="shelf"?<><PixelIcon name="milestone" size={16}/>마일스톤 장식</>:<>
        {stage==="place" && regions.length>1 && <button aria-label="이전 지역" onClick={()=>changeRegion(-1)}>‹</button>}
        {regionLabel(destination)}
        {stage==="place" && regions.length>1 && <button aria-label="다음 지역" onClick={()=>changeRegion(1)}>›</button>}
      </>}</div>
      {stage==="place" && <button className={styles.allRegions} onClick={()=>overview.current()}>섬 전체</button>}
      <button className={styles.round} aria-label={stage==="shelf"?"장식 닫기":"장식 목록으로"} onClick={()=>{
        if(stage==="shelf")closeInventory();else setStage("shelf");
      }}>{stage==="shelf"?<PixelIcon name="close" size={16}/>:<PixelIcon name="back" size={16}/>}</button>
    </div>}
    {stage==="done" && inventoryOpen && <div className={styles.toast} role="status"><PixelIcon name="milestone" size={14}/> 놓았어요</div>}
    <section id="milestone-decor" hidden={!inventoryOpen} className={styles.tray} aria-label="마일스톤 장식">
      <h2>{stage==="place" && <span data-drag-landmark="" className={styles.dragHandle} title="섬 위로 끌어 놓기">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={dragIcon} alt="끌어서 옮길 장식" draggable={false} width="42" height="42"/>
      </span>}{stage==="shelf"?"마일스톤 장식":editing!==null?landmarkNames[editing]:""}</h2>
      <p>{stage==="shelf"?`마일스톤 ${score} · 장식 ${UNLOCK_AT.filter(n=>score>=n).length}/4 열림`+(regions.length?"":" · 요정이 오면 섬에 놓을 수 있어요"):
        stage==="done"?regionLabel(destination)+"에 놓았어요.":
        dropHint?dropHint:options.choices.length?"장식을 지역 이름 위로 끌어 놓거나 지역을 눌러 주세요.":"빈자리가 부족해요. 다른 지역을 골라 주세요."}</p>
      <div ref={gallery} hidden={stage!=="shelf"} className={styles.cards}>
        {landmarkNames.map((name,kind)=>{
          const open=unlocked(kind);
          return <button key={name} data-locked={!open} aria-label={name+(open?"":" · 잠김")} aria-pressed={editing===kind} onClick={()=>selectItem(kind)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-kind={kind} alt="" width="52" height="52"/>
            <span>{open?(placements[kind]?"놓음":["통나무집","눈사람","종탑","가로등"][kind]):<><PixelIcon name="milestone" size={10}/>{UNLOCK_AT[kind]}</>}</span>
          </button>;
        })}
      </div>
      {editing!==null && (stage==="shelf"?unlocked(editing)?
        data.isOwner && <div className={styles.actions}>
          {placements[editing] && <button onClick={()=>save(editing,null,null,null)}>치우기</button>}
          <button className={styles.primary} disabled={!regions.length || !layoutReady} onClick={()=>setStage("place")}>{placements[editing]?"다시 옮기기":"섬에 놓기"}</button>
        </div>:
        <p className={styles.lockNote}>마일스톤 {UNLOCK_AT[editing]}이 되면 열려요. 서로 다른 시·군에서 편지를 받을 때마다 1, 한 시·군에서 서로 다른 10명이 보내면 1이 더해져요. (지금 {score})</p>:
        stage==="place"?<div className={styles.actions}>
          <button disabled={!options.choices.length} onClick={()=>setTurn((turn+1)%4)}>↻ 방향</button>
          <button className={styles.primary} disabled={options.selectedSite===null} onClick={()=>options.selectedSite!==null && spotPick.current(options.selectedSite,options.replaces[options.selectedSite]??null)}>여기에 놓기</button>
        </div>:<div className={styles.actions}><button className={styles.primary} onClick={()=>{selectItem(editing);setStage("place");}}>다시 옮기기</button></div>)}
      {replaceAsk && editing!==null && stage==="place" && replaceAsk.by===editing && replaceAsk.code===destination && <div role="alertdialog" aria-label="바꾸기 확인" className={styles.actions}>
        <p style={{gridColumn:"1 / -1"}}>이미 {landmarkNames[replaceAsk.kind]}이(가) 있어요. 바꿀까요?</p>
        <button onClick={()=>setReplaceAsk(null)}>아니요</button>
        <button className={styles.primary} onClick={()=>save(editing,destination,replaceAsk.site,replaceAsk.kind)}>바꾸기</button>
      </div>}
      {layoutQuery.isError && <small role="status">놓아 둔 장식을 불러오지 못했어요. <button type="button" onClick={()=>layoutQuery.refetch()}>다시 불러오기</button></small>}
      {saveError && <small role="status">장식을 저장하지 못했어요. 이번 화면에만 남아 있어요.</small>}
    </section>
  </div>;
}
