import { clearance, footprint } from "./landmark-spacing";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { postRailway } from "./post-train";
import { autoRail } from "./railway";
import { isInTransit, isUnopened } from "./model";
import { christmasLandmark } from "./landmark";
import districts from "@/entities/sigungu/sigungu.json";
// 시군구 경계 다각형(SGIS 2025, 출처표시는 src/entities/sigungu/README.md). 생성 절차도 그 문서에 있다.
import polygonsDev from "@/entities/sigungu/sigungu-polys.json";

// Natural Earth 1:10m Admin 0 (public domain), clipped and triangulated offline.
import coast from "./korea-coast.json";
// 구역 번호 판(미리 계산). 만드는 법은 scripts/build-district-grid.mjs
import prebuiltGrid from "./district-grid.json";

/** 지역 안 칸 번호의 상한(백엔드 landmarks 가 받는 site 는 0~999) */
const MAX_SITE_ID=1000;
/** 지역을 눌러 펼칠 때 그리는 편지 오브제 수의 상한. 넘으면 나선이 이웃 지역 · 바다로 번진다 */
const MAX_EXPANDED=24;
/** 기찻길이 지나지 않는 외딴 섬: 제주(시 · 도 코드 50) · 울릉군 */
const isRemoteIsland=(code:string)=>code.startsWith("50")||code==="47940";

function point(code: string) {
  const district = districts.find(d => d.code === code);
  if (!district) return;
  // The eastern islands are enlarged and inset to stay visible on a phone.
  if (district.name === "울릉군") return {x:2.73,z:-2.45};
  const x=(district.longitude-127.65)*1.48, z=(36-district.latitude)*1.84;
  // Coastal districts whose small islands were omitted still need a land anchor.
  let closest=coast.vertices[0], distance=Infinity;
  for(const vertex of coast.vertices){
    const squared=(x-vertex[0])**2+(z-vertex[1])**2;
    if(squared<distance){closest=vertex;distance=squared;}
  }
  return {x:closest[0],z:closest[1]};
}

/** 열어볼 편지가 있으면 오브제를 은은하게 빛나게 해요 */
function glow(object: T.Object3D) {
  object.traverse(part => {
    if (part instanceof T.Mesh) {
      const m = part.material as T.MeshStandardMaterial;
      m.emissive.setHex(0xffc75e); m.emissiveIntensity = .35;
    }
  });
}

function model(kind: "tree" | "gift" | "mail") {
  const group = new T.Group();
  function part(g: T.BufferGeometry, color: number, x=0,y=0,z=0) {
    const m = new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.68}));
    m.position.set(x,y,z); m.castShadow=true; group.add(m); return m;
  }
  const box=(w:number,h:number,d:number)=>new RoundedBoxGeometry(w,h,d,3,.035);
  const ball=(r:number)=>new T.SphereGeometry(r,12,10);
  if(kind==="tree"){
    part(new T.CylinderGeometry(.075,.095,.3,12),0x885335,0,.15);
    for(let i=0;i<3;i++){
      part(new T.LatheGeometry([[.018,0],[.93,0],[1,.045],[.98,.12],[.72,.42],[.39,.75],[.08,.98],[0,1]].map(([r,h])=>new T.Vector2(r*(.34-i*.071),h*.42-.21)),24),[0x69a567,0x78af70,0x88b87d][i],0,.43+i*.21);
      for(let j=0;j<5;j++){
        const a=j*1.257+i;
        part(ball(.032),j%2?0xffdb80:0xcd6651,Math.cos(a)*(.24-i*.055),.32+i*.21,Math.sin(a)*(.24-i*.055));
      }
    }
    const star=new T.Shape();
    for(let i=0;i<10;i++){
      const angle=Math.PI/2+i*Math.PI/5,r=i%2?.047:.099;
      if(i===0)star.moveTo(r*Math.cos(angle),r*Math.sin(angle));
      else star.lineTo(r*Math.cos(angle),r*Math.sin(angle));
    }
    star.closePath();
    part(new T.ExtrudeGeometry(star,{depth:.035,bevelSize:.012,bevelThickness:.012,bevelSegments:2}),0xffcc55,0,1.1);
  }else if(kind==="gift"){
    part(box(.46,.38,.41),0xe2a149,0,.22);
    part(box(.49,.10,.44),0xf5bb65,0,.42);
    part(box(.077,.45,.45),0xffead3,0,.25);
    part(box(.49,.45,.065),0xffead3,0,.25);
    for(const sign of [-1,1]){
      const loop=part(new T.TorusGeometry(.082,.022,8,20),0xffe9d3,sign*.073,.52);
      loop.scale.y=.65; loop.rotation.z=sign*.45;
    }
  }else{
    part(box(.57,.40,.17),0xc63844,0,.26);
    const flap=new T.CatmullRomCurve3([new T.Vector3(-.245,.41,.096),new T.Vector3(0,.24,.11),new T.Vector3(.245,.41,.096)]);
    part(new T.TubeGeometry(flap,24,.036,8,false),0xffe9ce);
    part(ball(.017),0xffebdf,0,.235,.118);
  }
  return group;
}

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
const MASK_W=256, MASK_H=384;
/** 구역 번호 판. 편지와 상관없이 늘 같다. 98,304픽셀 × 시군구 검사라 직접 계산하면 PC 1.5초, 느린 폰 수 초라서
 *  scripts/build-district-grid.mjs 가 미리 만든 district-grid.json 을 읽는다(sigungu.json · sigungu-polys.json 을 바꾸면 npm run build:grid) */
