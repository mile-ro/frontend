import * as T from "three";
import { isUnopened } from "./model";
import { MILO_HEIGHT, buildMilo, type MiloOutfit } from "@/seasons/christmas/milo-3d";
import { outfitOf } from "@/seasons/christmas/objects";
import districts from "@/entities/sigungu/sigungu.json";
// 시군구 경계 다각형(SGIS 2025, 출처표시는 src/entities/sigungu/README.md). 생성 절차도 그 문서에 있다.
import polygonsDev from "@/entities/sigungu/sigungu-polys.json";

// Natural Earth 1:10m Admin 0 (public domain), clipped and triangulated offline.
import coast from "./korea-coast.json";
import { elfPins, elfSpots, islandPoint, islandShape } from "./island-shape";
import { coastBulbs, halo } from "./night-lights";
import { aurora, cabin, setAlpha, skyTrain } from "./decor";
import type { DecorId } from "./milestones";
import { christmasTree } from "@/seasons/christmas/xmas-tree";

const point=islandPoint;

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
/** 땅 위 촘촘한 점(섬 좌표 + 그 점의 시군구). 요정이 돌아다닐 자리예요. 처음 한 번만 만들어요 */
const LAND_STEP=.07;
let landCache:{x:number;z:number;code:string}[]|null=null;
function landGrid(){
  if(landCache)return landCache;
  const all=shapes.filter((s):s is Shape=>s!==null);
  const minX=Math.min(...all.map(s=>s.minX)),maxX=Math.max(...all.map(s=>s.maxX));
  const minZ=Math.min(...all.map(s=>s.minZ)),maxZ=Math.max(...all.map(s=>s.maxZ));
  landCache=[];
  for(let x=minX;x<=maxX;x+=LAND_STEP)for(let z=minZ;z<=maxZ;z+=LAND_STEP){
    for(let i=0;i<shapes.length;i++){
      const s=shapes[i];
      if(s && insideShape(s,x,z)){landCache.push({x,z,code:centers[i].code});break;}
    }
  }
  return landCache;
}
/** 시 · 도(코드 앞 두 자리). 광역시처럼 작은 곳에 요정이 많으면 둘레 도까지 같이 써요 */
const sidoOfCode=(code:string)=>code.slice(0,2);
const WIDER:Record<string,string>={"11":"41","28":"41","30":"44","36":"44","27":"47","26":"48","31":"48"};
/** 요정 키(섬 단위). 섬 가로가 8 쯤이라 전체 보기에서는 콩알만 하고, 다가가면 또렷해요 */
export const ELF_HEIGHT=.36;
/** 셰이더가 받는 녹은 지역 수(상수여야 해요) */
const MAX_MELTS=64;
/** 요정끼리 떨어지는 간격 · 돌아다니는 반경(처음 자리에서) · 걷는 속도(섬 단위/초) */
const ELF_SPACING=.3, ROAM=.5, WALK_SPEED=.14;


/** 서버의 envelopeDesign(옷 · 예전 오브제 · 사진) → 섬에 세울 요정 옷. 예전 오브제 · 사진 · 모르는 값은 편지지 옷을 따라가요 */
export { outfitOf }; // seasons/christmas/objects 로 옮겼어요. 예전 import 자리를 위해 그대로 내보내요

/** 같은 씨앗이면 늘 같은 수열(나무 자리가 들어올 때마다 바뀌지 않게) */
function seeded(text:string){
  let h=2166136261;
  for(const ch of text)h=Math.imul(h^ch.charCodeAt(0),16777619);
  return ()=>{h=(Math.imul(h,1664525)+1013904223)>>>0;return h/4294967296;};
}

