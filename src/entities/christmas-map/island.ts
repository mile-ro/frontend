import { clearance, footprint } from "./landmark-spacing";
import * as T from "three";
import { isUnopened } from "./model";
import { christmasLandmark } from "./landmark";
import { MILO_HEIGHT, buildMilo, type MiloOutfit } from "@/seasons/christmas/milo-3d";
import { MILO_OUTFITS, letterPaper } from "@/seasons/christmas/objects";
import districts from "@/entities/sigungu/sigungu.json";
// 시군구 경계 다각형(SGIS 2025, 출처표시는 src/entities/sigungu/README.md). 생성 절차도 그 문서에 있다.
import polygonsDev from "@/entities/sigungu/sigungu-polys.json";

// Natural Earth 1:10m Admin 0 (public domain), clipped and triangulated offline.
import coast from "./korea-coast.json";
import { elfSpots, islandPoint, islandShape } from "./island-shape";

/** 지역 안 칸 번호의 상한(백엔드 landmarks 가 받는 site 는 0~999) */
const MAX_SITE_ID=1000;
const point=islandPoint;

export type LandmarkPlacement = {code:string;site:number|null;turn:number};

/** 시군구 중심(평면 좌표). 다각형이 없거나 어디에도 안 들면 가장 가까운 중심으로 정한다 */
const centers=districts.map(d=>({
  code:d.code,x:d.name==="울릉군"?2.73:(d.longitude-127.65)*1.48,
  z:d.name==="울릉군"?-2.45:(36-d.latitude)*1.84
}));
type Shape={polys:number[][][][];minX:number;maxX:number;minZ:number;maxZ:number};
// 시군구 다각형(평면 좌표). 배열 순서가 아니라 코드로 짝짓는다: sync:sigungu 로 목록 순서가 바뀌어도 엉뚱한 지역에 붙지 않는다.
// 코드가 없는 지역은 null(다각형 없음)이라 중심점 거리로 정한다.
const polygonByCode=new Map(polygonsDev.map(d=>[d.code,d]));
const shapes:(Shape|null)[]=districts.map(d=>{
  const pts=(polygonByCode.get(d.code)?.polys??[]).flatMap(poly=>poly.flat());
  if(!pts.length)return null;
  const xs=pts.map(p=>p[0]), zs=pts.map(p=>p[1]);
  return {polys:polygonByCode.get(d.code)!.polys,minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};
});
if(process.env.NODE_ENV!=="production"){
  const known=new Set(districts.map(d=>d.code));
  const missing=polygonsDev.filter(d=>!known.has(d.code)).map(d=>d.code);
  if(missing.length)console.warn("sigungu-polys.json 에 있고 sigungu.json 에 없는 코드:",missing);
}
function insideShape(s:Shape,x:number,z:number){
  if(x<s.minX||x>s.maxX||z<s.minZ||z>s.maxZ)return false;
  let inside=false;
  for(const poly of s.polys)for(const ring of poly){
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [xi,zi]=ring[i],[xj,zj]=ring[j];
      if((zi>z)!==(zj>z) && x<(xj-xi)*(z-zi)/(zj-zi)+xi)inside=!inside;
    }
  }
  return inside;
}
function districtAt(x:number,z:number){
  for(let i=0;i<shapes.length;i++){
    const s=shapes[i];
    if(s && insideShape(s,x,z))return i;
  }
  let best=0, distance=Infinity;
  centers.forEach((c,i)=>{
    const d=(c.x-x)**2+(c.z-z)**2;
    if(d<distance){distance=d;best=i;}
  });
  return best;
}
/** 요정 키(섬 단위). 섬 가로가 8 쯤이라 전체 보기에서는 콩알만 하고, 다가가면 또렷해요 */
export const ELF_HEIGHT=.36;
/** 한 섬에 세우는 요정 수 상한. 마일로 하나가 도형 30여 개라 폰에서 버거워지지 않게 최근 편지부터 이만큼만 세워요 */
const MAX_ELVES=48;
/** 셰이더가 받는 녹은 지역 수(상수여야 해요) */
const MAX_MELTS=64;


