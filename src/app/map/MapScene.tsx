"use client";
import { useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { LetterPopup } from "@/features/christmas-open/ui/LetterPopup";
import { SIGUNGU, regionLabel } from "@/entities/sigungu/lib/regions";
import { landmarkNames, landmarkKind, christmasLandmark } from "@/entities/christmas-map/landmark";
import { createIsland, type LandmarkPlacement } from "@/entities/christmas-map/island";
import { api } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import styles from "@/features/christmas-map/MapScene.module.css";

const schema=z.object({isOwner:z.boolean(),status:z.string(),name:z.string(),ownerSigunguCode:z.string(),letterCount:z.number(),pins:z.array(z.object({letterId:z.number().nullable(),senderNickname:z.string(),departureSigunguCode:z.string(),envelopeDesign:z.string().nullable(),envelopeImageUrl:z.string().nullable().default(null)}))});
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
  const storageKey=mapId?"milemap:landmarks:v1:"+mapId:null;
  const regions=[...new Set(data.pins.map(pin=>pin.departureSigunguCode))];
  const [collection,setCollection]=useState(()=>{
    const district=z.string().regex(/^\d{5}$/);
    const kind=z.string().regex(/^[0-3]$/);
    const empty={placements:{} as Record<string,LandmarkPlacement>,grown:[] as string[]};
    try{
      const raw=storageKey?localStorage.getItem(storageKey):null;
      if(!raw)return empty;
      const saved=JSON.parse(raw);
      if(saved?.version===2)return z.object({
        placements:z.record(kind,z.object({code:district,site:z.number().int().nonnegative().nullable(),turn:z.number().int().min(0).max(3)})),
        grown:z.array(kind)
      }).parse(saved);
      const legacy=z.record(kind,district).parse(saved);
      for(const [key,code] of Object.entries(legacy)){
        if(regions.includes(code)){empty.placements[key]={code,site:null,turn:0};empty.grown.push(key);}
      }
    }catch{return empty;}
    return empty;
  });
  const {placements,grown}=collection;
  const [inventoryOpen,setInventoryOpen]=useState(false);
  const [options,setOptions]=useState<{selectedSite:number|null;choices:number[]}>({selectedSite:null,choices:[]});
  const [site,setSite]=useState<number|null>(null);
  const [turn,setTurn]=useState(0);
  const [editing,setEditing]=useState<number|null>(null);
  const [destination,setDestination]=useState(data.ownerSigunguCode);
  const [saveError,setSaveError]=useState(false);
  const destinations=regions;
  const previewKind=data.isOwner && editing!==null && regions.some(r=>landmarkKind(r)===editing) ? editing : null;
  const placeOnMap=useRef<(values:Record<string,LandmarkPlacement>,kind:number|null,growth:number)=>void>(()=>{});
  function save(kind:number,code:string|null){
    if(!data.isOwner || !regions.some(r=>landmarkKind(r)===kind) || (code && !destinations.includes(code)))return;
    if(code && options.selectedSite===null)return;
    const next={...placements};
    if(code)next[kind]={code,site:options.selectedSite,turn};else delete next[kind];
    const updated={placements:next,grown:code?[...new Set([...grown,String(kind)])]:grown};
    setCollection(updated);setEditing(null);
    try{if(storageKey)localStorage.setItem(storageKey,JSON.stringify({version:2,...updated}));setSaveError(false);}
    catch{setSaveError(true);}
  }
  const [start,setStart]=useState<number|null>(null);
  const [focus,setFocus]=useState<number|null>(null);
  const [landmarkName,setLandmarkName]=useState<string|null>(null);
  const chooseRegion=useRef<(code:string|null)=>void>(()=>{});
  const gallery=useRef<HTMLDivElement>(null);
  const labels=useRef<HTMLDivElement>(null);
  const focusCamera=useRef<(code:string|null)=>void>(()=>{});
  const received=data.pins.flatMap(pin=>pin.letterId===null?[]:[{...pin,letterId:pin.letterId}]);
  const readable=data.isOwner && ["OPENED","CLOSED","READY_TO_OPEN"].includes(data.status);
  function close(){setStart(null);setFocus(null);chooseRegion.current(null);}
  useEffect(()=>{
    focusCamera.current(data.pins.find(pin=>pin.letterId===focus)?.departureSigunguCode??null);
  },[data,focus]);
  const canvasRef=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=canvasRef.current;
    if(!canvas)return;
    const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    const scene=new THREE.Scene();
    const {group:island,animate,select,placeLandmarks,updateSightlines}=createIsland(data.ownerSigunguCode,data.pins);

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
    placeOnMap.current=(values,kind,growth)=>{
      const {target,selectedSite,choices}=placeLandmarks(values,kind,growth);
      setOptions({selectedSite,choices});
      if(target){
        controls.target.copy(target);controls.target.y+=.18;
        camera.position.copy(cameraHome).add(controls.target);camera.zoom=2.8;
      }else if(previewing){
        controls.target.set(0,0,0);camera.position.copy(cameraHome);camera.zoom=1;
      }
      previewing=kind!==null;camera.updateProjectionMatrix();controls.update();refreshSightlines();
    };
    const markers=island.children.filter(child=>child.userData.home || child.userData.region);
    const container=labels.current!;
    const picked={marker:new THREE.Object3D(),tag:document.createElement("span")};
    picked.tag.hidden=true;container.appendChild(picked.tag);island.add(picked.marker);
    const tags=markers.map(marker=>{
      const code=marker.userData.home??marker.userData.region;
      const tag=document.createElement("span");tag.textContent=regionLabel(code);
      container.appendChild(tag);return {marker,tag,code};
    });
    focusCamera.current=code=>{
      setLandmarkName(null);
      const marker=tags.find(t=>t.code===code)?.marker;
      if(!marker){controls.target.set(0,0,0);camera.position.copy(cameraHome);camera.zoom=1;}
      else{controls.target.copy(marker.position);controls.target.z+=1.8;
        camera.position.copy(cameraHome).add(controls.target);camera.zoom=1.5;}
      camera.updateProjectionMatrix();controls.update();
    };
    chooseRegion.current=code=>{
      const center=select(code);
      if(!center || !code){focusCamera.current(null);return;}
      controls.target.copy(center);
      camera.position.copy(cameraHome).add(center);
      camera.zoom=2.8;camera.updateProjectionMatrix();controls.update();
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
      start=null;
      const rect=canvas!.getBoundingClientRect();
      const ray=new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
      const hits=ray.intersectObject(island,true).filter(({object})=>{
        for(let node:THREE.Object3D|null=object;node;node=node.parent){
          if(!node.visible)return false;
        }
        return true;
      });
      if(previewing){
        const spot=hits.find(({object})=>object.userData.site!==undefined);
        if(spot)setSite(spot.object.userData.site);
        return;
      }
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
        picked.tag.hidden=true;picked.tag.textContent="";
        chooseRegion.current(code);
      }else if(hit.object.userData.terrain){
        const p=island.worldToLocal(hit.point.clone());
        const nearest=SIGUNGU.reduce((best,d)=>{
          const dx=d.name==="울릉군"?2.73:(d.longitude-127.65)*1.48;
          const dz=d.name==="울릉군"?-2.45:(36-d.latitude)*1.84;
          const dist=(p.x-dx)**2+(p.z-dz)**2;
          return dist<best.dist?{dist,code:d.code}:best;
        },{dist:Infinity,code:""});
        chooseRegion.current(nearest.code);
        picked.marker.position.copy(p);
        picked.tag.textContent=regionLabel(nearest.code);
        picked.tag.hidden=false;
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
    renderer.setAnimationLoop(time=>{
      animate(time/1000);
      dust.position.y=-.18*Math.sin(time*.00035);dust.rotation.y=.09*Math.sin(time*.00015);
      controls.update();island.position.y=.035*Math.sin(time*.001);renderer.render(scene,camera);
      const occupied:{x:number;y:number}[]=[];
      for(const {marker,tag} of (picked.tag.textContent?[picked,...tags]:tags)){
        const v=marker.getWorldPosition(new THREE.Vector3());v.y+=marker===picked.marker?.09:marker.userData.home?1.22*marker.scale.y:.65;v.project(camera);
        const x=(1+v.x)*canvas.clientWidth/2,y=(1-v.y)*canvas.clientHeight/2;
        tag.hidden=occupied.some(p=>Math.abs(p.x-x)<75 && Math.abs(p.y-y)<22);
        if(!tag.hidden){tag.style.left=x+"px";tag.style.top=y+"px";occupied.push({x,y});}
      }
    });
    return ()=>{container.replaceChildren();controls.dispose();canvas.removeEventListener("pointerdown",down);
      canvas.removeEventListener("pointermove",move);canvas.removeEventListener("pointerup",up);
      canvas.removeEventListener("pointercancel",cancel);observer.disconnect();renderer.setAnimationLoop(null);scene.traverse(o=>{
      if(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}
    });sun.shadow.dispose();renderer.dispose();};
  },[data,readable]);
  useEffect(()=>{
    const unlocked=new Set(data.pins.map(p=>landmarkKind(p.departureSigunguCode)));
    const shown=Object.fromEntries(Object.entries(placements).filter(([kind,p])=>unlocked.has(Number(kind)) && data.pins.some(pin=>pin.departureSigunguCode===p.code)));
    if(previewKind!==null)shown[previewKind]={code:destination,site,turn};
    placeOnMap.current(shown,previewKind,grown.length);
  },[data,placements,previewKind,destination,site,turn,grown]);
  return <main className={styles.screen}><canvas className={styles.canvas} ref={canvasRef} aria-label="눈 산맥과 주인 트리가 있는 공중섬"/>
    <header className={styles.header}><div><h1>{data.name}의 마일맵</h1><p>편지 {data.letterCount}통 · 내 트리 {grown.length+1}단계</p></div></header>
    {!mapId && <div className={styles.caption}>{pending?"마일맵 불러오는 중":failed?"내 지도를 불러오지 못했어요 · 예시 섬":"미리보기 · 예시 섬"}</div>}
    {landmarkName && <button className={styles.landmarkBack} onClick={()=>chooseRegion.current(null)}>
      {landmarkName} · 전체 지도 보기
    </button>}
    <button type="button" className={styles.inventoryToggle} aria-controls="landmark-inventory" aria-expanded={inventoryOpen}
      onClick={()=>{setInventoryOpen(!inventoryOpen);setEditing(null);}}>
      {inventoryOpen?"보관함 닫기":"랜드마크 보관함"}
    </button>
    <section id="landmark-inventory" hidden={!inventoryOpen} className={styles.inventory} aria-label="랜드마크 보관함">
      <strong>랜드마크 보관함 <small>{new Set(regions.map(landmarkKind)).size} / {landmarkNames.length} 열림</small></strong>
      <div ref={gallery} className={styles.gallery}>
        {landmarkNames.map((name,kind)=>{
          const unlocked=regions.some(code=>landmarkKind(code)===kind);
          const saved=placements[kind];
          const placed=saved && regions.includes(saved.code)?saved:null;
          return <button key={name} aria-pressed={editing===kind} onClick={()=>{
            setEditing(editing===kind?null:kind);setDestination(placed?.code??regions[0]??"");setSite(placed?.site??null);setTurn(placed?.turn??0);
          }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img data-kind={kind} data-locked={!unlocked} alt="" width="40" height="40"/>
            <span>{name}<small>{!unlocked?"잠김 · 해금 조건 보기":placed?"배치됨 · "+regionLabel(placed.code):"열림 · 미배치"}</small></span>
          </button>;
        })}
      </div>
      {editing!==null && <div className={styles.editor}>
        <div className={styles.rule}>
          <b>{landmarkNames[editing]}</b>
          <p>{regions.some(code=>landmarkKind(code)===editing)
            ? regionLabel(regions.find(code=>landmarkKind(code)===editing)!)+"에서 편지를 받아 열렸어요."
            : "아래 대상 지역 중 한 곳에서 편지 1통을 받으면 열려요."}</p>
          <details key={editing}><summary>대상 지역 {unlockRegions[editing].length}곳 보기</summary>
            <p>{unlockRegions[editing].map(d=>regionLabel(d.code)).join(" · ")}</p>
          </details>
        </div>
        {previewKind!==null && <>
          <label>배치할 지역 <select value={destination} onChange={e=>{setDestination(e.target.value);setSite(null);}}>
            {destinations.map(code=><option key={code} value={code}>{regionLabel(code)}{code===data.ownerSigunguCode?" (내 지역)":""}</option>)}
          </select></label>
          <p className={styles.previewHint} role="status">{options.choices.length?"금빛 자리를 고르고 방향을 맞춰 주세요.":"편지와 겹치지 않는 자리가 부족해요. 다른 지역을 골라 주세요."}</p>
          {options.choices.map((id,i)=><button key={id} aria-pressed={options.selectedSite===id} onClick={()=>setSite(id)}>자리 {i+1}</button>)}
          {options.choices.length>0 && <button onClick={()=>setTurn((turn+1)%4)}>회전 · {turn*90}°</button>}
          <button className={styles.confirm} disabled={options.selectedSite===null} onClick={()=>save(editing,destination)}>여기에 배치</button>
          {placements[editing] && <button onClick={()=>save(editing,null)}>회수</button>}
        </>}
        <button onClick={()=>setEditing(null)}>{previewKind!==null?"취소":"닫기"}</button>
      </div>}
      {saveError && <small role="status">기기 저장 공간을 사용할 수 없어 이번 화면에만 배치했어요.</small>}
    </section>
    <div ref={labels} className={styles.regionLabels} />
    <button className={styles.cta} disabled={!readable || !received.length} onClick={()=>{setEditing(null);setInventoryOpen(false);setStart(0);}}>편지함 · {data.letterCount}</button>
    {start!==null && readable && received.length>0 && <QueryClientProvider client={client}>
      <LetterPopup letters={received} start={start} onFocus={setFocus} onClose={close}
        onSessionLost={()=>{close();refresh();}} onPreviewExpired={refresh}/>
    </QueryClientProvider>}
  </main>;
}
