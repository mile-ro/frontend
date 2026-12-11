import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { postRailway } from "./post-train";
import { christmasLandmark } from "./landmark";
import districts from "@/entities/sigungu/sigungu.json";

// Natural Earth 1:10m Admin 0 (public domain), clipped and triangulated offline.
import coast from "./korea-coast.json";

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
      part(new T.ConeGeometry(.34-i*.071,.42,16),[0x377858,0x499778,0x73ad8e][i],0,.43+i*.21);
      for(let j=0;j<5;j++){
        const a=j*1.257+i;
        part(ball(.032),j%2?0xffdb80:0xcd6651,Math.cos(a)*(.24-i*.055),.32+i*.21,Math.sin(a)*(.24-i*.055));
      }
    }
    part(new T.OctahedronGeometry(.085),0xffce65,0,1.1);
  }else if(kind==="gift"){
    part(box(.46,.38,.41),0xe2a149,0,.22);
    part(box(.49,.10,.44),0xf5bb65,0,.42);
    part(box(.077,.45,.45),0xffe8b0,0,.25);
    part(box(.49,.45,.065),0xffe8b0,0,.25);
    for(const sign of [-1,1]){
      const loop=part(new T.TorusGeometry(.082,.022,8,20),0xffdd93,sign*.073,.52);
      loop.scale.y=.65; loop.rotation.z=sign*.45;
    }
  }else{
    part(box(.57,.40,.17),0xc63844,0,.26);
    const flap=new T.CatmullRomCurve3([new T.Vector3(-.245,.41,.096),new T.Vector3(0,.24,.11),new T.Vector3(.245,.41,.096)]);
    part(new T.TubeGeometry(flap,24,.019,8,false),0xffe9ce);
    part(ball(.046),0xe6ae4d,0,.235,.118);
  }
  return group;
}

export function createIsland(ownerCode:string, pins:{departureSigunguCode:string;envelopeDesign?:string|null}[]) {
  const group=new T.Group();
  const owner=point(ownerCode);
  const codes=new Set(pins.map(p=>p.departureSigunguCode));
  const clearings=[...new Set([ownerCode,...codes])].map(point).filter(p=>p!==undefined);
  const centers=districts.map(d=>({
    code:d.code,x:d.name==="울릉군"?2.73:(d.longitude-127.65)*1.48,
    z:d.name==="울릉군"?-2.45:(36-d.latitude)*1.84
  }));
  function relief(x:number,z:number){
    const distance=clearings.reduce((min,p)=>Math.min(min,Math.hypot(x-p.x,z-p.z)),Infinity);
    const mask=T.MathUtils.smoothstep(distance,.42,.88);
    const ridge=Math.exp(-((x-.65+.55*z+.38*Math.sin(1.6*z))**2)/.26);
    const back=Math.exp(-((x-1.4)**2/.95+(z+1.42)**2/.55));
    const peak=.36*(ridge*(.83+.22*Math.cos(z*2.7))+back*1.2)*mask;
    const drifts = .5 + .5*Math.sin(2.8*x-z + Math.sin(3*z));
    const nearest=centers.reduce((best,c)=>{
      const squared=(c.x-x)**2+(c.z-z)**2;
      return squared<best.squared?{code:c.code,squared}:best;
    },{code:"",squared:Infinity});
    const clearing= codes.has(nearest.code) || nearest.code===ownerCode;
    const snow = clearing ? 0 : (.84+.16*drifts)*T.MathUtils.smoothstep(distance,.23,.43);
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
    const {y,snow}=relief(x,z);
    const mottling=1+.08*Math.sin(7*x+3*z)*Math.cos(9*z-x);
    vertex(x,y,z,meadow.clone().lerp(shadedGrass,.5+.5*Math.sin(x*1.8+z)).lerp(frost,snow).multiplyScalar(mottling));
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
  land.userData.terrain=true;land.receiveShadow=true;group.add(land);
  if(owner){const tree=model("tree");tree.userData.home=ownerCode;tree.position.set(owner.x,relief(owner.x,owner.z).y,owner.z);group.add(tree);}
  for(const code of codes){
    const p=point(code);if(!p)continue;
    const gift=pins.some(pin=>pin.departureSigunguCode===code && /gift|present/i.test(pin.envelopeDesign??""));
    const marker=model(gift?"gift":"mail");
    const x=p.x+(code === ownerCode ? .43 : 0);
    marker.position.set(x,relief(x,p.z).y+.06,p.z);
    marker.traverse(part=>{part.userData.region=code;});marker.rotation.y=-.22;group.add(marker);
  }
  // Reserve the letter and home footprints before placing any scenery.
  const occupied=group.children.filter(o=>o.userData.region || o.userData.home).map(o=>o.position);
  for(const code of [...codes].sort()){
    const anchor=point(code);
    if(!anchor)continue;
    const nearby=coast.vertices.filter(([x,z])=>Math.hypot(x-anchor.x,z-anchor.z)<.88);
    let bestScore=-Infinity;
    let position=anchor;
    for(const [x,z] of nearby){
      const room=Math.min(.64,...occupied.map(p=>Math.hypot(x-p.x,z-p.z)));
      const score=room-.35*Math.hypot(x-anchor.x,z-anchor.z);
      if(score>bestScore){bestScore=score;position={x,z};}
    }
    const landmark=christmasLandmark(code);
    landmark.position.set(position.x,relief(position.x,position.z).y,position.z);
    landmark.rotation.y=.24;
    group.add(landmark);
    occupied.push(landmark.position);
  }
  const railway=postRailway((x,z)=>relief(x,z).y);
  group.add(railway.group);
  return {group,animate:railway.animate};
}
