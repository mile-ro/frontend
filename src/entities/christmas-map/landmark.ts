import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const names = ["산타의 통나무집", "목도리 눈사람", "성탄 종탑", "별빛 가로등"];

export const landmarkName=(code:string)=>names[(Number(code) ^ (Number(code) >>> 4)) % names.length];

// Bake the colored pieces into one mesh so each district adds one draw call.
export function christmasLandmark(code: string) {
  const parts: T.BufferGeometry[] = [];
  function piece(shape:T.BufferGeometry, hex:number, x:number, y:number, z:number, tilt=0) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (geometry !== shape) shape.dispose();
    geometry.rotateZ(tilt).translate(x,y,z);
    const color = new T.Color(hex);
    const colors = new Float32Array(geometry.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3) color.toArray(colors,i);
    geometry.setAttribute("color",new T.BufferAttribute(colors,3));
    parts.push(geometry);
  }
  const box=(w:number,h:number,d:number)=>new T.BoxGeometry(w,h,d);
  const sphere=(r:number)=>new T.SphereGeometry(r,12,10);
  const cylinder=(a:number,b:number,h:number)=>new T.CylinderGeometry(a,b,h,12);
  const kind = (Number(code) ^ (Number(code) >>> 4)) % names.length;
  const snow=0xfff4de, red=0xb23541, wood=0x754732, gold=0xffce68, pine=0x245842;
  if(kind===0){
    piece(box(.48,.36,.4),wood,0,.18,0);
    for(const sign of [-1,1]){
      piece(box(.36,.065,.51),red,sign*.15,.44,0,-sign*.49);
      piece(box(.36,.04,.52),snow,sign*.15,.48,0,-sign*.49);
      piece(box(.085,.10,.015),gold,sign*.16,.21,.206);
    }
    piece(box(.105,.23,.018),pine,0,.115,.207);
    piece(box(.085,.21,.085),wood,.16,.49,-.1);
  }else if(kind===1){
    piece(sphere(.22),snow,0,.21,0);
    piece(sphere(.15),snow,0,.52,0);
    piece(cylinder(.142,.15,.065),red,0,.39,0);
    piece(box(.057,.16,.05),red,.07,.32,.138,-.15);
    piece(cylinder(.175,.175,.035),pine,0,.64,0);
    piece(cylinder(.105,.12,.145),pine,0,.72,0);
    for(const x of [-.05,.05])piece(sphere(.018),0x392e26,x,.55,.132);
    piece(new T.ConeGeometry(.033,.115,8).rotateX(Math.PI/2),0xef9046,0,.50,.17);
  }else if(kind===2){
    piece(box(.43,.08,.35),snow,0,.04,0);
    for(const x of [-.16,.16])piece(box(.055,.48,.09),wood,x,.31,0);
    piece(box(.41,.07,.15),wood,0,.54,0);
    piece(cylinder(.065,.14,.18),gold,0,.39,0);
    piece(sphere(.04),0xbc823e,0,.28,0);
    piece(new T.ConeGeometry(.31,.25,4).rotateY(Math.PI/4),red,0,.69,0);
    piece(sphere(.043),gold,0,.84,0);
  }else{
    piece(cylinder(.14,.18,.07),snow,0,.035,0);
    piece(cylinder(.035,.052,.48),pine,0,.30,0);
    piece(box(.22,.23,.20),gold,0,.61,0);
    for(const x of [-.10,.10])for(const z of [-.09,.09])piece(box(.023,.24,.023),pine,x,.61,z);
    piece(new T.ConeGeometry(.21,.18,4).rotateY(Math.PI/4),pine,0,.81,0);
    piece(new T.OctahedronGeometry(.068),gold,0,.94,0);
  }
  const geometry=mergeGeometries(parts)!;
  parts.forEach(part=>part.dispose());
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.78}));
  mesh.userData.landmark=code;
  mesh.name=names[kind];
  mesh.castShadow=true;
  return mesh;
}