/** 서버의 envelopeDesign(옷 · 예전 오브제 · 사진) → 섬에 세울 요정 옷. 예전 오브제 · 사진 · 모르는 값은 편지지 옷을 따라가요 */
export function outfitOf(design:string|null|undefined):MiloOutfit{
  const code=letterPaper(design);
  return MILO_OUTFITS.find(o=>o.code===code)?.outfit??"elf";
}

/** 같은 씨앗이면 늘 같은 수열(나무 자리가 들어올 때마다 바뀌지 않게) */
function seeded(text:string){
  let h=2166136261;
  for(const ch of text)h=Math.imul(h^ch.charCodeAt(0),16777619);
  return ()=>{h=(Math.imul(h,1664525)+1013904223)>>>0;return h/4294967296;};
}

/** 편지 쓰기 무대(milo-stage)와 같은 눈 덮인 작은 나무 */
function snowTree(mat:(c:number)=>T.Material){
  const g=new T.Group();
  const trunk=new T.Mesh(new T.CylinderGeometry(.07,.09,.3,6),mat(0x7a5236));
  trunk.position.y=.15;g.add(trunk);
  for(const [r,h,y] of [[.5,.6,.55],[.4,.5,.9],[.28,.4,1.2]]){
    const c=new T.Mesh(new T.ConeGeometry(r,h,7),mat(0x2f6b47));c.position.y=y;c.castShadow=true;
    const snow=new T.Mesh(new T.ConeGeometry(r*.55,h*.35,7),mat(0xffffff));snow.position.y=y+h*.33;
    g.add(c,snow);
  }
  return g;
}

/** 안 읽은 편지 표시: 머리 위에 떠 있는 작은 봉투 (크림 종이 + 빨간 봉인) */
function tinyEnvelope(){
  const g=new T.Group();
  const paper=new T.MeshStandardMaterial({color:0xfff4e2,roughness:.7,emissive:0xffc95c,emissiveIntensity:.18});
  g.add(new T.Mesh(new T.BoxGeometry(.9,.6,.06),paper));
  const flap=new T.Shape();flap.moveTo(-.45,.3);flap.lineTo(.45,.3);flap.lineTo(0,-.06);flap.closePath();
  const f=new T.Mesh(new T.ShapeGeometry(flap),new T.MeshStandardMaterial({color:0xf0dcb8,roughness:.75,side:T.DoubleSide}));
  f.position.z=.031;g.add(f);
  const seal=new T.Mesh(new T.CylinderGeometry(.09,.09,.04,20).rotateX(Math.PI/2),new T.MeshStandardMaterial({color:0xc8322f,roughness:.45}));
  seal.position.set(0,-.04,.05);g.add(seal);
  return g;
}

export type IslandPin={departureSigunguCode:string;envelopeDesign?:string|null;departedAt?:string|null;arrivedAt?:string|null;openedAt?:string|null};
export type Elf={pinIndex:number;code:string;holder:T.Group;body:T.Group;hit:T.Mesh;home:T.Vector3;mark:T.Group|null};

/**
 * 마일섬 3D: 대한민국 모양의 눈 덮인 도톰한 섬 + 작은 나무 + 편지를 보낸 사람들이 만든 마일로 요정.
 * - 요정은 편지에 고른 지역에 서고, 발밑 눈이 녹아 풀이 보여요. 한 지역에 여럿이면 둘레로 벌어져 서요
 * - 이동 중(아직 도착 전)인 편지의 요정은 아직 섬에 없어요
 * - always: 최근 순서 밖이어도 꼭 세울 핀 번호(B7 내 요정)
 * - unreadMark: 도착했지만 안 읽은 편지의 요정 머리 위에 작은 봉투. 읽을 수 있는 때(개봉 뒤) 주인에게만 켜요
 * - 요정은 자기 자리 안에서만 가끔 조금씩 움직여요. hop 으로 통통 튀어요
 * - trees: 섬 위 작은 나무(지역 씨앗으로 늘 같은 자리). 첫 화면처럼 마일로가 걸어 다니는 곳은 끌 수 있어요
 */
