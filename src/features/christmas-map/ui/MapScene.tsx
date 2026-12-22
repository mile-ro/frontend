"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { MILESTONES, type DecorId, isOpen, needShort, needText, openCount, progressOf, progressText } from "@/entities/christmas-map/milestones";
import { decorIcon } from "@/entities/christmas-map/decor";
import { useRefreshMileMaps } from "@/entities/christmas-map/api";
import type { MileMap } from "@/entities/christmas-map/model";
import { ELF_HEIGHT, createIsland } from "@/entities/christmas-map/island";
import { createRegionTags, type RegionTag } from "@/entities/christmas-map/region-tags";
import { FlatIsland } from "./FlatIsland";
import { ENVELOPE_SCALE, buildEnvelope, envelopeRestPoint } from "@/seasons/christmas/envelope-3d";
import { buildMilo, disposeMilo } from "@/seasons/christmas/milo-3d";
import { outfitOf } from "@/seasons/christmas/objects";
import { loadFaceTexture, type FaceTexture } from "@/seasons/christmas/face-texture";
import { useBackToClose } from "@/shared/lib/back-to-close";
import { Icon, PixelIcon } from "@/shared/ui";
import styles from "./MapScene.module.css";

const FACE_RETRY_GAP=60_000; // 새 주소는 5분 유효해요. 1분 안에 또 못 불러오면 만료가 아니라 파일 문제라 다시 받지 않아요
const FACE_PARALLEL=3; // 전체 보기에서 얼굴 사진을 동시에 받는 장 수
const FACE_RETRY_MAX=3; // 같은 파일로 섬을 다시 받는 최대 횟수. 파일이 정말 없으면 1분마다 끝없이 받지 않고 기본 얼굴로 둬요
const faceTried=new Map<string,{at:number;n:number}>(); // 얼굴 파일(주소에서 ? 앞) → 마지막으로 섬을 다시 받은 시각 · 횟수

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
 * - decorating: 마일스톤 장식 배치 화면. tools 가 있을 때(주인)만 열 수 있어요. 주인이 지도 위 트리 · 오두막 · 기차를 눌러도 그 장식을 고른 채 열려요
 * - recenter: 섬을 돌리거나 확대해 처음 시점에서 벗어나면 「섬 전체 보기」 버튼이 떠요. 누르면 처음 가운데 시점으로 돌아가요(#166).
 *   요정에게 다가가 있거나 장식 화면일 때는 숨겨요. /map · /c/[mapId] 가 켜요
 */
export function MapScene({data:mapData,tools=false,recenter=false,focusPin=null,onFocusChange,mineIndex=null,focusFace=null,unreadMark=false,decorating=false,onDecoratingChange,envelope=null,shake=0,onFlatChange,onReady,focusFrame}:{
  data:MileMap;tools?:boolean;recenter?:boolean;focusPin?:number|null;onFocusChange?:(pinIndex:number|null)=>void;mineIndex?:number|null;unreadMark?:boolean;
  decorating?:boolean;onDecoratingChange?:(open:boolean)=>void;
  focusFace?:string|FaceTexture|null; // 다가간 요정에게 입힐 얼굴(사진 주소 또는 이미 불러온 그림). 없으면 기본 얼굴
  envelope?:"sealed"|"open"|null; // 포커스 중 화면 아래 3D 봉투(편지 쓰기 「전달할까요?」와 같은 봉투 · 크기). open 이면 금빛이 숨 쉬어요
  shake?:number; // 바뀔 때마다 봉투가 부들부들 떨어요
  onFlatChange?:(flat:boolean)=>void; // 3D 를 못 그려 2D 섬으로 바뀌었는지 (ElfFocus 가 CSS 봉투를 그려요)
  onReady?:()=>void; // 섬이 처음 화면에 그려졌을 때(3D 를 못 그리면 2D 섬으로 바뀔 때). 로딩 화면을 이때 걷어요
  focusFrame?:{lift:number;zoom:number}; // 다가간 요정을 화면 가운데보다 위로(lift: 화면 높이 비율) · 확대 배율. 12/25 편지 읽기는 가운데 편지 위에 요정 얼굴이 보여요(#134)
}){
  // 3D 섬은 출발 지역이 있어야 그릴 수 있어요. 봉인된 편지는 항상 있지만 타입이 null 을 허용해서 주인 지역으로 대신해요(순서는 그대로)
  const data=useMemo(()=>({...mapData,pins:mapData.pins.map(pin=>({...pin,departureSigunguCode:pin.departureSigunguCode??mapData.ownerSigunguCode}))}),[mapData]);
  // 장면(WebGL)을 다시 만들지 정하는 키. 3D 에 쓰는 값만 담아서, 스티커 주소(presigned URL)처럼 3D 에 안 쓰는 값이 바뀌어도 장면을 새로 만들지 않는다.
  const sceneKey=useMemo(()=>JSON.stringify([data.ownerSigunguCode,unreadMark,mineIndex,data.pins.map(p=>[p.envelopeDesign,p.departureSigunguCode,p.departedAt,p.arrivedAt,p.openedAt,p.senderNickname])]),[data,unreadMark,mineIndex]);
  const showFace=useRef<(pin:number,face:string|FaceTexture)=>()=>void>(()=>()=>{});
  const showFaces=useRef<(faces:(string|null|undefined)[])=>()=>void>(()=>()=>{});
  const refreshMaps=useRefreshMileMaps();
  const faceExpired=useRef(refreshMaps);
  useEffect(()=>{faceExpired.current=refreshMaps;});
  const frameRef=useRef(focusFrame);
  useEffect(()=>{frameRef.current=focusFrame;});
  const focusChange=useRef(onFocusChange);
  useEffect(()=>{focusChange.current=onFocusChange;});
  const focusRef=useRef<{pin:number|null;mine:number|null}>({pin:focusPin,mine:mineIndex});
  useEffect(()=>{focusRef.current={pin:focusPin,mine:mineIndex};});
  // 마일스톤 장식: 편지 수 · 누적 거리로 저절로 열려 섬에 생겨요. 장식 화면에서 고르면 아직 안 열린 것도 반투명으로 미리 보여요
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sceneKey 가 data 에서 3D 에 쓰는 값을 대신한다
  const progress=useMemo(()=>progressOf(data.ownerSigunguCode,data.pins.map(p=>p.departureSigunguCode)),[sceneKey]);
  const opened=useMemo(()=>new Set(MILESTONES.filter(m=>isOpen(m,progress)).map(m=>m.id)),[progress]);
  const inventoryOpen=tools && decorating;
  const [picked,setPicked]=useState<DecorId|null>(null);
  const closeInventory=()=>{onDecoratingChange?.(false);setPicked(null);};
  const openDecor=useRef<(id:DecorId)=>void>(()=>{});
  useEffect(()=>{openDecor.current=(id)=>{setPicked(id);onDecoratingChange?.(true);};});
  // 인앱 브라우저에서 뒤로 가기를 누르면 장식 화면만 닫고 섬에 남는다
  useBackToClose(inventoryOpen,closeInventory);
  const showDecor=useRef<(open:Set<DecorId>,preview:DecorId|null,trayOpen:boolean)=>void>(()=>{});
  const gallery=useRef<HTMLDivElement>(null);
  const labels=useRef<HTMLDivElement>(null);
  const focusCamera=useRef<(pin:number|null)=>void>(()=>{});
  const goHomeView=useRef<()=>void>(()=>{});
  const [away,setAway]=useState(false); // 처음 시점에서 벗어났는지(「섬 전체 보기」 버튼)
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
  const ready=useRef(onReady);
  useEffect(()=>{ready.current=onReady;});
  useEffect(()=>{flatChange.current?.(glFailed);if(glFailed)ready.current?.();},[glFailed]);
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
    const {group:island,animate,elves,hop,setView:setIslandView,setDecor,decorView,decorTargets}=createIsland(data.ownerSigunguCode,data.pins,{unreadMark,calm,always:mineIndex,decor:true});
    // 요정마다 얼굴 층: 다가간 요정에게 입힌 얼굴(focus) > 섬 응답의 얼굴(all) > 기본 얼굴. 두 층이 서로 덮어쓰지 않게 몸을 갈아 끼우는 곳을 한 군데로 둬요
    const plain=new Map<number,THREE.Object3D[]>(elves.map(e=>[e.pinIndex,[...e.body.children]]));
    const worn=new Map<number,{focus?:THREE.Group;all?:THREE.Group}>();
    const dress=(pin:number)=>{
      const elf=elves.find(e=>e.pinIndex===pin);
      if(!elf)return;
      const w=worn.get(pin),model=w?.focus??w?.all;
      elf.body.remove(...elf.body.children).add(...(model?[model]:plain.get(pin)??[]));
    };
    const wear=(layer:"focus"|"all",pin:number,face:string|FaceTexture,settled?:(ok:boolean)=>void)=>{
      if(!elves.some(e=>e.pinIndex===pin)){settled?.(false);return ()=>{};}
      let active=true,ok=false;
      let restore=()=>{};
      void Promise.resolve(typeof face==="string"?loadFaceTexture(face):face).then(({canvas,skin})=>{
        if(!active)return;
        const map=new THREE.CanvasTexture(canvas);
        map.colorSpace=THREE.SRGBColorSpace;
        const model=buildMilo(outfitOf(data.pins[pin].envelopeDesign),{map,skin});
        model.traverse(o=>{o.userData.elf=pin;});
        const w=worn.get(pin)??{};
        worn.set(pin,w);
        w[layer]=model;
        ok=true;
        if(typeof face==="string")faceTried.delete(face.split("?")[0]); // 불러왔으면 다시 정상이에요. 정상 만료가 쌓여 상한에 걸리지 않게 지워요
        dress(pin);
        restore=()=>{
          if(w[layer]===model)delete w[layer];
          dress(pin);
          disposeMilo(model);
          map.dispose();
        };
      },()=>{
        // 얼굴 주소(5분 유효)가 만료돼 못 불러오면 섬을 다시 받아요. 새 주소가 오면 이 효과가 다시 돌며 얼굴을 입혀요
        if(!active||typeof face!=="string"||!/^https?:/.test(face))return;
        const file=face.split("?")[0],now=Date.now(),t=faceTried.get(file);
        if(t&&(now-t.at<FACE_RETRY_GAP||t.n>=FACE_RETRY_MAX))return;
        faceTried.set(file,{at:now,n:(t?.n??0)+1});
        faceExpired.current();
      }).finally(()=>settled?.(ok));
      return ()=>{
        active=false;
        restore();
        restore=()=>{};
      };
    };
    let clearFace=()=>{};
    showFace.current=(pin,face)=>{
      clearFace=wear("focus",pin,face);
      return clearFace;
    };
    // 전체 보기: 섬 응답에 얼굴이 있는 요정 모두에게 입혀요. 얼굴 사진을 한꺼번에 받지 않게 FACE_PARALLEL 장씩 이어서 불러요
    // 섬을 다시 받으면 주소의 ? 뒤만 새로 와요. 파일(? 앞)이 같은 얼굴은 그대로 두고, 실패했거나 처음 보는 얼굴만 받아요
    const fileOf=(url:string)=>url.split("?")[0];
    const allWorn=new Map<number,{file:string;off:()=>void}>();
    let stopQueue=()=>{};
    const clearFaces=()=>{stopQueue();allWorn.forEach(w=>w.off());allWorn.clear();};
    showFaces.current=(faces)=>{
      stopQueue();
      allWorn.forEach((w,pin)=>{if(!faces[pin]){w.off();allWorn.delete(pin);}});
      const todo=elves.flatMap(e=>{const f=faces[e.pinIndex];return f&&allWorn.get(e.pinIndex)?.file!==fileOf(f)?[[e.pinIndex,f] as const]:[];});
      const pending=new Set<()=>void>();
      let stopped=false;
      const next=()=>{
        const job=todo.shift();
        if(stopped||!job)return;
        const [pin,f]=job;
        const off=wear("all",pin,f,ok=>{
          pending.delete(off);
          if(ok&&!stopped){allWorn.get(pin)?.off();allWorn.set(pin,{file:fileOf(f),off});}
          next();
        });
        pending.add(off);
      };
      for(let i=0;i<FACE_PARALLEL;i++)next();
      stopQueue=()=>{stopped=true;pending.forEach(off=>off());pending.clear();};
      return stopQueue;
    };
    const regionTagsAt=createRegionTags(elves,mineIndex);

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
    goHomeView.current=()=>flyTo(HOME_TARGET,1,HOME_DIR);
    let wasAway=false;
    /** 처음 시점(가운데 · 확대 1 · 같은 방향)에서 눈에 띄게 벗어났는지 */
    const awayFromHome=()=>Math.abs(Math.log(zoomNow()))>.08 || controls.target.distanceTo(HOME_TARGET)>.15
      || camera.position.clone().sub(controls.target).normalize().dot(HOME_DIR.clone().normalize())<.995;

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
      const at=island.localToWorld(elf.holder.position.clone());at.y+=ELF_HEIGHT*.62; // 돌아다니니 지금 서 있는 곳 // 요정(포커스 땐 1.3배) 가운데를 봐서 화면 한가운데에 와요
      const now=camera.position.clone().sub(controls.target);
      const az=clearAzimuth(elf,Math.atan2(now.x,now.z));
      flyTo(at,frameRef.current?.zoom??FOCUS_ZOOM,new THREE.Vector3(Math.sin(az)*Math.cos(FOCUS_ELEV),Math.sin(FOCUS_ELEV),Math.cos(az)*Math.cos(FOCUS_ELEV)));
      setTimeout(()=>hop(pin!),calm?0:MOVE_S*800);
    };

    // 마일스톤 장식: 열린 것은 늘 섬에, 장식 화면에서 고른 것은 그 자리로 다가가 보여 줘요(안 열렸으면 반투명)
    let previewing=false;
    // 장식 화면은 아래 판이 화면 절반쯤 덮어서, 화면 가운데를 위로 올려(view offset) 장식이 판 위 빈 곳에 오게 해요
    let lensGoal=0,lens=0;
    const LOW_DIR=new THREE.Vector3(0,.42,1); // 하늘 장식(기차 · 오로라)은 낮게 앞에서 올려다봐요
    const NEAR_DIR=new THREE.Vector3(0,Math.cos(.95),Math.sin(.95));
    showDecor.current=(open,preview,trayOpen)=>{
      setDecor(open,preview);
      const wasOpen=previewing;previewing=trayOpen;
      lensGoal=trayOpen?.24:0;
      if(trayOpen && preview){
        const view=decorView(preview);
        if(view){
          const sky=preview==="train" || preview==="aurora";
          flyTo(island.localToWorld(view.target.clone()),view.zoom,sky?LOW_DIR:preview==="bulbs"?HOME_DIR:NEAR_DIR);
        }
      }else if(wasOpen && !trayOpen)flyTo(HOME_TARGET,1,HOME_DIR);
    };
    // 장식 그림: 섬에 서는 것과 같은 모형으로 64px 그림을 그려요
    if(tools){
      const iconScene=new THREE.Scene();
      iconScene.add(new THREE.HemisphereLight(0xfff5df,0xa69279,2));
      const key=new THREE.DirectionalLight(0xffecd7,2);key.position.set(-2,4,3);iconScene.add(key);
      const iconCamera=new THREE.OrthographicCamera(-.62,.62,.62,-.62,.01,10);
      iconCamera.position.set(.55,1.1,2.2);iconCamera.lookAt(0,.5,0);
      renderer.setSize(64,64,false);
      for(const m of MILESTONES){
        const copy=decorIcon(m.id);iconScene.add(copy);
        renderer.render(iconScene,iconCamera);
        const img=gallery.current?.querySelector<HTMLImageElement>(`img[data-decor="${m.id}"]`);
        if(img)img.src=canvas.toDataURL();
        iconScene.remove(copy);
        copy.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(x=>x.dispose());}});
      }
    }
    function rayAt(x:number,y:number){
      const rect=canvas!.getBoundingClientRect();
      const ray=new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height),camera);
      return ray;
    }

    // 누르기: 요정만 반응해요. 끌기(7px 넘게 움직임)는 섬 돌리기라 누르기로 치지 않아요
    let start:{id:number;x:number;y:number}|null=null;
    function down(e:PointerEvent){start=e.isPrimary?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;}
    function moveP(e:PointerEvent){if(start && Math.hypot(start.x-e.clientX,start.y-e.clientY)>7)start=null;}
    function cancel(){start=null;}
    const hitTargets=elves.map(e=>e.hit), bodies=elves.map(e=>e.body);
    function up(e:PointerEvent){
      if(!start || start.id!==e.pointerId)return;
      start=null;
      if(previewing)return;
      // 시 · 도 이름표: 한 명이면 그 요정으로, 여럿이면 그 시 · 도 요정들이 다 보이게 다가가요
      const rect=canvas!.getBoundingClientRect();
      const bubble=focused===null?regionTagsAt.pick(e.clientX-rect.left,e.clientY-rect.top):null;
      if(bubble){
        if(bubble.pins.length===1)focusChange.current?.(bubble.pins[0]);
        else flyTo(bubble.center.add(new THREE.Vector3(0,ELF_HEIGHT*.5,0)),THREE.MathUtils.clamp(6/(bubble.spread*2.6+.8),NAME_ZOOM+.3,5),camera.position.clone().sub(controls.target));
        return;
      }
      // 실제 요정 모양에 먼저 맞춰 보고(겹쳐 있어도 앞에 보이는 요정), 빗나가면 둘레 구로 넉넉하게
      const ray=rayAt(e.clientX,e.clientY);
      const hit=ray.intersectObjects(bodies,true)[0]??ray.intersectObjects(hitTargets,false)[0];
      const pin=hit?.object.userData.elf;
      if(typeof pin==="number"){focusChange.current?.(pin);return;}
      // 주인: 지도 위 트리 · 오두막 · 기차를 누르면 그 장식을 고른 채 장식 보관함이 열려요. 보이는 것만(숨긴 장식 · 안 열린 오두막은 빼요)
      if(!tools || focused!==null)return;
      const shown=(o:THREE.Object3D|null):boolean=>!o || (o.visible && shown(o.parent));
      const decorHit=ray.intersectObjects(decorTargets,true).find(h=>shown(h.object));
      const id=decorHit?.object.userData.decorId as DecorId|undefined;
      if(id)openDecor.current(id);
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
    // 시 · 도 이름표(편지 쓰기 위치 이름표와 같은 모양): 「서울 ④」. 처음 그릴 때 만들고 폭을 한 번 재요
    const regionTags=new Map<string,{el:HTMLDivElement;width:number}>();
    function regionTag(t:RegionTag){
      let made=regionTags.get(t.name);
      if(!made){
        const el=document.createElement("div");
        el.className=styles.regionTag;if(t.mine)el.dataset.mine="";
        const name=document.createElement("b");name.textContent=t.name;el.appendChild(name);
        if(t.count>1){const count=document.createElement("i");count.textContent=String(t.count);el.appendChild(count);}
        el.hidden=true;container.appendChild(el);
        made={el,width:0};regionTags.set(t.name,made);
      }
      return made.el;
    }
    function tagWidth(t:RegionTag){
      regionTag(t);
      const made=regionTags.get(t.name)!;
      if(!made.width){const was=made.el.hidden;made.el.hidden=false;made.width=made.el.offsetWidth;made.el.hidden=was;}
      return made.width||60;
    }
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
    let lastTime=0,drawn=false;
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
      const goal=previewing?lensGoal:focused!==null?frameRef.current?.lift??0:0; // 장식 판 · 편지(focusFrame) 위 빈 곳으로
      if(Math.abs(lens-goal)>1e-4){
        lens=calm?goal:THREE.MathUtils.damp(lens,goal,6,dt);
        if(lens<1e-3 && goal===0){lens=0;camera.clearViewOffset();}else camera.setViewOffset(cw,ch,0,lens*ch,cw,ch);
      }
      island.position.y=previewing||calm?0:.03*Math.sin(time*.001);
      // 요정 크기 · 방향: 확대할수록 조금씩 작게(붙어 있던 요정이 떨어져 보여요), 포커스한 요정은 크게 · 카메라 쪽으로
      const offsetNow=camera.position.clone().sub(controls.target);
      setIslandView(zoomNow(),previewing?null:focused,focused===null?null:Math.atan2(offsetNow.x,offsetNow.z));
      renderer.clear();
      renderer.render(scene,camera);
      if(!drawn){drawn=true;ready.current?.();}
      const nowAway=awayFromHome();
      if(nowAway!==wasAway){wasAway=nowAway;setAway(nowAway);}
      // 시 · 도 이름표: 다가가 있거나 장식을 놓을 땐 숨겨요. 겹치면 아래쪽(앞) 이름표가 위에
      const shownTags=regionTagsAt.update(camera,cw,ch,dt,!previewing && focused===null && zoomNow()<NAME_ZOOM,calm,tagWidth);
      for(const t of shownTags){
        const el=regionTag(t);
        el.hidden=t.shown<.02;
        if(!el.hidden){el.style.zIndex=String(t.order);el.style.opacity=String(Math.min(1,t.shown));el.style.transform=`translate3d(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px,0) translate(-50%,-100%) scale(${(.7+.3*t.shown).toFixed(3)})`;}
      }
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
      if(previewing){for(const t of tags)t.tag.hidden=true;return;}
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
    return ()=>{clearFace();clearFaces();showFace.current=()=>()=>{};showFaces.current=()=>()=>{};canvas.removeEventListener("webglcontextlost",glLost);
      container.replaceChildren();controls.dispose();canvas.removeEventListener("pointerdown",down);
      canvas.removeEventListener("pointermove",moveP);canvas.removeEventListener("pointerup",up);
      canvas.removeEventListener("pointercancel",cancel);observer.disconnect();visibility.disconnect();renderer.setAnimationLoop(null);scene.traverse(o=>{
      if(o instanceof THREE.Mesh || o instanceof THREE.Points){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}
    });envScene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});moon.shadow.dispose();renderer.dispose();};
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sceneKey 가 data 에서 3D 에 쓰는 값을 대신한다 (스티커 주소 등 안 쓰는 값이 바뀔 때는 다시 만들지 않는다)
  },[sceneKey,glAttempt,tools]);
  // 전체 보기의 얼굴: 섬 응답의 characterFaceUrl 이 바뀌면(만료로 새 주소가 오면) 다시 입혀요. 장면은 다시 만들지 않아요
  const faceKey=JSON.stringify(data.pins.map(p=>p.characterFaceUrl??null));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- faceKey 가 data.pins 의 얼굴 주소를 대신한다
  useEffect(()=>showFaces.current(data.pins.map(p=>p.characterFaceUrl)),[sceneKey,glAttempt,tools,faceKey]);
  useEffect(()=>{
    if(focusPin!==null && focusFace)return showFace.current(focusPin,focusFace);
  },[sceneKey,glAttempt,tools,focusPin,focusFace]);
  useEffect(()=>{if(shake)shakeEnvelope.current();},[shake]);
  // 장면을 만드는 효과보다 뒤에 둬야, 장면이 새로 만들어진 같은 렌더에서도 새 카메라 함수로 포커스한다
  // focusFrame 배율이 바뀌어도(지도에서 편지 다시 보기 시작 · 끝) 같은 요정에게 그 배율로 다시 다가가요
  const frameZoom=focusFrame?.zoom;
  useEffect(()=>{
    if(!inventoryOpen)focusCamera.current(focusPin);
  },[sceneKey,focusPin,glAttempt,inventoryOpen,frameZoom]);
  // 장식 화면을 열면 다음에 열릴 장식(모두 열렸으면 첫 장식)을 골라 섬에서 보여 줘요
  const shownId=inventoryOpen?picked??MILESTONES.find(m=>!opened.has(m.id))?.id??MILESTONES[0].id:null;
  useEffect(()=>{showDecor.current(opened,shownId,inventoryOpen);},[sceneKey,glAttempt,opened,shownId,inventoryOpen]);
  const pickedMilestone=MILESTONES.find(m=>m.id===shownId)??null;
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
    {glFailed && focusPin===null && !inventoryOpen && <button type="button" className={styles.glRetry} onClick={()=>{setGlFailed(false);setGlAttempt(n=>n+1);}}>3D 로 다시 보기</button>}
    <div ref={labels} hidden={inventoryOpen} className={styles.nameTags} aria-hidden />
    {recenter && away && !glFailed && focusPin===null && !inventoryOpen && <button type="button" className={styles.recenter} onClick={()=>goHomeView.current()}><Icon name="recenter" size={18}/>섬 전체 보기</button>}
    {inventoryOpen && <div className={styles.buildHud}>
      <div className={styles.regionPill}><PixelIcon name="milestone" size={16}/>마일스톤 장식</div>
      <button className={styles.round} aria-label="장식 닫기" onClick={closeInventory}><PixelIcon name="close" size={16}/></button>
    </div>}
    <section id="milestone-decor" hidden={!inventoryOpen} className={styles.tray} aria-label="마일스톤 장식">
      <h2>마일스톤 장식</h2>
      <p>편지 {progress.letters}통 · 누적 {progress.km.toLocaleString()}km · 장식 {openCount(progress)}/{MILESTONES.length} 열림</p>
      <div ref={gallery} className={styles.cards}>
        {MILESTONES.map(m=>{
          const open=opened.has(m.id);
          return <button key={m.id} data-locked={!open} aria-label={m.name+(open?"":" · 잠김")} aria-pressed={shownId===m.id} onClick={()=>setPicked(m.id)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-decor={m.id} alt="" width="52" height="52"/>
            <span>{open?m.short:<><PixelIcon name="milestone" size={10}/>{needShort(m)}</>}</span>
          </button>;
        })}
      </div>
      {pickedMilestone && (()=>{
        const open=opened.has(pickedMilestone.id);
        const need=pickedMilestone.need, now="letters" in need?progress.letters/need.letters:progress.km/need.km;
        return <div className={styles.detail} aria-live="polite">
          <div className={styles.detailHead}><b>{pickedMilestone.name}</b><span data-open={open}>{open?"섬에 있어요":"미리 보기"}</span></div>
          <p>{pickedMilestone.about}</p>
          <div className={styles.need}>
            <span>{needText(pickedMilestone)}이 되면 {pickedMilestone.where}에 생겨요</span>
            <span>{progressText(pickedMilestone,progress)}</span>
          </div>
          <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1,now)*100)}><i style={{width:`${Math.min(1,now)*100}%`}}/></div>
        </div>;
      })()}
    </section>
  </div>;
}
