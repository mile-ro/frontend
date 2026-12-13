import { createServer } from "node:http";

const id = "cdd63c76-8073-4a31-b2bc-ac2378feae72";
const letters = [
  ["11110", "루돌프", "올겨울 첫눈을 보자마자 네 생각이 났어. 메리 크리스마스!"],
  ["11110", "별이", "새해에도 종종 만나서 따뜻한 차 한잔하자."],
  ["52111", "토리", "전주에서 작은 겨울 선물을 보낼게!"],
  ["50110", "귤이", "제주 바람에 따뜻한 안부를 실어 보내."],
];
// 편지 상태 시드: 1 개봉 · 2·3 도착(미개봉) · 4 이동 중
const sent="2026-12-20T09:00:00+09:00", arrived="2026-12-21T10:00:00+09:00", opened="2026-12-25T00:10:00+09:00";
const states=[
  {departedAt:sent,arrivedAt:arrived,openedAt:opened},
  {departedAt:sent,arrivedAt:arrived,openedAt:null},
  {departedAt:sent,arrivedAt:arrived,openedAt:null},
  {departedAt:sent,arrivedAt:null,openedAt:null},
];
const pins = letters.map(([departureSigunguCode, senderNickname], i) => ({
  letterId:i+1, departureSigunguCode, senderNickname, envelopeDesign:i===2?"GIFT":"MAIL", ...states[i],
}));
// 장식 배치는 메모리에만 둔다(서버 재시작 시 빈 배치로 돌아감)
let layout={placements:{},grown:[]};
const landmarksPath="/api/milemaps/"+id+"/landmarks";
// 기찻길도 메모리에만 둔다. 빈 값({points:[]})이면 프론트가 기본 경로를 쓴다.
let railway={points:[]};
const railwayPath="/api/milemaps/"+id+"/railway";
createServer((req,res)=>{
  let raw="";
  req.on("data",chunk=>{raw+=chunk;});
  req.on("end",()=>{
    let status=200, body;
    const open=req.url?.match(/^\/api\/letters\/(\d+)\/open$/);
    if(req.method==="GET" && req.url==="/api/me") body={milemapId:id};
    else if(req.method==="GET" && req.url==="/api/milemaps/"+id) body={name:"겨울 우체국",ownerSigunguCode:"26350",letterCount:pins.length,status:"OPENED",isOwner:true,pins,serverNow:opened};
    else if(req.method==="GET" && req.url===landmarksPath) body=layout;
    else if(req.method==="GET" && req.url===railwayPath) body=railway;
    else if(req.method==="PUT" && req.url===railwayPath){
      try{ railway=JSON.parse(raw); body=railway; }
      catch{ status=400; body={code:"RAILWAY_INVALID",message:"기찻길 값이 올바르지 않습니다."}; }
    }
    else if(req.method==="PUT" && req.url===landmarksPath){
      try{ layout=JSON.parse(raw); body=layout; }
      catch{ status=400; body={code:"LANDMARK_LAYOUT_INVALID",message:"장식 배치 값이 올바르지 않습니다."}; }
    }
    else if(req.method==="POST" && open && letters[Number(open[1])-1]){
      const [,senderNickname,content]=letters[Number(open[1])-1];
      body={senderNickname,recipientName:"겨울 우체국",content,photo:null,...pins[Number(open[1])-1],envelopeImageUrl:null,arrivalSigunguCode:"26350"};
    }else {status=404;body={message:"찾을 수 없어요."};}
    res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
    res.end(JSON.stringify(body));
  });
}).listen(8080,"127.0.0.1",()=>console.log("Local map mock ready on 127.0.0.1:8080"));
