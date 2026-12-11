import { createServer } from "node:http";

const id = "cdd63c76-8073-4a31-b2bc-ac2378feae72";
const letters = [
  ["11110", "루돌프", "올겨울 첫눈을 보자마자 네 생각이 났어. 메리 크리스마스!"],
  ["11110", "별이", "새해에도 종종 만나서 따뜻한 차 한잔하자."],
  ["52111", "토리", "전주에서 작은 겨울 선물을 보낼게!"],
  ["50110", "귤이", "제주 바람에 따뜻한 안부를 실어 보내."],
];
const pins = letters.map(([departureSigunguCode, senderNickname], i) => ({
  letterId:i+1, departureSigunguCode, senderNickname, envelopeDesign:i===2?"GIFT":"MAIL",
}));
createServer((req,res)=>{
  let status=200, body;
  const open=req.url?.match(/^\/api\/letters\/(\d+)\/open$/);
  if(req.method==="GET" && req.url==="/api/me") body={milemapId:id};
  else if(req.method==="GET" && req.url==="/api/milemaps/"+id) body={name:"겨울 우체국",ownerSigunguCode:"26350",letterCount:pins.length,status:"OPENED",isOwner:true,pins};
  else if(req.method==="POST" && open && letters[Number(open[1])-1]){
    const [,senderNickname,content]=letters[Number(open[1])-1];
    body={senderNickname,recipientName:"겨울 우체국",content,photo:null,...pins[Number(open[1])-1],envelopeImageUrl:null,arrivalSigunguCode:"26350",departedAt:null,arrivedAt:null};
  }else {status=404;body={message:"찾을 수 없어요."};}
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
  res.end(JSON.stringify(body));
}).listen(8080,"127.0.0.1",()=>console.log("Local map mock ready on 127.0.0.1:8080"));