/** 가로등: 가는 기둥 + 따뜻한 등 + 빛 무리 */
function streetLamp(){
  const g=new T.Group();
  const iron=new T.MeshStandardMaterial({color:0x2f3540,roughness:.5,metalness:.4});
  const post=new T.Mesh(new T.CylinderGeometry(.018,.026,.52,8),iron);post.position.y=.26;post.castShadow=true;
  const head=new T.Mesh(new T.BoxGeometry(.09,.1,.09),new T.MeshStandardMaterial({color:0xffe4a8,emissive:0xffc260,emissiveIntensity:1.6}));head.position.y=.56;
  const cap=new T.Mesh(new T.ConeGeometry(.085,.06,4).rotateY(Math.PI/4),iron);cap.position.y=.64;
  const glow=halo(.75,.75);glow.position.y=.56;
  g.add(post,head,cap,glow);
  return g;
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
export function createIsland(ownerCode:string, pins:IslandPin[], {unreadMark=false,trees=true,calm=false,always=null,decor=false}:{unreadMark?:boolean;trees?:boolean;calm?:boolean;always?:number|null;decor?:boolean}={}) {
  const group=new T.Group();
  // 기차가 없어져서(#124) 보낸 편지는 모두 바로 섬에 요정으로 서요. 서버는 12/25 전엔 arrivedAt 을 비워 두니 그걸로 거르지 않아요.
  // 많으면 최근 MAX_ELVES 명만. always(B7 방금 보낸 내 요정)는 그 안에 없어도 세워요
  const arrived=elfPins(pins.length,always).map(index=>({pin:pins[index],index}));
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
  // 높이 재기는 윗면 삼각형에만 광선을 쏴요(옆면은 눈 표면보다 아래라 처음 맞는 곳은 늘 윗면). 섬마다 relief() 가 달라서 결과는 이 섬 안에서만 기억해요
  const topSurface=new T.BufferGeometry();
  topSurface.setAttribute("position",geometry.getAttribute("position"));topSurface.setIndex(coast.indices);
  const topMesh=new T.Mesh(topSurface);
  const heights=new Map<string,number|null>();
  /** 섬 윗면 위면 높이, 섬 밖(작은 섬 다각형만 있고 땅이 없는 곳 등)이면 null */
  function landY(x:number,z:number){
    const key=x+","+z;
    if(heights.has(key))return heights.get(key)!;
    down.set(from.set(x,5,z),below);
    const y=down.intersectObject(topMesh,false)[0]?.point.y??null;
    heights.set(key,y);
    return y;
  }

  // 마일스톤 장식 자리를 먼저 비워 둬요(아직 안 열렸어도). 요정은 이 둘레와 그 뒤(카메라에서 가려지는 쪽)에 서거나 걷지 않아요
  const keepOut:{x:number;z:number;r:number;back:number;half:number}[]=[];
  const clearOf=(x:number,z:number)=>keepOut.every(k=>Math.hypot(k.x-x,k.z-z)>=k.r && !(z<k.z && k.z-z<k.back && Math.abs(x-k.x)<k.half));
  let treeSpot:T.Vector3|null=null;
  if(decor){
    const own=point(ownerCode);
    const mine=landGrid().filter(p=>p.code===ownerCode);
    const flat=(list:({x:number;z:number}|undefined)[])=>list.filter((p):p is {x:number;z:number}=>!!p).map(p=>({p,y:landY(p.x,p.z)})).find(c=>c.y!==null && c.y<.27);
    // 내 동네가 작은 섬이거나 산등성이뿐이면(영도구 등) 가장 가까운 평평한 땅에 세워요. 트리는 섬을 만들 때부터 늘 있어요
    const near=own?landGrid().map(p=>({p,d:Math.hypot(p.x-own.x,p.z-own.z)})).sort((a,b)=>a.d-b.d).slice(0,400).map(c=>c.p):[];
    const pick=flat([own,...mine])??flat(near);
    if(pick){treeSpot=new T.Vector3(pick.p.x,pick.y!,pick.p.z);keepOut.push({x:treeSpot.x,z:treeSpot.z,r:.5,back:.9,half:.32});}
  }

  // 요정이 돌아다닐 땅: 자기 시 · 도 안의 평평한 눈밭(산등성이는 빼요). 요정이 많아 좁으면 둘레 도까지
  const territories=new Map<string,T.Vector3[]>();
  const sidoCount=new Map<string,number>();
  for(const {pin} of arrived){const k=sidoOfCode(pin.departureSigunguCode);sidoCount.set(k,(sidoCount.get(k)??0)+1);}
  // 높이는 요정 기준점에서 REACH 안의 점만 재요(자리 잡는 범위 1.2 + 돌아다니는 반경 ROAM)
  const REACH=1.2+ROAM;
  const anchorsBySido=new Map<string,{x:number;z:number}[]>();
  for(const {pin} of arrived){
    const a=point(pin.departureSigunguCode);
    if(a)anchorsBySido.set(sidoOfCode(pin.departureSigunguCode),[...(anchorsBySido.get(sidoOfCode(pin.departureSigunguCode))??[]),a]);
  }
  for(const [k,n] of sidoCount){
    let area=landGrid().filter(p=>sidoOfCode(p.code)===k);
    if(area.length<n*14 && WIDER[k])area=area.concat(landGrid().filter(p=>sidoOfCode(p.code)===WIDER[k]));
    const anchors=anchorsBySido.get(k);
    if(anchors)area=area.filter(p=>anchors.some(a=>Math.hypot(a.x-p.x,a.z-p.z)<=REACH));
    territories.set(k,area.filter(p=>clearOf(p.x,p.z)).map(p=>({p,y:landY(p.x,p.z)})).filter(c=>c.y!==null && c.y<.27).map(c=>new T.Vector3(c.p.x,c.y!,c.p.z)));
  }
  /** (x, z) 에서 radius 안, 장식 자리를 피한 평평한 땅(가까운 순). 자기 시 · 도에 빈 땅이 없을 때 써요 */
  const openNear=(x:number,z:number,radius:number)=>landGrid()
    .filter(p=>Math.hypot(p.x-x,p.z-z)<=radius && clearOf(p.x,p.z))
    .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))
    .map(p=>({p,y:landY(p.x,p.z)})).filter(c=>c.y!==null && c.y<.27).map(c=>new T.Vector3(c.p.x,c.y!,c.p.z));
  // 처음 자리: 자기 시군구에서 가장 가까운 빈 땅. 요정끼리 ELF_SPACING 이상 떨어져요(못 찾으면 조금씩 좁혀요).
  // 마일스톤 장식(트리) 자리는 주인 시군구라, 주인과 같은 동네에서 온 편지가 자기 시 · 도에 빈 땅이 없으면 둘레 땅으로 넓혀 찾아요.
  // 어떤 경우에도 장식 둘레(keepOut) 안에는 서지 않아요
  const fallback=elfSpots(arrived.map(({pin})=>pin.departureSigunguCode));
  const placedHomes:T.Vector3[]=[];
  const homes=arrived.map(({pin,index},i)=>{
    const code=pin.departureSigunguCode, anchor=point(code)??fallback[i];
    const area=territories.get(sidoOfCode(code))??[];
    const near=[...area].sort((a,b)=>Math.hypot(a.x-anchor.x,a.z-anchor.z)-Math.hypot(b.x-anchor.x,b.z-anchor.z));
    let at:T.Vector3|undefined;
    const spaced=(list:T.Vector3[],within:number)=>{
      for(const gap of [ELF_SPACING,ELF_SPACING*.75,ELF_SPACING*.5]){
        const found=list.find(p=>Math.hypot(p.x-anchor.x,p.z-anchor.z)<within && placedHomes.every(h=>Math.hypot(h.x-p.x,h.z-p.z)>=gap));
        if(found)return found;
      }
    };
    at=spaced(near,1.2)??spaced(openNear(anchor.x,anchor.z,2.4),2.4);
    if(!at){ // 그래도 없으면 예비 자리. 장식 둘레 안이면 가장 가까운 바깥 땅으로 옮겨요
      const f=fallback[i];
      const out=clearOf(f.x,f.z)?f:landGrid().filter(p=>clearOf(p.x,p.z)).sort((a,b)=>Math.hypot(a.x-f.x,a.z-f.z)-Math.hypot(b.x-f.x,b.z-f.z))[0]??f;
      at=new T.Vector3(out.x,ground(out.x,out.z),out.z);
    }
    at=at.clone();
    placedHomes.push(at);
    return {pin,index,code,at};
  });
  // 녹은 지역: 요정이 있는 지역마다 (가운데 x, z, 반지름). 눈이 녹아 흙 · 풀밭이 드러나요. 가까운 지역끼리는 한 덩어리로 이어지고 경계는 뭉뚱그려요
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
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){return .55*noise(p)+.3*noise(p*2.3+7.1)+.15*noise(p*5.1-3.7);}
      `+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float melt=0.;
      if(vTop>.99){
        // 지역마다 둥근 무게를 더해서(메타볼) 가까운 지역은 한 덩어리로 이어지고, 가장자리는 노이즈로 울퉁불퉁 뭉개요
        float field=0.;
        for(int i=0;i<${MAX_MELTS};i++){
          if(i>=meltCount)break;
          float d=distance(vGround,melts[i].xy)/melts[i].z;
          field+=exp(-d*d*1.1);
        }
        float n=fbm(vGround*3.2), fine=noise(vGround*14.);
        float edge=field+(n-.5)*.38+(fine-.5)*.08;
        float soil=smoothstep(.2,.3,edge); // 눈이 녹아 드러난 흙
        float grass=smoothstep(.34,.46,edge-(fbm(vGround*6.+4.)-.5)*.25); // 그 안쪽 풀밭(군데군데 흙이 비쳐요)
        vec3 dirt=mix(vec3(.22,.14,.08),vec3(.34,.22,.12),fbm(vGround*9.));
        vec3 green=mix(vec3(.11,.30,.10),vec3(.22,.44,.13),fbm(vGround*7.+2.));
        green=mix(green,vec3(.36,.42,.14),smoothstep(.62,.8,fine)*.5); // 마른 풀 몇 군데
        vec3 ground=mix(dirt,green,grass);
        // 경계 바로 바깥에 녹다 만 눈 얼룩
        float slush=smoothstep(.12,.22,edge)*(1.-soil);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,vec3(.78,.8,.82),.5),slush*step(.55,fine));
        diffuseColor.rgb=mix(diffuseColor.rgb,ground,soil);
        melt=grass;
      }`).replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(.02,.05,.015)*melt;`);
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

  // 오두막 자리: 요정이 돌아다니는 곳에서 가장 먼 평평한 눈밭(섬 앞 가운데 쪽을 조금 더 좋아해요)
  let cabinSpot:T.Vector3|null=null;
  if(decor){
    const far=landGrid().filter((_,i)=>i%2===0 && _.z>-4.6 && clearOf(_.x,_.z))
      .map(p=>({p,score:Math.min(1.6,...homes.map(h=>Math.hypot(h.at.x-p.x,h.at.z-p.z)))-.18*Math.hypot(p.x-.5,p.z-.4)}))
      .sort((a,b)=>b.score-a.score);
    // 요정 사이가 좁아 넉넉한 자리가 없으면(해운대 주인 + 편지 2통 등) 조건을 줄여 가며 찾아요. 자리가 없으면 오두막이 열려도 · 미리 봐도 안 보였어요(#164)
    for(const [gap,tries] of [[ROAM+.5,60],[ROAM,240],[.3,Infinity]]){
      for(const c of far.filter(c=>homes.every(h=>Math.hypot(h.at.x-c.p.x,h.at.z-c.p.z)>gap)).slice(0,tries)){
        const y=landY(c.p.x,c.p.z);
        if(y!==null && y<.24 && landY(c.p.x+.3,c.p.z)!==null && landY(c.p.x-.3,c.p.z)!==null && landY(c.p.x,c.p.z+.3)!==null){cabinSpot=new T.Vector3(c.p.x,y,c.p.z);break;}
      }
      if(cabinSpot)break;
    }
    if(cabinSpot){
      keepOut.push({x:cabinSpot.x,z:cabinSpot.z,r:.55,back:.9,half:.4});
      // 작은 나무는 오두막 자리보다 먼저 세워져서, 그 자리에 선 나무는 치워요(반투명 미리 보기가 나무에 덮이지 않게)
      for(const t of [...treeGroup.children])if(Math.hypot(t.position.x-cabinSpot.x,t.position.z-cabinSpot.z)<.45)treeGroup.remove(t);
    }
  }

  // 가로등 5개: 섬 곳곳 평평한 눈밭에 고르게(서로 멀리). 요정이 돌아다니는 자리 · 나무 · 장식 자리와는 떨어져요
  const lamps:{x:number;z:number}[]=[];
  if(trees){
    const rand=seeded(ownerCode+"-lamps");
    const flat=landGrid().filter((_,i)=>i%3===0).map(p=>({x:p.x,z:p.z}))
      .filter(p=>p.z>-5 && clearOf(p.x,p.z) && keepOut.every(k=>Math.hypot(k.x-p.x,k.z-p.z)>.75) && homes.every(h=>Math.hypot(h.at.x-p.x,h.at.z-p.z)>.7) && treeGroup.children.every(t=>Math.hypot(t.position.x-p.x,t.position.z-p.z)>.3));
    const onLand=(p:{x:number;z:number})=>{const y=landY(p.x,p.z);return y!==null && y<.27;}; // 섬 밖 · 산등성이는 빼요
    let first=flat[Math.floor(rand()*flat.length)];
    while(first && lamps.length<5){
      if(!onLand(first)){flat.splice(flat.indexOf(first),1);first=flat[Math.floor(rand()*flat.length)];continue;}
      lamps.push(first);
      // 이미 선 가로등들과 가장 먼 곳(가장자리로 쏠리지 않게 약간 섞어요)
      first=flat.map(p=>({p,d:Math.min(...lamps.map(l=>Math.hypot(l.x-p.x,l.z-p.z)))*(.85+rand()*.3)}))
        .filter(c=>c.d>.85).sort((a,b)=>b.d-a.d)[0]?.p;
    }
    for(const {x,z} of lamps){
      const y=ground(x,z);
      const lamp=streetLamp();lamp.scale.setScalar(.85);lamp.position.set(x,y-.01,z);treeGroup.add(lamp);
    }
  }

  /** 돌아다닐 땅: 자기 시 · 도 땅 중 처음 자리 둘레(ROAM). 시 · 도 밖으로 밀려난 요정은 둘레의 빈 땅(장식 자리 빼고) */
  function roamArea(e:Elf){
    const own=(territories.get(sidoOfCode(e.code))??[]).filter(p=>Math.hypot(p.x-e.home.x,p.z-e.home.z)<=ROAM);
    return own.length>=4?own:openNear(e.home.x,e.home.z,ROAM);
  }
  // 요정 움직임: 가끔 자리 안에서 조금 옮기고 고개를 돌려요. hop 은 통통 두 번
  const rand=seeded(ownerCode+"-idle");
  const idle=elves.map(e=>({next:.5+rand()*4,from:new T.Vector3(),to:new T.Vector3(),t:1,dur:1,turnFrom:0,turnTo:0,hopT:-1,size:1,
    start:e.home.clone(),area:roamArea(e)}));
  /** 다음에 걸어갈 곳: 처음 자리 둘레(ROAM) 안, 다른 요정이 서 있거나 가는 곳과 떨어진 땅 */
  function roamTarget(i:number){
    const {area}=idle[i];
    for(let tries=0;tries<14 && area.length;tries++){
      const p=area[Math.floor(rand()*area.length)];
      const d=Math.hypot(p.x-elves[i].holder.position.x,p.z-elves[i].holder.position.z);
      if(d<.12 || d>.45)continue;
      if(lamps.some(l=>Math.hypot(l.x-p.x,l.z-p.z)<.22) || !clearOf(p.x,p.z))continue; // 가로등 · 장식 자리는 피해 걸어요
      const from=elves[i].holder.position;
      if([.25,.5,.75].some(k=>!clearOf(from.x+(p.x-from.x)*k,from.z+(p.z-from.z)*k)))continue; // 가는 길에 장식을 뚫고 지나가지 않게
      if(elves.every((o,j)=>j===i || (Math.hypot(o.holder.position.x-p.x,o.holder.position.z-p.z)>=ELF_SPACING*.8 && Math.hypot(idle[j].to.x-p.x,idle[j].to.z-p.z)>=ELF_SPACING*.8)))return p;
    }
    return null;
  }
  // 보기 상태(MapScene 이 매 프레임 알려 줘요): 확대할수록 요정을 조금씩 작게 해서 붙어 있던 요정들이 떨어져 보여요.
  // spotlight 요정은 크게 키우고 카메라(faceYaw) 쪽으로 몸을 돌려 얼굴이 보여요
  let crowd=1, spotlight:number|null=null, faceYaw:number|null=null;
  function setView(zoom:number,focusPin:number|null,yaw:number|null){
    crowd=T.MathUtils.clamp(1.35/Math.sqrt(zoom),.5,1.35);spotlight=focusPin;faceYaw=yaw;
  }
  elves.forEach((e,i)=>{idle[i].to.copy(e.home);idle[i].turnTo=e.holder.rotation.y;});
  let last:number|null=null;
  function hop(pinIndex:number){
    const i=elves.findIndex(e=>e.pinIndex===pinIndex);
    if(i>=0 && !calm)idle[i].hopT=0;
  }
  function animate(seconds:number){
    const dt=last===null?0:Math.min(.1,Math.max(0,seconds-last));last=seconds;
    animateDecor(calm?0:seconds);
    elves.forEach((e,i)=>{
      const s=idle[i];
      let walk=0;
      const lit=e.pinIndex===spotlight;
      s.size=T.MathUtils.damp(s.size,lit?1.3:crowd,calm?60:6,dt);
      e.holder.scale.setScalar(s.size);
      if(lit && faceYaw!==null){ // 카메라 쪽으로 몸을 돌려요(가장 가까운 쪽으로 돌아요)
        const diff=Math.atan2(Math.sin(faceYaw-e.holder.rotation.y),Math.cos(faceYaw-e.holder.rotation.y));
        e.holder.rotation.y+=diff*Math.min(1,dt*7);
        if(s.t<1){s.t=1;e.home.copy(e.holder.position);e.body.rotation.z=0;}
        s.next=Math.max(s.next,2);
      }else if(!calm){
        s.next-=dt;
        if(s.next<=0 && s.t>=1){
          s.next=1.5+rand()*4.5;
          const target=roamTarget(i);
          if(target){
            s.t=0;s.from.copy(e.holder.position);s.to.copy(target);
            s.dur=Math.max(1.4,s.from.distanceTo(s.to)/WALK_SPEED);
            s.turnFrom=e.holder.rotation.y;
            const want=Math.atan2(s.to.x-s.from.x,s.to.z-s.from.z);
            s.turnTo=s.turnFrom+Math.atan2(Math.sin(want-s.turnFrom),Math.cos(want-s.turnFrom));
          }
        }
        if(s.t<1){
          s.t=Math.min(1,s.t+dt/s.dur);
          const k=s.t<.5?2*s.t*s.t:1-(-2*s.t+2)**2/2;
          e.holder.position.lerpVectors(s.from,s.to,k);
          e.holder.rotation.y=s.turnFrom+(s.turnTo-s.turnFrom)*Math.min(1,s.t*s.dur/.5); // 먼저 갈 쪽으로 돌고 걸어요
          walk=Math.abs(Math.sin(s.t*s.dur*Math.PI*2.4))*.03*Math.min(1,(1-s.t)*6);
          e.body.rotation.z=.08*Math.sin(s.t*s.dur*Math.PI*2.4);
          if(s.t>=1){e.home.copy(s.to);e.body.rotation.z=0;}
        }
      }
      let lift=0, squash=1;
      if(s.hopT>=0){
        s.hopT+=dt/.42;
        if(s.hopT>=2)s.hopT=-1;
        else{const k=s.hopT%1,decay=s.hopT<1?1:.55;lift=Math.sin(Math.PI*k)*.11*decay;squash=1+Math.sin(Math.PI*k)*.07*decay;}
      }
      e.body.position.y=lift+walk;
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
  // 마일스톤 장식: 처음엔 모두 숨겨 두고 setDecor 로 열린 것 · 미리 보는 것만 보여요
  const decorGroup=new T.Group();group.add(decorGroup);
  const decorItems=new Map<DecorId,{object:T.Object3D;update:(t:number)=>void;view:{target:T.Vector3;zoom:number}}>();
  // 주인이 지도에서 눌러 장식 보관함을 여는 장식(트리 · 오두막 · 기차). 맞은 조각의 userData.decorId 로 어떤 장식인지 알아요
  const decorTargets:T.Object3D[]=[];
  const tag=(o:T.Object3D,id:DecorId)=>{o.traverse(c=>{c.userData.decorId=id;});decorTargets.push(o);};
  if(decor){
    if(treeSpot){
      // 내 동네 트리는 섬을 만들 때부터 별만 달고 서 있어요. 마일스톤 「트리 장식」(편지 1통)은 장식볼 · 전구만 붙여요
      const xmas=christmasTree();xmas.scale.setScalar(.4);xmas.position.copy(treeSpot);xmas.rotation.y=.4;
      const star=halo(.8,.85);star.position.set(treeSpot.x,treeSpot.y+.68,treeSpot.z);
      decorGroup.add(xmas,star);tag(xmas,"tree");
      decorItems.set("tree",{object:xmas.userData.ornaments as T.Group,update:t=>(xmas.userData.twinkle as (t:number)=>void)(t),view:{target:treeSpot.clone().add(new T.Vector3(0,.3,0)),zoom:2.3}});
    }
    if(cabinSpot){
      const c=cabin();c.position.copy(cabinSpot);c.rotation.y=-.35+.7*(cabinSpot.x>.5?1:0);c.scale.setScalar(1.1);tag(c,"cabin");
      decorItems.set("cabin",{object:c,update:t=>(c.userData.update as (t:number)=>void)(t),view:{target:cabinSpot.clone().add(new T.Vector3(0,.25,0)),zoom:2.3}});
    }
    const bulbs=coastBulbs(coastlines,.1,16);
    decorItems.set("bulbs",{object:bulbs.points,update:bulbs.update,view:{target:new T.Vector3(.45,.55,.45),zoom:1}});
    const sky=skyTrain(new T.Vector3(.6,2.1,-7.2),3.4,1);tag(sky,"train");
    decorItems.set("train",{object:sky,update:t=>(sky.userData.update as (t:number)=>void)(t),view:{target:new T.Vector3(.5,1.1,-2.5),zoom:.85}});
    const lights=aurora(new T.Vector3(.5,.6,-9.5),13);
    decorItems.set("aurora",{object:lights,update:t=>(lights.userData.update as (t:number)=>void)(t),view:{target:new T.Vector3(.5,1.3,-3),zoom:.8}});
    for(const item of decorItems.values()){item.object.visible=false;if(!item.object.parent)decorGroup.add(item.object);}
  }
  let ghost:DecorId|null=null;
  /** open: 조건을 채운 장식(그대로 보여요), preview: 반투명으로 미리 보여 줄 장식(아직 안 열린 것) */
  function setDecor(open:Set<DecorId>,preview:DecorId|null){
    ghost=preview!==null && !open.has(preview)?preview:null;
    for(const [id,item] of decorItems){
      item.object.visible=open.has(id) || id===ghost;
      setAlpha(item.object,id===ghost?.45:1);
    }
  }
  function animateDecor(seconds:number){
    for(const [id,item] of decorItems){
      if(!item.object.visible)continue;
      if(id===ghost)setAlpha(item.object,.32+.16*Math.sin(seconds*3)); // 미리 보기는 숨 쉬듯 흐려졌다 짙어져요
      item.update(seconds);
    }
  }
  /** 장식을 보여 줄 카메라 자리(섬 좌표) */
  const decorView=(id:DecorId)=>decorItems.get(id)?.view??null;

  /** 지역 기준점(땅 위). 첫 화면이 섬을 돌려 세울 때 써요 */
  const anchorOf=(code:string)=>{const p=point(code);return p?new T.Vector3(p.x,ground(p.x,p.z),p.z):null;};
  return {group,animate,elves,hop,setView,anchorOf,coastlines,setDecor,decorView,decorTargets,
    districtCodeAt:(x:number,z:number)=>centers[districtAt(x,z)].code};
}
