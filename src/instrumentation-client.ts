import { maskPath } from "@/analytics/mask-path";
import { publicEnv } from "@/shared/config/public-env";

// 하이드레이션 전에 gtag.js를 불러와요. GA_ID가 비면 아무것도 하지 않아요(스크립트·이벤트 모두 꺼짐).
// page_view는 PageViewTracker가 토큰을 가려서 보내서, 자동 page_view는 꺼요.
// 자동 page_view 끄기와 가린 주소는 config 인자가 아니라 "js" 앞의 set 으로 넣어요.
// config 인자로만 넣으면 gtag.js가 첫 로드 때 page_view를 따로 보내고, 그 주소에 /m/<토큰>이 그대로 실려요.
// GA 관리 화면의 향상된 측정 > 「브라우저 방문 기록 이벤트를 토대로 한 페이지 변경사항」도 꺼 둬요.
const id = publicEnv.gaId;
if (id) {
  try {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      // gtag.js는 Arguments 객체만 읽어요 (배열로 넣으면 안 먹어요)
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    // 첫 hit 부터 토큰을 가린 주소로, 유입 쿼리(from · utm)는 남겨요 (이후 라우트 변경은 PageViewTracker 가 set 으로 바꿔요). 반드시 "js" 보다 먼저
    window.gtag("set", { send_page_view: false, page_location: location.origin + maskPath(location.pathname + location.search) });
    window.gtag("js", new Date());
    window.gtag("config", id, { send_page_view: false });
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    document.head.appendChild(s);
  } catch {
    // 막혀도 서비스는 그대로
  }
}