let districtGrid:Uint16Array|null=null;
function pixelPoint(index:number){
  return [-4+((index%MASK_W)+.5)*8/MASK_W, -6+(Math.floor(index/MASK_W)+.5)*12/MASK_H] as const;
}
function districtIdGrid(){
  if(districtGrid)return districtGrid;
  const grid=new Uint16Array(MASK_W*MASK_H);
  const fresh=prebuiltGrid.codes.length===districts.length&&prebuiltGrid.codes.every((code,i)=>code===districts[i].code);
  if(fresh){
    let at=0;
    for(let i=0;i<prebuiltGrid.rle.length;i+=2){const end=at+prebuiltGrid.rle[i+1];grid.fill(prebuiltGrid.rle[i],at,end);at=end;}
    if(process.env.NODE_ENV!=="production"){ // 미리 만든 판이 districtAt 과 어긋났는지 몇 곳만 본다(다각형만 바뀐 경우를 잡는다)
      for(let k=0;k<64;k++){
        const i=Math.floor(k*grid.length/64), [x,z]=pixelPoint(i);
        if(grid[i]!==districtAt(x,z)){console.warn("district-grid.json 이 낡았어요. npm run build:grid 를 실행하세요");break;}
      }
    }
    return districtGrid=grid;
  }
  console.warn("district-grid.json 의 시군구 목록이 sigungu.json 과 달라 직접 계산해요(느려요). npm run build:grid 를 실행하세요");
  for(let i=0;i<grid.length;i++){const [x,z]=pixelPoint(i);grid[i]=districtAt(x,z);}
  return districtGrid=grid;
}

