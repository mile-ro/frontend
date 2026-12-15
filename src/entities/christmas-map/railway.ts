/** 기찻길 점. 섬 좌표 [x, z] */
export type RailPoints = [number, number][];

/** 기본 기찻길: 경도·위도 웨이포인트를 섬 좌표로 바꾼 값. 지나갈 지역이 3곳 미만일 때 쓴다. */
const WAYPOINTS: [number, number][] = [[128.35, 38.03], [128.65, 37.65], [128.91, 37.05], [128.96, 36.4],
  [128.8, 35.86], [128.56, 36.27], [128.53, 36.91], [128.26, 37.55]];

export const DEFAULT_RAIL: RailPoints = WAYPOINTS.map(([lon, lat]) => [
  Math.round((lon - 127.65) * 1.48 * 1000) / 1000,
  Math.round((36 - lat) * 1.84 * 1000) / 1000,
]);

const round=(v:number)=>Math.round(v*1000)/1000;

/** 레일이 편지 오브제에서 비켜 가는 거리(섬 좌표). 오브제를 뚫고 지나가는 것처럼 보이지 않게 중심 쪽으로 이만큼 당긴다 */
const BESIDE=.45;

/**
 * 편지가 온 지역(섬 좌표) 옆을 지나가는 기찻길. 중심 기준 각도 순으로 이으면 선이 꼬이지 않는 한 바퀴 고리가 된다.
 * 각 지역에서 중심 쪽으로 BESIDE 만큼 안쪽을 지나가서 오브제는 레일 바깥에 서 있고, 기차는 그 옆을 지난다.
 * (중심에 너무 가까운 지역은 거리의 40% 까지만 당겨 점이 한곳에 모이지 않게 한다)
 * 같은 자리는 한 번만 쓰고, 3곳 미만이면 기본 경로.
 */
export function autoRail(stops:{x:number;z:number}[]):RailPoints{
  const unique=[...new Map(stops.map(p=>[round(p.x)+","+round(p.z),p])).values()];
  if(unique.length<3)return DEFAULT_RAIL;
  const cx=unique.reduce((sum,p)=>sum+p.x,0)/unique.length,cz=unique.reduce((sum,p)=>sum+p.z,0)/unique.length;
  const beside=(p:{x:number;z:number}):[number,number]=>{
    const dx=cx-p.x,dz=cz-p.z,d=Math.hypot(dx,dz);
    const k=d<1e-6?0:Math.min(BESIDE,d*.4)/d;
    return [round(p.x+dx*k),round(p.z+dz*k)];
  };
  return unique.sort((a,b)=>Math.atan2(a.z-cz,a.x-cx)-Math.atan2(b.z-cz,b.x-cx)).map(beside);
}