export function createIsland(ownerCode:string, pins:IslandPin[], {unreadMark=false,trees=true,calm=false,always=null}:{unreadMark?:boolean;trees?:boolean;calm?:boolean;always?:number|null}={}) {
  const group=new T.Group();
  // 기차가 없어져서(#124) 보낸 편지는 모두 바로 섬에 요정으로 서요. 서버는 12/25 전엔 arrivedAt 을 비워 두니 그걸로 거르지 않아요.
  // 많으면 최근 MAX_ELVES 명만. always(B7 방금 보낸 내 요정)는 그 안에 없어도 세워요
  const latest=pins.map((pin,index)=>({pin,index})).slice(-MAX_ELVES);
  const arrived=always!==null && always<pins.length-MAX_ELVES?[{pin:pins[always],index:always},...latest.slice(1)]:latest;
  const codes=new Set(arrived.map(({pin})=>pin.departureSigunguCode));
  const verts=islandShape.verts;
  const clearings=[...new Set([ownerCode,...codes])].map(point).filter(p=>p!==undefined);
  function relief(x:number,z:number){
    const distance=clearings.reduce((min,p)=>Math.min(min,Math.hypot(x-p.x,z-p.z)),Infinity);
    const mask=T.MathUtils.smoothstep(distance,.42,.88);
    const ridge=Math.exp(-((x-.65+.55*z+.38*Math.sin(1.6*z))**2)/.26);
    const back=Math.exp(-((x-1.4)**2/.95+(z+1.42)**2/.55));
    const peak=.36*(ridge*(.83+.22*Math.cos(z*2.7))+back*1.2)*mask;
    const drifts = .5 + .5*Math.sin(2.8*x-z + Math.sin(3*z));
    return { y:.12+.05*Math.sin(2*x+z)+peak+.05*drifts };
  }
  const vertices:number[]=[], colors:number[]=[];
  const indices=[...coast.indices];
  const snow=new T.Color(0xf3f6f8), shade=new T.Color(0xdce6ee);
  function vertex(x:number,y:number,z:number,color:T.Color){
    vertices.push(x,y,z);colors.push(color.r,color.g,color.b);
    return vertices.length/3-1;
  }
  for(const [x,z] of verts){
    const {y}=relief(x,z);
    vertex(x,y,z,snow.clone().lerp(shade,.5+.5*Math.sin(x*1.8+z)*Math.cos(2.3*z-x)));
  }
  // 옆면: 해안선마다(본섬 · 제주 · 울릉 등) 아래로 갈수록 안으로 오므라드는 띠. 눈 바로 아래 풀 띠, 그 아래 흙 바위(편지 쓰기 섬과 같은 색)
  for(const boundary of coast.coasts){
    const outline=boundary.map(index=>new T.Vector2(...verts[index]));
    const ordered=T.ShapeUtils.isClockWise(outline)?[...boundary].reverse():boundary;
    const bounds=new T.Box2().setFromPoints(outline);
    const center=bounds.getCenter(new T.Vector2());
    const width=bounds.max.x-bounds.min.x;
    const thickness=Math.min(1.35,width*.5);
    let previous=ordered;
    let underside:T.Vector2[]=[];
    for(const [scale,depth,tint] of [[1.004,.05,0xeef3f6],[.998,.1,0x4d8a5a],[.985,.17,0x3f7a4c],
      [.93,.42,0xc79a6b],[.8,.7,0xa77b52],[.6,.9,0x84603f],[.4,1,0x5e4129]]){
      underside=[];
      const next=ordered.map(index=>{
        const [x,z]=verts[index];
        const seam=.5+.5*Math.sin(2.6*x+.7*z)*Math.cos(2*z);
        const px=center.x+(x-center.x)*scale, pz=center.y+(z-center.y)*scale;
        underside.push(new T.Vector2(px,pz));
        const y=relief(x,z).y*(1-depth)-thickness*depth*(.85+.3*seam);
        return vertex(px,y,pz,new T.Color(tint).multiplyScalar(.92+.12*seam));
      });
      previous.forEach((v,i)=>{
        const j=(i+1)%next.length;
        indices.push(v,previous[j],next[i],previous[j],next[j],next[i]);
      });
      previous=next;
    }
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(underside,[])){
      indices.push(previous[a],previous[b],previous[c]);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const top=new Float32Array(vertices.length/3);
  top.fill(1,0,verts.length);
  geometry.setAttribute("surfaceTop",new T.BufferAttribute(top,1));
  const land=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.85,flatShading:true,side:T.DoubleSide}));
  // 실제 눈 표면 높이: 윗면은 해안선 점만으로 이어진 큰 삼각형이라 relief() 와 다를 수 있어요. 요정 · 나무 · 장식은 이 높이에 세워요
  const down=new T.Raycaster(), from=new T.Vector3(), below=new T.Vector3(0,-1,0);
  function ground(x:number,z:number){
    down.set(from.set(x,5,z),below);
    const hit=down.intersectObject(land,false)[0];
    return hit?hit.point.y:relief(x,z).y;
  }

  // 요정 자리: 지역 기준점에서 시작해 같은 지역 요정은 황금각 나선으로 벌어져요
  const spots=elfSpots(arrived.map(({pin})=>pin.departureSigunguCode));
  const homes=arrived.map(({pin,index},i)=>{
    const code=pin.departureSigunguCode, {x,z}=spots[i];
    return {pin,index,code,at:new T.Vector3(x,ground(x,z),z)};
  });
  // 녹은 지역: 요정이 있는 지역마다 (가운데 x, z, 반지름). 반지름은 그 시군구 크기쯤이고 가장자리는 은은하게 번져요(경계를 딱 자르지 않아요)
  const melts=Array.from({length:MAX_MELTS},()=>new T.Vector3(0,0,0));
  const byCode=new Map<string,T.Vector3[]>();
  for(const h of homes)byCode.set(h.code,[...(byCode.get(h.code)??[]),h.at]);
  const meltList=[...byCode].slice(0,MAX_MELTS).map(([code,ats])=>{
    const c=ats.reduce((sum,a)=>sum.add(a),new T.Vector3()).divideScalar(ats.length);
    const shape=shapes[centers.findIndex(x=>x.code===code)];
    const size=shape?Math.hypot(shape.maxX-shape.minX,shape.maxZ-shape.minZ)*.5:.3;
    const spread=Math.max(...ats.map(a=>Math.hypot(a.x-c.x,a.z-c.z)));
    return new T.Vector3(c.x,c.z,Math.min(.95,Math.max(.42,size,spread+.3)));
  });
  meltList.forEach((m,i)=>melts[i].copy(m));
  land.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{melts:{value:melts},meltCount:{value:meltList.length}});
    shader.vertexShader="attribute float surfaceTop; varying float vTop; varying vec2 vGround;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vTop=surfaceTop;vGround=position.xz;");
    shader.fragmentShader=`uniform vec3 melts[${MAX_MELTS}];
      uniform int meltCount;
      varying float vTop;
      varying vec2 vGround;
      `+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float melt=0.;
      if(vTop>.99){
        float wobble=.05*sin(9.*vGround.x+5.*vGround.y)+.04*sin(7.*vGround.y-6.*vGround.x);
        for(int i=0;i<${MAX_MELTS};i++){
          if(i>=meltCount)break;
          float d=distance(vGround,melts[i].xy)/(melts[i].z*(1.+wobble));
          melt=max(melt,1.-smoothstep(.15,1.,d));
        }
        // 조명이 밝아서 바탕색은 진하게 둬야 풀빛이 날아가지 않아요. 풀 + 금빛을 섞은 노란 풀밭
        vec3 grass=mix(vec3(.25,.43,.22),vec3(.34,.48,.22),.5+.5*sin(13.*vGround.x+9.*vGround.y));
        vec3 golden=mix(grass,vec3(.66,.5,.16),.38);
        diffuseColor.rgb=mix(diffuseColor.rgb,golden,melt);
      }`).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(.2,.13,.03)*melt*melt;`);
  };
  land.userData.terrain=true;land.receiveShadow=true;group.add(land);

  // 요정: 옷마다 한 번 만들고 복제해요(도형 · 재질을 같이 써서 메모리를 아껴요)
  const templates=new Map<MiloOutfit,T.Group>();
  const hitGeo=new T.SphereGeometry(ELF_HEIGHT*.62,10,8);
  const hitMat=new T.MeshBasicMaterial({visible:false});
  const markTemplate=unreadMark?tinyEnvelope():null;
  const elves:Elf[]=homes.map(({pin,index,code,at})=>{
    const outfit=outfitOf(pin.envelopeDesign);
    let template=templates.get(outfit);
    if(!template){template=buildMilo(outfit);template.scale.setScalar(ELF_HEIGHT/MILO_HEIGHT);templates.set(outfit,template);}
    const holder=new T.Group(), body=template.clone(true);
    holder.position.copy(at);
    // 섬 가운데(카메라 쪽)를 보도록 살짝씩 다르게
    holder.rotation.y=Math.atan2(-at.x*.25,4-at.z)*.6+(index%5-2)*.12;
    holder.add(body);
    const hit=new T.Mesh(hitGeo,hitMat);hit.position.y=ELF_HEIGHT*.5;holder.add(hit);
    let mark:T.Group|null=null;
    if(markTemplate && isUnopened(pin)){
      mark=markTemplate.clone(true);mark.scale.setScalar(.15);mark.position.y=ELF_HEIGHT+.16;holder.add(mark);
    }
    holder.traverse(o=>{o.userData.elf=index;});
    group.add(holder);
    return {pinIndex:index,code,holder,body,hit,home:at.clone(),mark};
  });

  // 나무: 지역마다 같은 자리. 요정 · 서로와 떨어진 땅 위 삼각형 가운데에서 골라요
  const mat=(c:number)=>new T.MeshStandardMaterial({color:c,roughness:.9,flatShading:true});
  const treeGroup=new T.Group();treeGroup.userData.decor=true;
  if(trees){
    const rand=seeded(ownerCode);
    const picked:{x:number;z:number}[]=[];
    const count=coast.indices.length/3;
    for(let tries=0;tries<400 && picked.length<11;tries++){
      const t=Math.floor(rand()*count)*3;
      const [a,b,c]=[coast.indices[t],coast.indices[t+1],coast.indices[t+2]].map(i=>verts[i]);
      const x=(a[0]+b[0]+c[0])/3, z=(a[1]+b[1]+c[1])/3;
      if(homes.some(h=>Math.hypot(h.at.x-x,h.at.z-z)<.42))continue;
      if(picked.some(p=>Math.hypot(p.x-x,p.z-z)<.75))continue;
      if(z<-5.2)continue; // 위쪽 끝(휴전선 근처)은 좁아서 비워요
      picked.push({x,z});
      const tree=snowTree(mat);
      tree.scale.setScalar(.2+rand()*.12);
      tree.rotation.y=rand()*Math.PI*2;
      tree.position.set(x,ground(x,z)-.01,z);
      treeGroup.add(tree);
    }
  }
  group.add(treeGroup);

  // 랜드마크(마일스톤 장식) 자리: 요정이 있는 지역의 다각형 안쪽 격자 칸
  const scenery=new T.Group();
  group.add(scenery);
  const sites=new Map<string,{id:number;position:T.Vector3}[]>();
  function addSiteAt(code:string,x:number,z:number,id:number){
    const list=sites.get(code)??[];
    list.push({id,position:new T.Vector3(x,ground(x,z),z)});
    sites.set(code,list);
  }
  const meshSiteCount=new Map<string,number>();
  function addSite(x:number,z:number){
    const index=districtAt(x,z), code=centers[index].code;
    if(!codes.has(code) || shapes[index])return;
    const id=meshSiteCount.get(code)??0;
    if(id>=MAX_SITE_ID)return;
    meshSiteCount.set(code,id+1);
    addSiteAt(code,x,z,id);
  }
  shapes.forEach((s,index)=>{
    const code=centers[index].code;
    if(!s || !codes.has(code))return;
    const step=Math.min(.25,Math.max(.035,Math.min(s.maxX-s.minX,s.maxZ-s.minZ)/4));
    let id=0;
    for(let x=s.minX+step/2;x<=s.maxX;x+=step)
      for(let z=s.minZ+step/2;z<=s.maxZ;z+=step)
        if(id<MAX_SITE_ID && insideShape(s,x,z))addSiteAt(code,x,z,id++);
  });
  for(let i=0;i<coast.indices.length;i+=3){
    const [a,b,c]=coast.indices.slice(i,i+3).map(index=>verts[index]);
    addSite((a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3);
    addSite(a[0]*.8+b[0]*.1+c[0]*.1,a[1]*.8+b[1]*.1+c[1]*.1);
  }
  verts.forEach(([x,z])=>addSite(x,z));
  const elfFootprints=()=>elves.map(e=>footprint(new T.Box3(
    e.home.clone().add(new T.Vector3(-.13,0,-.13)),e.home.clone().add(new T.Vector3(.13,ELF_HEIGHT,.13)))));
  function placeLandmarks(placements:Record<string,LandmarkPlacement>,previewKind:number|null,_growth:number,dropPoint:{x:number;z:number}|null){
    for(const mesh of scenery.children){
      if(mesh instanceof T.Mesh){mesh.geometry.dispose();mesh.material.dispose();}
    }
    scenery.clear();
    const occupied=elfFootprints();
    let target:T.Vector3|null=null, selectedSite:number|null=null;
    let spots:{id:number;position:T.Vector3;replaces:number|null}[]=[];
    const placedFootprints:{kind:number;fp:ReturnType<typeof footprint>}[]=[];
    const entries=Object.entries(placements).sort(([a],[b])=>Number(Number(a)===previewKind)-Number(Number(b)===previewKind));
    for(const [kind,{code,site,turn}] of entries){
      const anchor=point(code);
      if(!codes.has(code) || !anchor)continue;
      const landmark=christmasLandmark(Number(kind));
      landmark.rotation.y=.24+turn*Math.PI/2;
      landmark.scale.setScalar(1.05); // 요정(높이 .36)보다 커 보이게
      const bounds=new T.Box3().setFromObject(landmark);
      const isPreview=Number(kind)===previewKind;
      const preferred=isPreview && dropPoint ? dropPoint : anchor;
      const spotsHere=(sites.get(code)??[]).flatMap(({id,position})=>{
        const candidate=footprint(bounds.clone().translate(position));
        if(!occupied.every(obstacle=>clearance(candidate,obstacle)>=.035))return [];
        const blockers=placedFootprints.filter(p=>p.kind!==Number(kind) && clearance(candidate,p.fp)<.035);
        if(blockers.length>1)return [];
        return [{id,position,replaces:blockers.length?blockers[0].kind:null}];
      }).sort((a,b)=>Math.hypot(a.position.x-preferred.x,a.position.z-preferred.z)-Math.hypot(b.position.x-preferred.x,b.position.z-preferred.z));
      const free=spotsHere.filter(s=>s.replaces===null);
      const chosen=isPreview
        ? spotsHere.find(c=>c.id===site)??free[0]??spotsHere[0]
        : free.find(c=>c.id===site)??free[0];
      const squeezed=!chosen && !isPreview ? {id:site??0,position:new T.Vector3(anchor.x+.2,ground(anchor.x+.2,anchor.z),anchor.z),replaces:null} : null;
      if(squeezed)landmark.scale.setScalar(.7);
      const place=chosen??squeezed;
      if(!place){landmark.geometry.dispose();landmark.material.dispose();continue;}
      if(isPreview){
        spots=spotsHere;
        selectedSite=place.id;
        target=place.position.clone();
        landmark.userData.preview=true;
      }
      landmark.position.copy(place.position);landmark.userData.landmark=code;
      scenery.add(landmark);
      placedFootprints.push({kind:Number(kind),fp:footprint(squeezed?new T.Box3().setFromObject(landmark):bounds.clone().translate(place.position))});
    }
    return {target,selectedSite,spots};
  }
  // 장식이 요정을 가리면 장식을 흐리게
  const localBounds=new WeakMap<T.Object3D,T.Box3>();
  function cameraBounds(object:T.Object3D,camera:T.Camera){
    let box=localBounds.get(object);
    if(!box){
      box=new T.Box3().setFromObject(object).applyMatrix4(group.matrixWorld.clone().invert());
      localBounds.set(object,box);
    }
    return box.clone().applyMatrix4(camera.matrixWorldInverse);
  }
  function updateSightlines(camera:T.Camera){
    if(!scenery.children.length)return;
    const people=elves.map(e=>cameraBounds(e.holder,camera));
    for(const mesh of scenery.children){
      if(!(mesh instanceof T.Mesh) || !mesh.userData.landmark)continue;
      const box=cameraBounds(mesh,camera);
      const obscures=people.some(b=>box.max.z>b.min.z &&
        box.min.x<b.max.x && box.max.x>b.min.x && box.min.y<b.max.y && box.max.y>b.min.y);
      mesh.material.transparent=obscures || !!mesh.userData.preview;
      mesh.material.opacity=obscures ? .24 : mesh.userData.preview ? .66 : 1;
      mesh.material.depthWrite=!obscures;
    }
  }

  // 요정 움직임: 가끔 자리 안에서 조금 옮기고 고개를 돌려요. hop 은 통통 두 번
  const rand=seeded(ownerCode+"-idle");
  const idle=elves.map(()=>({next:1+rand()*5,from:new T.Vector3(),to:new T.Vector3(),t:1,turnFrom:0,turnTo:0,hopT:-1,size:1,fade:1,own:false}));
  // 보기 상태(MapScene 이 매 프레임 알려 줘요): 확대할수록 요정을 조금씩 작게 해서 붙어 있던 요정들이 떨어져 보여요.
  // spotlight 요정은 크게 키우고 카메라(faceYaw) 쪽으로 몸을 돌려 얼굴이 보여요
  let crowd=1, spotlight:number|null=null, faceYaw:number|null=null;
  function setView(zoom:number,focusPin:number|null,yaw:number|null){
    crowd=T.MathUtils.clamp(1.35/Math.sqrt(zoom),.5,1.35);spotlight=focusPin;faceYaw=yaw;
  }
  /** 요정을 잠깐 투명하게(포커스한 요정을 가릴 때). 재질은 옷마다 같이 써서, 처음 흐릴 때 그 요정 것만 따로 복제해요 */
  function setFade(i:number,target:number){
    const s=idle[i];
    s.fade=target;
    if(!s.own && target<1){
      s.own=true;
      elves[i].body.traverse(o=>{if(o instanceof T.Mesh)o.material=(Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone());});
    }
  }
  function applyFade(i:number,dt:number){
    const s=idle[i], e=elves[i];
    if(!s.own)return;
    let current=1;
    e.body.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      for(const m of Array.isArray(o.material)?o.material:[o.material]){
        m.opacity=T.MathUtils.damp(m.opacity,s.fade,10,dt);current=m.opacity;
        m.transparent=m.opacity<.99;m.depthWrite=m.opacity>.6;
      }
    });
    if(e.mark)e.mark.visible=current>.6;
  }
  /** 나무도 포커스한 요정을 가리면 흐리게 */
  const treeFades=new Map<T.Object3D,number>();
  function setTreeFade(tree:T.Object3D,target:number){treeFades.set(tree,target);}
  elves.forEach((e,i)=>{idle[i].to.copy(e.home);idle[i].turnTo=e.holder.rotation.y;});
  let last:number|null=null;
  function hop(pinIndex:number){
    const i=elves.findIndex(e=>e.pinIndex===pinIndex);
    if(i>=0 && !calm)idle[i].hopT=0;
  }
  function animate(seconds:number){
    const dt=last===null?0:Math.min(.1,Math.max(0,seconds-last));last=seconds;
    for(const [tree,target] of treeFades){
      tree.traverse(o=>{
        if(!(o instanceof T.Mesh))return;
        const m=o.material as T.MeshStandardMaterial;
        m.opacity=T.MathUtils.damp(m.opacity,target,10,dt);m.transparent=m.opacity<.99;m.depthWrite=m.opacity>.6;
      });
      if(target>=1 && (tree.children[0] as T.Mesh|undefined)?.material && ((tree.children[0] as T.Mesh).material as T.Material).opacity>.995)treeFades.delete(tree);
    }
    elves.forEach((e,i)=>{
      const s=idle[i];
      const lit=e.pinIndex===spotlight;
      s.size=T.MathUtils.damp(s.size,lit?1.3:crowd,calm?60:6,dt);
      e.holder.scale.setScalar(s.size);
      applyFade(i,dt);
      if(lit && faceYaw!==null){ // 카메라 쪽으로 몸을 돌려요(가장 가까운 쪽으로 돌아요)
        const diff=Math.atan2(Math.sin(faceYaw-e.holder.rotation.y),Math.cos(faceYaw-e.holder.rotation.y));
        e.holder.rotation.y+=diff*Math.min(1,dt*7);
        s.t=1;s.next=Math.max(s.next,2);
      }else if(!calm){
        s.next-=dt;
        if(s.next<=0 && s.t>=1){
          s.next=3+rand()*6;s.t=0;s.from.copy(e.holder.position);
          const a=rand()*Math.PI*2, r=.012+rand()*.03;
          s.to.set(e.home.x+Math.cos(a)*r,0,e.home.z+Math.sin(a)*r);s.to.y=ground(s.to.x,s.to.z);
          s.turnFrom=e.holder.rotation.y;s.turnTo=s.turnFrom+(rand()-.5)*1.1;
        }
        if(s.t<1){
          s.t=Math.min(1,s.t+dt/1.4);
          const k=s.t<.5?2*s.t*s.t:1-(-2*s.t+2)**2/2;
          e.holder.position.lerpVectors(s.from,s.to,k);
          e.holder.rotation.y=s.turnFrom+(s.turnTo-s.turnFrom)*k;
          e.body.rotation.z=.06*Math.sin(s.t*Math.PI*4)*(1-s.t);
        }
      }
      let lift=0, squash=1;
      if(s.hopT>=0){
        s.hopT+=dt/.42;
        if(s.hopT>=2)s.hopT=-1;
        else{const k=s.hopT%1,decay=s.hopT<1?1:.55;lift=Math.sin(Math.PI*k)*.11*decay;squash=1+Math.sin(Math.PI*k)*.07*decay;}
      }
      e.body.position.y=lift;
      e.body.scale.set(ELF_HEIGHT/MILO_HEIGHT/Math.sqrt(squash),ELF_HEIGHT/MILO_HEIGHT*squash,ELF_HEIGHT/MILO_HEIGHT/Math.sqrt(squash));
      if(e.mark){
        e.mark.position.y=ELF_HEIGHT+.16+lift+(calm?0:.025*Math.sin(seconds*1.6+i));
        if(!calm)e.mark.rotation.y=.35*Math.sin(seconds*.9+i);
      }
    });
  }
  /** 해안선(섬 · 제주 · 울릉 각각). 지도 위 꼬마전구 줄을 두르는 자리예요 */
  const coastlines=coast.coasts.map(boundary=>boundary.map(index=>{
    const [x,z]=verts[index];
    return new T.Vector3(x,ground(x,z),z);
  }));
  /** 지역 기준점(땅 위). 첫 화면이 섬을 돌려 세울 때 써요 */
  const anchorOf=(code:string)=>{const p=point(code);return p?new T.Vector3(p.x,ground(p.x,p.z),p.z):null;};
  return {group,animate,elves,hop,setView,setFade,setTreeFade,trees:treeGroup.children,anchorOf,placeLandmarks,updateSightlines,coastlines,
    districtCodeAt:(x:number,z:number)=>centers[districtAt(x,z)].code};
}
