# share-link · 공유 링크 (친구용 `/c/[mapId]`)

- **화면**: C03-s 친구들에게 편지 받기 (`/map`의 「편지 받기」). 지도 위에 화면 가득 떠요(#128)
- **하는 일**: 스토리 카드 이미지(1080×1920)와 공유 링크를 인스타 스토리 · 카톡 채팅방에 보내요. 공유 링크는 언제든 다시 복사할 수 있어요(관리 링크와 다름).
- **인스타 스토리**: 웹에서는 스토리에 바로 올리거나 링크 스티커를 미리 채울 수 없어서 단계로 나눠 보여 줘요.
  ① 링크 복사 → ② 카드 저장(공유창) · 공유가 막힌 브라우저(안드로이드 인스타 인앱, 12/7 확인)는 「크게 보기」로 캡처 → ③ 스토리에서 카드를 고르고 스티커 → 링크 → 붙여넣기.
  복사와 공유창을 다른 버튼으로 나눠서 iOS 에서 공유창이 막히지 않아요(#87). 카드 맨 아래 점선 「링크 스티커 자리」가 스토리 편집 화면에서 ③을 다시 알려 줘요.
- **링크 미리보기**: 카톡 · DM 에 링크를 붙이면 뜨는 글자와 그림은 `shared/config/link-preview`. 그림(`public/seasons/christmas/link-preview.png`, 1200×630)을 바꿀 때는 파일 이름도 바꿔요(카톡이 옛 그림을 한동안 기억해요)
- **카톡 채팅방**: 카카오 공유(`shared/lib/kakao` `sendCardToKakao`, 미리보기와 같은 그림 카드) → 키가 없거나 막히면 기기 공유창 → 그것도 안 되면 링크 복사.
- **규칙**: 복사가 막히면 `shared/ui/LinkBox`(share)를 보여 길게 눌러 복사하게 해요.
- **유입 구분**: 나가는 링크에 누른 버튼마다 `utm_source`(`instagram` · `kakao` · `copy` · `share_sheet`)를 붙여요(`lib/with-source`). 관리 링크에는 붙이지 않아요.
- **스토리 영상(#195)**: 편지 받기 카드는 픽셀 글씨 「Merry Christmas!」 · 「요정 N명이 함께하는 중」(편지를 봉인한 사람 수 `entities/stats`, `GET /api/stats/writers`, backend#96) · 「링크」 자리 · 동그란 눈섬(C05 와 같은 3D, `seasons/christmas/arrival-island` `createStoryIsland`)이에요.
  같은 카드를 8초 MP4(1080×1920, H.264)로 브라우저에서 만들어요(`lib/story-video`, mediabunny · WebCodecs): 요정이 콩콩 뛰고 트리 불빛이 반짝이고, 앞 요정 둘이 차례로 말풍선을 띄워요.
  영상 파일을 공유창으로 넘길 수 없거나 H.264 로 만들 수 없거나 WebGL 이 없으면 만들지 않고 그림 카드(PNG) 그대로예요. 사용자 수를 못 받으면 그 줄만 빼요
- **폴더**: `ui/ShareScreen`. 카드 그리기(canvas)는 C06-s 카드와 같이 쓰므로 `shared/lib/story-card`. 누구에게나 같은 부분은 바탕 그림 한 장(`public/seasons/christmas/story-base.webp`, 1080×1920)이고 이름 줄만 그 위에 그려요