/** glowUnopened: 안 연 편지를 빛내기. 주인에게만 켠다 (백엔드가 친구에게는 openedAt 을 가려서, 읽은 편지도 안 읽은 것처럼 보이기 때문) */
export function createIsland(ownerCode:string, pins:{departureSigunguCode:string;envelopeDesign?:string|null;departedAt?:string|null;arrivedAt?:string|null;openedAt?:string|null}[], glowUnopened=true) {
  const group=new T.Group();
  const anchors=new Map([...new Set([ownerCode,...pins.map(pin=>pin.departureSigunguCode)])].map(code=>[code,point(code)]));
  const owner=anchors.get(ownerCode);
  const codes=new Set(pins.filter(p=>!isInTransit(p)).map(p=>p.departureSigunguCode));
  const clearings=[...new Set([ownerCode,...codes])].map(point).filter(p=>p!==undefined);
  function relief(x:number,z:number){
    const distance=clearings.reduce((min,p)=>Math.min(min,Math.hypot(x-p.x,z-p.z)),Infinity);
    const mask=T.MathUtils.smoothstep(distance,.42,.88);
    const ridge=Math.exp(-((x-.65+.55*z+.38*Math.sin(1.6*z))**2)/.26);
    const back=Math.exp(-((x-1.4)**2/.95+(z+1.42)**2/.55));
    const peak=.36*(ridge*(.83+.22*Math.cos(z*2.7))+back*1.2)*mask;
    const drifts = .5 + .5*Math.sin(2.8*x-z + Math.sin(3*z));
    const snow=.84+.16*drifts;
    return { y:.09+.052*Math.sin(2*x+z)+peak+.045*drifts*snow, snow };
  }
  const vertices:number[]=[], colors:number[]=[], uvs:number[]=[];
  const indices=[...coast.indices];
  const meadow=new T.Color(0x869060), shadedGrass=new T.Color(0x75805f), frost=new T.Color(0xedeedc);
  function vertex(x:number,y:number,z:number,color:T.Color){
    vertices.push(x,y,z);colors.push(color.r,color.g,color.b);uvs.push(x,z+y*.45);
    return vertices.length/3-1;
  }
  for(const [x,z] of coast.vertices){
    const {y}=relief(x,z);
    const mottling=1+.08*Math.sin(7*x+3*z)*Math.cos(9*z-x);
    vertex(x,y,z,meadow.clone().lerp(shadedGrass,.5+.5*Math.sin(x*1.8+z)).multiplyScalar(mottling));
  }
  // Bedrock and topsoil follow each coastline, including Jeju and offshore islands.
  for(const boundary of coast.coasts){
    const outline=boundary.map(index=>new T.Vector2(...coast.vertices[index] as [number,number]));
    const ordered=T.ShapeUtils.isClockWise(outline)?[...boundary].reverse():boundary;
    const bounds=new T.Box2().setFromPoints(outline);
    const center=bounds.getCenter(new T.Vector2());
    const width=bounds.max.x-bounds.min.x;
    const thickness=Math.min(.95,width*.38);
    let previous=ordered;
    let underside:T.Vector2[]=[];
    // Each lower stratum draws inward. Smaller islands get a proportionate root.
    for(const [scale,depth,tint] of [[.998,.13,0xd6c29b],[.965,.38,0xad8862],
      [.87,.63,0x896849],[.72,.85,0x6c573f],[.56,1,0x4c331c]]){
      underside=[];
      const next=ordered.map(index=>{
        const [x,z]=coast.vertices[index];
        const seam=.5+.5*Math.sin(2.6*x+.7*z)*Math.cos(2*z);
        const px=center.x+(x-center.x)*scale, pz=center.y+(z-center.y)*scale;
        underside.push(new T.Vector2(px,pz));
        const y=relief(x,z).y*(1-depth)-thickness*depth*(.85+.3*seam);
        return vertex(px,y,pz,new T.Color(tint).multiplyScalar(.9+.15*seam));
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
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const grain=new Uint8Array(128*128*4);
  let seed=1743;
  for(let i=0;i<grain.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    grain.fill(178+(seed%78),i,i+3);grain[i+3]=255;
  }
  const texture=new T.DataTexture(grain,128,128);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipMapLinearFilter;
  texture.generateMipmaps=true;texture.needsUpdate=true;
  const land=new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,map:texture,bumpMap:texture,bumpScale:.024,roughness:.9,side:T.DoubleSide
  }));
  // A shared region mask resolves dense city districts even inside one terrain triangle.
  const width=MASK_W,height=MASK_H, maskBytes=new Uint8Array(width*height*4);
  const grid=districtIdGrid();
  // Store land coverage alongside the district ID so coastal selections have a closed outline.
  const coastline=document.createElement("canvas");
  coastline.width=width;coastline.height=height;
  const coverage=coastline.getContext("2d")!;
  for(const boundary of coast.coasts){
    coverage.beginPath();
    boundary.forEach((index,i)=>{
      const [x,z]=coast.vertices[index];
      const u=(x+4)*width/8,v=(z+6)*height/12;
      if(i===0)coverage.moveTo(u,v);else coverage.lineTo(u,v);
    });
    coverage.closePath();coverage.fill();
  }
  const coastPixels=coverage.getImageData(0,0,width,height).data;
  for(let row=0;row<height;row++)for(let col=0;col<width;col++){
    const index=grid[row*width+col];
    const offset=(row*width+col)*4;
    maskBytes[offset]=index%256;maskBytes[offset+1]=Math.floor(index/256);
    maskBytes[offset+2]=codes.has(centers[index].code)||centers[index].code===ownerCode?0:255;
    maskBytes[offset+3]=coastPixels[offset+3];
  }
  function selectionOutline(code:string){
    const id=centers.findIndex(center=>center.code===code);
    const outline:T.Vector3[]=[];
    function belongs(pixel:number){
      const i=pixel*4;
      return maskBytes[i+3]>0 && maskBytes[i]+256*maskBytes[i+1]===id;
    }
    for(let row=0;row<height;row++)for(let col=0;col<width;col++){
      const pixel=row*width+col;
      if(!belongs(pixel))continue;
      if(col>0 && col+1<width && row>0 && row+1<height &&
        belongs(pixel-1) && belongs(pixel+1) && belongs(pixel-width) && belongs(pixel+width))continue;
      const x=-4+(col+.5)*8/width,z=-6+(row+.5)*12/height;
      outline.push(new T.Vector3(x,relief(x,z).y,z));
    }
    return outline;
  }
  const maskTexture=new T.DataTexture(maskBytes,width,height);
  maskTexture.needsUpdate=true;
  const selected={value:-1};
  const top=new Float32Array(vertices.length/3);
  top.fill(1,0,coast.vertices.length);
  geometry.setAttribute("surfaceTop",new T.BufferAttribute(top,1));
  land.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{regionMask:{value:maskTexture},selectedRegion:selected,snowTint:{value:frost}});
    shader.vertexShader="attribute float surfaceTop; varying float vTop; varying vec2 vGround;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vTop=surfaceTop;vGround=position.xz;");
    shader.fragmentShader=`uniform sampler2D regionMask;
      uniform float selectedRegion;
      uniform vec3 snowTint;
      varying float vTop;
      varying vec2 vGround;
      float isSelectedDistrict(vec4 sampleValue){
        vec2 idBytes=floor(sampleValue.rg*255.+.5);
        return 1.-step(.5,abs(dot(idBytes,vec2(1.,256.))-selectedRegion));
      }
      float selectedLand(vec2 uv){
        vec4 neighbor=texture2D(regionMask,uv);
        return isSelectedDistrict(neighbor)*neighbor.a;
      }
      `+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      vec2 regionUV=(vGround+vec2(4.,6.))/vec2(8.,12.);
      vec2 strokeX=dFdx(regionUV)*1.7,strokeY=dFdy(regionUV)*1.7;
      if(vTop>.99){
        vec4 district=texture2D(regionMask,regionUV);
        diffuseColor.rgb=mix(diffuseColor.rgb,snowTint,district.b*(.84+.06*sin(4.*vGround.x-vGround.y)));
        if(isSelectedDistrict(district)>.5){
          float interior=min(min(selectedLand(regionUV+strokeX),selectedLand(regionUV-strokeX)),
                             min(selectedLand(regionUV+strokeY),selectedLand(regionUV-strokeY)));
          vec3 fill=mix(diffuseColor.rgb,vec3(1.,.68,.065),.76);
          diffuseColor.rgb=mix(vec3(.34,.15,.018),fill,interior);
        }
      }`);
  };
  land.material.addEventListener("dispose",()=>maskTexture.dispose());
  land.userData.terrain=true;land.receiveShadow=true;group.add(land);
  const tree=owner?model("tree"):null;
  let targetScale=1, previousTime:number|null=null;
  if(tree && owner){
    tree.userData.home=ownerCode;
    tree.position.set(owner.x,relief(owner.x,owner.z).y,owner.z);
    group.add(tree);
  }
  const offsetAnchors=new Map<string,{x:number;z:number}>();
  const letterAnchors=new Map<string,{x:number;z:number}>();
  for(const code of codes){
    const p=point(code);if(!p)continue;
    const gift=pins.some(pin=>!isInTransit(pin) && pin.departureSigunguCode===code && /gift|present/i.test(pin.envelopeDesign??""));
    const marker=model(gift?"gift":"mail");
    if(glowUnopened && pins.some(pin=>!isInTransit(pin) && pin.departureSigunguCode===code && isUnopened(pin)))glow(marker);
    // Leave the district center available for its landmark. Keep the envelope on land.
    const offset=coast.vertices.reduce((best,v)=>{
      const d=Math.hypot(v[0]-p.x,v[1]-p.z);
      const score=Math.abs(d-.68)+.2*Math.hypot(v[0]-p.x-.68,v[1]-p.z);
      return score<best.score?{score,x:v[0],z:v[1]}:best;
    },{score:Infinity,x:p.x,z:p.z});
    offsetAnchors.set(code,offset);
    letterAnchors.set(code,p);
    marker.position.set(offset.x,relief(offset.x,offset.z).y+.06,offset.z);
    marker.traverse(part=>{part.userData.region=code;});marker.rotation.y=-.22;group.add(marker);
  }
  // Reserve both the grouped marker and every position it can expand into.
  function spread(code:string,order:number){
    const anchor=letterAnchors.get(code);
    if(!anchor)return null;
    const center=anchors.get(code)!;
    const radius=.39*Math.sqrt(order);
    const angle=Math.atan2(anchor.z-center.z,anchor.x-center.x)+(order-1)*Math.PI*(3-Math.sqrt(5));
    const x=anchor.x+radius*Math.cos(angle),z=anchor.z+radius*Math.sin(angle);
    return new T.Vector3(x,relief(x,z).y+.16,z);
  }
  function letterFootprints(){
    const reserved=groupedLetters
      .map(o=>footprint(new T.Box3().setFromObject(o)));
    const orders=new Map<string,number>();
    for(const pin of pins){
      if(isInTransit(pin))continue;
      const code=pin.departureSigunguCode,order=orders.get(code)??0;
      orders.set(code,order+1);
      const at=spread(code,order);
      if(at){
        const height=pin.envelopeDesign==="TREE"?.67:.34;
        reserved.push(footprint(new T.Box3(
          at.clone().add(new T.Vector3(-.20,0,-.20)),at.clone().add(new T.Vector3(.20,height,.20)))));
      }
    }
    return reserved;
  }
  // Reserve the letter and home footprints before placing any scenery.
  const scenery=new T.Group();
  group.add(scenery);
  const sites=new Map<string,{id:number;position:T.Vector3}[]>();
  function addSiteAt(code:string,x:number,z:number,id:number){
    const list=sites.get(code)??[];
    list.push({id,position:new T.Vector3(x,relief(x,z).y,z)});
    sites.set(code,list);
  }
  // 경계 다각형이 없는 지역(울릉군, 다각형 매칭 실패)만 메시 표본점을 쓴다. 다각형이 있으면 아래 격자 칸만 쓴다.
  // 번호는 지역 안에서 0부터 차례로 매긴다. 백엔드가 받는 칸 번호는 0~999 라서 메시 순서 번호를 그대로 쓰면 넘친다.
  const meshSiteCount=new Map<string,number>();
  function addSite(x:number,z:number){
    const index=districtAt(x,z), code=centers[index].code;
    if(!codes.has(code) || shapes[index])return;
    const id=meshSiteCount.get(code)??0;
    if(id>=MAX_SITE_ID)return;
    meshSiteCount.set(code,id+1);
    addSiteAt(code,x,z,id);
  }
  // 다각형 지역은 안쪽을 일정 간격 격자로 나눠 빈자리를 만든다. 칸 번호는 지역 안에서 고정(0,1,2...).
  // 간격은 지역 크기에 맞춘다. 서울 구처럼 작은 지역도 칸이 몇 개는 나오게 0.035~0.25 사이로 제한한다.
  shapes.forEach((s,index)=>{
    const code=centers[index].code;
    if(!s || !codes.has(code))return;
    const step=Math.min(.25,Math.max(.035,Math.min(s.maxX-s.minX,s.maxZ-s.minZ)/4));
    let id=0;
    for(let x=s.minX+step/2;x<=s.maxX;x+=step)
      for(let z=s.minZ+step/2;z<=s.maxZ;z+=step)
        if(id<MAX_SITE_ID && insideShape(s,x,z))addSiteAt(code,x,z,id++);
  });
  // Interior samples also give small urban districts a place on the map.
  for(let i=0;i<coast.indices.length;i+=3){
    const [a,b,c]=coast.indices.slice(i,i+3).map(index=>coast.vertices[index]);
    addSite((a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3);
    addSite(a[0]*.8+b[0]*.1+c[0]*.1,a[1]*.8+b[1]*.1+c[1]*.1);
  }
  coast.vertices.forEach(([x,z])=>addSite(x,z));
  let homeFootprint:ReturnType<typeof footprint>|null=null;
  if(tree){
    tree.scale.setScalar(1.4);
    homeFootprint=footprint(new T.Box3().setFromObject(tree));
    tree.scale.setScalar(1);
  }
  function placeLandmarks(placements:Record<string,LandmarkPlacement>,previewKind:number|null,growth:number,dropPoint:{x:number;z:number}|null){
    targetScale=1+.1*growth;
    if(tree && previousTime===null)tree.scale.setScalar(targetScale);
    for(const mesh of scenery.children){
      if(mesh instanceof T.Mesh){mesh.geometry.dispose();mesh.material.dispose();}
    }
    scenery.clear();
    const decorated=new Set(Object.values(placements).map(p=>p.code));
    for(const marker of groupedLetters){
      const code=marker.userData.region;
      const center=anchors.get(code)!;
      const at=decorated.has(code)?offsetAnchors.get(code)!:{x:center.x+(code===ownerCode ? .43 : 0),z:center.z};
      letterAnchors.set(code,at);
      marker.position.set(at.x,relief(at.x,at.z).y+.06,at.z);
      localBounds.delete(marker);
    }
    if(selectedCode)select(selectedCode);
    const occupied=letterFootprints();
    if(homeFootprint)occupied.push(homeFootprint);
    let target:T.Vector3|null=null, selectedSite:number|null=null;
    let spots:{id:number;position:T.Vector3;replaces:number|null}[]=[];
    const placedFootprints:{kind:number;fp:ReturnType<typeof footprint>}[]=[];
    const entries=Object.entries(placements).sort(([a],[b])=>Number(Number(a)===previewKind)-Number(Number(b)===previewKind));
    for(const [kind,{code,site,turn}] of entries){
      const anchor=point(code);
      if(!codes.has(code) || !anchor)continue;
      const landmark=christmasLandmark(Number(kind));
      landmark.rotation.y=.24+turn*Math.PI/2;
      landmark.scale.setScalar(.65);
      const bounds=new T.Box3().setFromObject(landmark);
      const isPreview=Number(kind)===previewKind;
      const preferred=isPreview && dropPoint ? dropPoint : anchor;
      // 편지·트리와 겹치면 빈자리가 아니다. 다른 랜드마크 하나와만 겹치면 "교체" 자리다(겹치는 게 둘 이상이면 제외).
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
      // 작은 구는 편지 · 트리가 자리를 다 차지해 후보가 없을 수 있다. 이미 저장된 배치가 사라지지 않게, 작게 줄여 지역 중심에 둔다.
      const squeezed=!chosen && !isPreview ? {id:site??0,position:new T.Vector3(anchor.x,relief(anchor.x,anchor.z).y,anchor.z),replaces:null} : null;
      if(squeezed)landmark.scale.setScalar(.4); // 줄인 크기로 다시 잰 풋프린트를 아래에서 쓴다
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
  const groupedLetters=group.children.filter(o=>o.userData.region);
  const expanded=new T.Group();
  group.add(expanded);
  let selectedCode:string|null=null;
  function select(code:string|null){
    selectedCode=code;
    // 받은 지역은 선택해도 풀밭 색을 유지하고 편지 오브젝트만 펼친다.
    selected.value=code && !codes.has(code) ? centers.findIndex(d=>d.code===code) : -1;
    for(const marker of group.children){
      if(marker.userData.region)marker.visible=marker.userData.region!==code;
    }
    expanded.traverse(o=>{
      if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}
    });
    expanded.clear();
    const anchor=code?point(code):null;
    if(!anchor)return null;
    let order=0;
    pins.forEach((pin,index)=>{
      if(isInTransit(pin) || pin.departureSigunguCode!==code)return;
      if(order>=MAX_EXPANDED)return; // 한 지역에 편지가 아주 많아도 펼치는 오브제는 상한까지만(나머지는 모아 둔 표시에 포함)
      const at=spread(pin.departureSigunguCode,order++)!;
      const kind=pin.envelopeDesign==="TREE"?"tree":pin.envelopeDesign==="GIFT"?"gift":"mail";
      const object=model(kind);
      if(glowUnopened && isUnopened(pin))glow(object);
      object.scale.setScalar(.55);
      object.position.copy(at);
      object.traverse(part=>{part.userData.pinIndex=index;});
      expanded.add(object);
    });
    return new T.Vector3(anchor.x,relief(anchor.x,anchor.z).y,anchor.z);
  }
  // Keep letter art legible when a user rotates a landmark into the sightline.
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
    const letters=[...groupedLetters.filter(o=>o.visible),...expanded.children].map(o=>cameraBounds(o,camera));
    for(const mesh of scenery.children){
      if(!(mesh instanceof T.Mesh) || !mesh.userData.landmark)continue;
      const box=cameraBounds(mesh,camera);
      const obscures=letters.some(b=>box.max.z>b.min.z &&
        box.min.x<b.max.x && box.max.x>b.min.x && box.min.y<b.max.y && box.max.y>b.min.y);
      mesh.material.transparent=obscures || !!mesh.userData.preview;
      mesh.material.opacity=obscures ? .24 : mesh.userData.preview ? .66 : 1;
      mesh.material.depthWrite=!obscures;
    }
  }
  // 이동 중(출발했고 아직 도착 전)인 편지마다 객차 한 칸
  const inTransit=pins.filter(isInTransit).length;
  // 기찻길은 편지가 출발한 지역 + 내 지역을 지나가요. 제주 · 울릉은 육지와 떨어져 있어 레일이 바다 위로 가므로 뺀다
  const stops=[...anchors].filter(([code,at])=>at && !isRemoteIsland(code)).map(([,at])=>at!);
  const railway=postRailway((x,z)=>relief(x,z).y,inTransit,autoRail(stops));
  group.add(railway.group);
  function animate(seconds:number){
    railway.animate(seconds);
    if(tree){
      const dt=previousTime===null?0:Math.max(0,seconds-previousTime);
      tree.scale.setScalar(T.MathUtils.damp(tree.scale.x,targetScale,5,dt));
    }
    previousTime=seconds;
  }
  /** 해안선(섬 · 제주 · 울릉 각각). 지도 위 꼬마전구 줄을 두르는 자리예요 */
  const coastlines=coast.coasts.map(boundary=>boundary.map(index=>{
    const [x,z]=coast.vertices[index] as [number,number];
    return new T.Vector3(x,relief(x,z).y,z);
  }));
  return {group,animate,select,selectionOutline,placeLandmarks,updateSightlines,coastlines,
    districtCodeAt:(x:number,z:number)=>centers[districtAt(x,z)].code};
}
