import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type Height = (x:number,z:number)=>number;

function carriage(engine:boolean){
  const pieces:T.BufferGeometry[]=[];
  function add(g:T.BufferGeometry,color:number,x:number,y:number,z:number){
    const shape=g.index?g.toNonIndexed():g;
    if(shape!==g)g.dispose();
    shape.translate(x,y,z);
    const tint=new T.Color(color);
    const colors=new Float32Array(shape.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)tint.toArray(colors,i);
    shape.setAttribute("color",new T.BufferAttribute(colors,3));pieces.push(shape);
  }
  const ball=(x:number,y:number,z:number)=>new T.SphereGeometry(1,16,12).scale(x,y,z);
  const red=0xbb3840, green=0x417c53, cream=0xffedd3, gold=0xe1ac58;
  add(new T.BoxGeometry(.27,.075,.45),green,0,.10,0);
  for(const x of [-.14,.14])for(const z of [-.135,.135])
    add(new T.CylinderGeometry(.069,.069,.035,14).rotateZ(Math.PI/2),0x493d32,x,.067,z);
  if(engine){
    add(new T.CylinderGeometry(.098,.098,.23,16).rotateX(Math.PI/2),red,0,.21,.105);
    add(new T.CylinderGeometry(.049,.034,.10,12),0x453e36,0,.34,.14);
    add(ball(.04,.04,.02),gold,0,.21,.226);
  }else{
    add(new T.BoxGeometry(.26,.12,.38),0xb5804e,0,.19,0);
    add(ball(.075,.085,.07),gold,.035,.28,.10);
  }
  const coat=engine?red:green, skin=0xefc8a7;
  add(ball(.104,.118,.087),coat,0,.29,-.085);
  add(ball(.119,.123,.102),skin,0,.457,-.08);
  for(const side of [-1,1]){
    add(ball(.04,.061,.027).rotateZ(-side*.53),skin,.107*side,.458,-.085);
    add(ball(.012,.014,.013),0x332c28,.047*side,.465,.012);
  }
  add(ball(.022,.018,.02),skin,0,.443,.025);
  if(engine)add(ball(.083,.045,.042),cream,0,.39,-.008);
  add(new T.ConeGeometry(.119,.16,20).rotateZ(-.24),coat,.016,.604,-.08);
  add(ball(.122,.031,.105),cream,0,.536,-.08);
  add(ball(.034,.034,.034),cream,.061,.674,-.08);
  const geometry=mergeGeometries(pieces)!;
  pieces.forEach(p=>p.dispose());
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.9}));
  mesh.castShadow=true;return mesh;
}

/** carCount: 이동 중인 편지 수만큼 객차를 붙여요. 기관차는 항상 1대 */
export function postRailway(height:Height, carCount:number){
  const group=new T.Group();
  const waypoints=[[128.35,38.03],[128.65,37.65],[128.91,37.05],[128.96,36.4],
    [128.8,35.86],[128.56,36.27],[128.53,36.91],[128.26,37.55]];
  const route=new T.CatmullRomCurve3(waypoints.map(([lon,lat])=>new T.Vector3((lon-127.65)*1.48,0,(36-lat)*1.84)),true);
  function pose(t:number){
    const position=route.getPointAt(t);
    position.y=height(position.x,position.z)+.045;
    const direction=route.getTangentAt(t);
    return {position,yaw:Math.atan2(direction.x,direction.z)};
  }
  const metal=new T.MeshStandardMaterial({color:0xa79371,metalness:.32,roughness:.65});
  for(const side of [-1,1]){
    const points=Array.from({length:160},(_,i)=>{
      const {position,yaw}=pose(i/160);
      position.x+=side*.081*Math.cos(yaw);position.z-=side*.081*Math.sin(yaw);
      position.y=height(position.x,position.z)+.045;
      return position;
    });
    group.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points,true),180,.013,6,true),metal));
  }
  const count=Math.ceil(route.getLength()/.13);
  const ties=new T.InstancedMesh(new T.BoxGeometry(.216,.033,.043),new T.MeshStandardMaterial({color:0x815940}),count);
  const tie=new T.Object3D();
  for(let i=0;i<count;i++){
    const {position,yaw}=pose(i/count);tie.position.copy(position);tie.position.y-=.022;
    tie.rotation.y=yaw;tie.updateMatrix();ties.setMatrixAt(i,tie.matrix);
  }
  group.add(ties);
  const cars=[carriage(true),...Array.from({length:carCount},()=>carriage(false))];group.add(...cars);
  const mail=new T.Group();
  mail.add(new T.Mesh(new T.BoxGeometry(.12,.084,.018),new T.MeshStandardMaterial({color:0xd34746})));
  const flap=new T.BufferGeometry().setFromPoints([new T.Vector3(-.052,.034,.012),new T.Vector3(0,-.007,.012),new T.Vector3(.052,.034,.012)]);
  mail.add(new T.Line(flap,new T.LineBasicMaterial({color:0xffebbf})));
  group.add(mail);
  // Use a sampled elevation table in the animation loop.
  const track=new T.CatmullRomCurve3(Array.from({length:200},(_,i)=>pose(i/200).position),true);
  const length=track.getLength(), period=42;
  function animate(seconds:number){
    cars.forEach((car,i)=>{
      const t=T.MathUtils.euclideanModulo(seconds/period-i*.46/length,1);
      car.position.copy(track.getPointAt(t));
      const tangent=track.getTangentAt(t);car.rotation.y=Math.atan2(tangent.x,tangent.z);
    });
    const cycle=seconds%3,progress=Math.min(1,cycle/1.5);
    const launch=track.getPointAt(T.MathUtils.euclideanModulo((seconds-cycle)/period-.46/length,1));
    mail.visible=cycle<1.5;
    mail.position.copy(launch);mail.position.x+=progress*.38;
    mail.position.y+=.32*(1-progress)+.4*Math.sin(Math.PI*progress);
    mail.rotation.set(0,progress*2,.25*Math.sin(progress*5));
    mail.scale.setScalar(1-progress**4);
  }
  return {group,animate};
}
