import { clearance, footprint } from "./landmark-spacing";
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

export function createIsland(ownerCode:string, pins:{departureSigunguCode:string;envelopeDesign?:string|null}[]) {
  const group=new T.Group();
  const owner=point(ownerCode);
  const codes=new Set(pins.map(p=>p.departureSigunguCode));
  const clearings=[...new Set([ownerCode,...codes])].map(point).filter(p=>p!==undefined);
  const centers=districts.map(d=>({
    code:d.code,x:d.name==="울릉군"?2.73:(d.longitude-127.65)*1.48,
    z:d.name==="울릉군"?-2.45:(36-d.latitude)*1.84
  }));
  function districtAt(x:number,z:number){
    let best=0, distance=Infinity;
    centers.forEach((c,i)=>{
      const d=(c.x-x)**2+(c.z-z)**2;
      if(d<distance){distance=d;best=i;}
    });
    return best;
  }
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
  const width=256,height=384, maskBytes=new Uint8Array(width*height*4);
  for(let row=0;row<height;row++)for(let col=0;col<width;col++){
    const index=districtAt(-4+(col+.5)*8/width,-6+(row+.5)*12/height);
    const offset=(row*width+col)*4;
    maskBytes[offset]=index%256;maskBytes[offset+1]=Math.floor(index/256);
    maskBytes[offset+2]=codes.has(centers[index].code)||centers[index].code===ownerCode?0:255;
    maskBytes[offset+3]=255;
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
    shader.fragmentShader="uniform sampler2D regionMask;uniform float selectedRegion;uniform vec3 snowTint;varying float vTop;varying vec2 vGround;\n"+shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      if(vTop>.99){
        vec4 district=texture2D(regionMask,(vGround+vec2(4.,6.))/vec2(8.,12.));
        float id=floor(district.r*255.+.5)+256.*floor(district.g*255.+.5);
        diffuseColor.rgb=mix(diffuseColor.rgb,snowTint,district.b*(.84+.06*sin(4.*vGround.x-vGround.y)));
        if(abs(id-selectedRegion)<.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.68,.065),.76);
      }`);
  };
  land.material.addEventListener("dispose",()=>maskTexture.dispose());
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
  // Reserve both the grouped marker and every position it can expand into.
  function spread(code:string,order:number){
    const anchor=point(code);
    if(!anchor)return null;
    const radius=.39*Math.sqrt(order),angle=order*Math.PI*(3-Math.sqrt(5));
    const x=anchor.x+radius*Math.cos(angle),z=anchor.z+radius*Math.sin(angle);
    return new T.Vector3(x,relief(x,z).y+.16,z);
  }
  const reserved=group.children.filter(o=>o.userData.region || o.userData.home)
    .map(o=>footprint(new T.Box3().setFromObject(o)));
  const orders=new Map<string,number>();
  for(const pin of pins){
    const code=pin.departureSigunguCode,order=orders.get(code)??0;
    orders.set(code,order+1);
    const at=spread(code,order);
    if(at){
      const height=pin.envelopeDesign==="TREE"?.67:.34;
      reserved.push(footprint(new T.Box3(
        at.clone().add(new T.Vector3(-.20,0,-.20)),at.clone().add(new T.Vector3(.20,height,.20)))));
    }
  }
  // Reserve the letter and home footprints before placing any scenery.
  const scenery=new T.Group();
  group.add(scenery);
  function placeLandmarks(placements:Record<string,string>,previewKind:number|null=null){
    let previewPosition:T.Vector3|null=null;
    let fits=true;
    for(const mesh of scenery.children){
      if(mesh instanceof T.Mesh){mesh.geometry.dispose();mesh.material.dispose();}
    }
    scenery.clear();
    const occupied=[...reserved];
    for(const [kind,code] of Object.entries(placements)){
      if(!codes.has(code) && code!==ownerCode)continue;
      const anchor=point(code);
      if(!anchor)continue;
      const landmark=christmasLandmark(Number(kind));
      landmark.rotation.y=.24;
      const bounds=new T.Box3().setFromObject(landmark);
      let bestScore=-Infinity;
      let position:T.Vector3|null=null;
      for(const [x,z] of coast.vertices){
        const distance=Math.hypot(x-anchor.x,z-anchor.z);
        if(distance>1.45)continue;
        const at=new T.Vector3(x,relief(x,z).y,z);
        const candidate=footprint(bounds.clone().translate(at));
        let gap=Infinity;
        for(const obstacle of occupied){
          gap=Math.min(gap,clearance(candidate,obstacle));
          if(gap<.07)break;
        }
        if(gap<.07)continue;
        const score=Math.min(.32,gap)-distance*.62;
        if(score>bestScore){bestScore=score;position=at;}
      }
      if(!position){fits=false;landmark.geometry.dispose();landmark.material.dispose();continue;}
      landmark.position.copy(position);
      landmark.userData.landmark=code;
      if(Number(kind)===previewKind){
        previewPosition=landmark.position.clone();
        const ring=new T.Mesh(new T.RingGeometry(.37,.415,48),
          new T.MeshBasicMaterial({color:0xffda72,side:T.DoubleSide,depthTest:false}));
        ring.rotation.x=-Math.PI/2;
        ring.position.copy(landmark.position);ring.position.y+=.012;
        scenery.add(ring);
      }
      scenery.add(landmark);
      occupied.push(footprint(bounds.clone().translate(position)));
    }
    return fits?previewPosition:null;
  }
  const groupedLetters=group.children.filter(o=>o.userData.region);
  const expanded=new T.Group();
  group.add(expanded);
  function select(code:string|null){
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
      if(pin.departureSigunguCode!==code)return;
      const at=spread(pin.departureSigunguCode,order++)!;
      const kind=pin.envelopeDesign==="TREE"?"tree":pin.envelopeDesign==="GIFT"?"gift":"mail";
      const object=model(kind);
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
      mesh.material.transparent=obscures;
      mesh.material.opacity=obscures?.24:1;
      mesh.material.depthWrite=!obscures;
    }
  }
  const railway=postRailway((x,z)=>relief(x,z).y);
  group.add(railway.group);
  return {group,animate:railway.animate,select,placeLandmarks,updateSightlines};
}
