import * as T from "three";

// Axes of the initial map camera; orthographic zoom preserves these clearances.
const view = new T.Vector3(.15,8,7).normalize();
const right = new T.Vector3().crossVectors(new T.Vector3(0,1,0),view).normalize();
const up = new T.Vector3().crossVectors(view,right).normalize();

function extent(size:T.Vector3,axis:T.Vector3){
  return (Math.abs(axis.x)*size.x+Math.abs(axis.y)*size.y+Math.abs(axis.z)*size.z)/2;
}

export function footprint(box:T.Box3){
  const center=box.getCenter(new T.Vector3()), size=box.getSize(new T.Vector3());
  return {center,size,u:center.dot(right),v:center.dot(up),halfU:extent(size,right),halfV:extent(size,up)};
}

export function clearance(a:ReturnType<typeof footprint>,b:ReturnType<typeof footprint>){
  const groundGap=Math.max(Math.abs(a.center.x-b.center.x)-(a.size.x+b.size.x)/2,
    Math.abs(a.center.z-b.center.z)-(a.size.z+b.size.z)/2);
  const screenGap=Math.max(Math.abs(a.u-b.u)-a.halfU-b.halfU,Math.abs(a.v-b.v)-a.halfV-b.halfV);
  return Math.min(groundGap,screenGap);
}
