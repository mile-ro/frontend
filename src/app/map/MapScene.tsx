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
  const [stage,setStage]=useState<"shelf"|"place"|"done">("shelf");
  const [options,setOptions]=useState<{selectedSite:number|null;choices:number[]}>({selectedSite:null,choices:[]});
  const [site,setSite]=useState<number|null>(null);
  const [turn,setTurn]=useState(0);
  const [editing,setEditing]=useState<number|null>(null);
  const [destination,setDestination]=useState(data.ownerSigunguCode);
  const [saveError,setSaveError]=useState(false);
  const destinations=regions;
  const previewKind=stage==="place" && data.isOwner && editing!==null && regions.some(r=>landmarkKind(r)===editing) ? editing : null;
  const placeOnMap=useRef<(values:Record<string,LandmarkPlacement>,kind:number|null,growth:number,keepView:boolean)=>void>(()=>{});
  function save(kind:number,code:string|null){
    if(!data.isOwner || !regions.some(r=>landmarkKind(r)===kind) || (code && !destinations.includes(code)))return;
    if(code && options.selectedSite===null)return;
    const next={...placements};
    if(code)next[kind]={code,site:options.selectedSite,turn};else delete next[kind];
    const updated={placements:next,grown:code?[...new Set([...grown,String(kind)])]:grown};
    setCollection(updated);setStage(code?"done":"shelf");
    try{if(storageKey)localStorage.setItem(storageKey,JSON.stringify({version:2,...updated}));setSaveError(false);}
    catch{setSaveError(true);}
  }
  const [start,setStart]=useState<number|null>(null);
  const [focus,setFocus]=useState<number|null>(null);
  const [landmarkName,setLandmarkName]=useState<string|null>(null);
  const chooseRegion=useRef<(code:string|null)=>void>(()=>{});
  const gallery=useRef<HTMLDivElement>(null);
  const spotLayer=useRef<HTMLDivElement>(null);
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
    let framedRegion:string|null=null;
    let spots:{button:HTMLButtonElement;position:THREE.Vector3}[]=[];
    placeOnMap.current=(values,kind,growth,keepView)=>{
      const {target,selectedSite,spots:available}=placeLandmarks(values,kind,growth);
      setOptions({selectedSite,choices:available.map(spot=>spot.id)});
      spotLayer.current?.replaceChildren();
      spots=[];
      available.forEach(({id,position},index)=>{
        const button=document.createElement("button");
        button.type="button";button.className=styles.spot;button.textContent="+";
        button.setAttribute("aria-label","빈자리 "+(index+1));
        button.setAttribute("aria-pressed",String(selectedSite===id));
        button.onclick=()=>setSite(id);
        spotLayer.current?.appendChild(button);spots.push({button,position});
      });
      const region=kind===null?null:values[kind]?.code;
      if(target && region!==framedRegion){
        controls.target.copy(target);controls.target.y+=.18;
        camera.position.copy(cameraHome).add(controls.target);camera.zoom=3.7;
      }else if(!target && !keepView && (previewing || framedRegion)){
        controls.target.set(0,0,0);camera.position.copy(cameraHome);camera.zoom=1;
      }
      if(!keepView)framedRegion=region;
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
      if(previewing || !start || start.id!==e.pointerId)return;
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
      controls.update();island.position.y=previewing?0:.035*Math.sin(time*.001);renderer.render(scene,camera);
      for(const {button,position} of spots){
        const v=island.localToWorld(position.clone()).project(camera);
        button.style.left=(1+v.x)*canvas.clientWidth/2+"px";
        button.style.top=(1-v.y)*canvas.clientHeight/2+"px";
      }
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
    placeOnMap.current(shown,previewKind,grown.length,stage==="done");
  },[data,placements,previewKind,destination,site,turn,grown,stage]);
  function selectItem(kind:number){
    const saved=placements[kind];
    setEditing(kind);
    setDestination(saved && regions.includes(saved.code)?saved.code:regions[0]??"");
    setSite(saved?.site??null);setTurn(saved?.turn??0);
  }
  function changeRegion(offset:number){
    const i=(regions.indexOf(destination)+offset+regions.length)%regions.length;
    setDestination(regions[i]);setSite(null);
  }
  return <main className={styles.screen}><canvas className={styles.canvas} ref={canvasRef} aria-label="눈 산맥과 주인 트리가 있는 공중섬"/>
    <div ref={spotLayer} className={styles.spotLayer} />
    {!inventoryOpen && <header className={styles.header}><div><h1>{data.name}의 마일맵</h1><p>편지 {data.letterCount}통 · 내 트리 {grown.length+1}단계</p></div></header>}
    {!mapId && <div className={styles.caption}>{pending?"마일맵 불러오는 중":failed?"내 지도를 불러오지 못했어요 · 예시 섬":"미리보기 · 예시 섬"}</div>}
    {landmarkName && !inventoryOpen && <button className={styles.landmarkBack} onClick={()=>chooseRegion.current(null)}>{landmarkName} · 전체 지도 보기</button>}
    {!inventoryOpen && <button type="button" className={styles.inventoryToggle} aria-controls="landmark-inventory"
      onClick={()=>{chooseRegion.current(null);setStage("shelf");setInventoryOpen(true);selectItem(regions.length?landmarkKind(regions[0]):0);}}>랜드마크 보관함</button>}
    {inventoryOpen && <div className={styles.buildHud}>
      <div className={styles.regionPill}>{stage==="shelf"?"랜드마크 보관함":<>
        {stage==="place" && regions.length>1 && <button aria-label="이전 지역" onClick={()=>changeRegion(-1)}>‹</button>}
        {regionLabel(destination)}
        {stage==="place" && regions.length>1 && <button aria-label="다음 지역" onClick={()=>changeRegion(1)}>›</button>}
      </>}</div>
      <button className={styles.round} aria-label={stage==="shelf"?"보관함 닫기":"보관함으로 돌아가기"} onClick={()=>{
        if(stage==="shelf")setInventoryOpen(false);
        setStage("shelf");
      }}>{stage==="shelf"?"×":"↶"}</button>
    </div>}
    {stage==="done" && inventoryOpen && <div className={styles.toast} role="status">✦　배치 완료</div>}
    <section id="landmark-inventory" hidden={!inventoryOpen} className={styles.tray} aria-label="랜드마크 보관함">
      <div className={styles.handle}/>
      <h2>{stage==="shelf"?"랜드마크 보관함":editing!==null?landmarkNames[editing]:""}</h2>
      <p>{stage==="shelf"?"모델 4종 중 "+new Set(regions.map(landmarkKind)).size+"종 열림":
        stage==="done"?regionLabel(destination)+"에 배치했어요.":
        options.choices.length?"편지를 가리지 않는 빈자리 · "+(options.choices.indexOf(options.selectedSite!)+1)+" / "+options.choices.length:"빈자리가 부족해요. 다른 지역을 골라 주세요."}</p>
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
          {placements[editing] && <button onClick={()=>save(editing,null)}>회수</button>}
          <button className={styles.primary} onClick={()=>setStage("place")}>{placements[editing]?"다시 옮기기":"배치 시작"}</button>
        </div>:
        <details key={editing}><summary>잠금 해제 조건</summary><p>다음 지역 중 한 곳에서 첫 편지를 받으면 열려요.</p>{unlockRegions[editing].map(d=>regionLabel(d.code)).join(" · ")}</details>:
        stage==="place"?<div className={styles.actions}>
          <button disabled={!options.choices.length} onClick={()=>setTurn((turn+1)%4)}>↻ 방향</button>
          <button className={styles.primary} disabled={options.selectedSite===null} onClick={()=>save(editing,destination)}>여기에 놓기</button>
        </div>:<div className={styles.actions}><button className={styles.primary} onClick={()=>{selectItem(editing);setStage("place");}}>다시 옮기기</button></div>)}
      {saveError && <small role="status">기기 저장 공간을 사용할 수 없어 이번 화면에만 배치했어요.</small>}
    </section>
    <div ref={labels} hidden={inventoryOpen} className={styles.regionLabels} />
    {!inventoryOpen && <button className={styles.cta} disabled={!readable || !received.length} onClick={()=>setStart(0)}>편지함 · {data.letterCount}</button>}
    {start!==null && readable && received.length>0 && <QueryClientProvider client={client}>
      <LetterPopup letters={received} start={start} onFocus={setFocus} onClose={close}
        onSessionLost={()=>{close();refresh();}} onPreviewExpired={refresh}/>
    </QueryClientProvider>}
  </main>;
}
