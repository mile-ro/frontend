# presoma-letter (#221, 개발 서버 전용)

프리소마 행사 편지 쓰기. 조합은 `app/presoma/PresomaIsland.tsx`(3D 섬 · 봉투 · 읽기).

- 봉투를 누르면 `entities/presoma/letter.ts` 의 `envelopeAction` 으로 갈라요: 남의 봉투(열리기 전) = 쓰기, 내 봉투(열린 뒤) = 읽기, 나머지 = 안내 + 봉투 흔들기.
- 쓰기 전에 `POST /api/letters` 로 임시 편지를 받아요. `ALREADY_WROTE` 면 이미 보낸 사람이라 쓰기 창을 열지 않아요.
- 편지지 = 마일로 옷 5종(`envelopeDesign`). From = 내 캐릭터 이름(`senderNickname`). 출발 지역은 행사장(부산 금정구 26410) 고정.
- 글자 수: 연수생 1,000자, 멘토님 · 운영진 한 줄 60자(화면에서만 막아요).
- 쓰던 글 · 편지지는 화면 메모리에만 있어요. 닫았다 열면 남고, 새로고침하면 사라져요.
- 읽기: 내 봉투를 누르면 `ReceivedSheet`(몇 통 · 누가 보냈는지) → 한 사람을 누르면 크리스마스 `LetterPopup` 으로 그 편지부터 하나씩 읽어요. 위 줄에 「목록으로」 · 「2/3」, 편지지의 보낸 곳 도장은 빼요(`noRegion`). 열리는 시각은 `PRESOMA_OPENS_AT`(12/29 0시).
- 0시에 열리면 화면 전체에 불꽃이 터져요(열린 뒤 이 브라우저에서 처음 들어올 때도 한 번).
