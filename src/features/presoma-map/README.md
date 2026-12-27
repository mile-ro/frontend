# presoma-map (#218 · #219)

프리소마 1기 성과공유회 행사장 3D 섬. `ui/PresomaScene` 이 카메라 · 이름표 · 캐릭터 표시만 맡고, 편지 상태와 열람 시각은 props 로만 받아요.

- 확인용 화면: `/presoma/preview` (예시 데이터, production 에서는 404)
- `lib/venue` 고정 배경 · `lib/camera` · `lib/labels` · `lib/cast` 캐릭터와 봉투(#219)
- 3D 를 못 그리면 `onFlatChange(true)`. 받는 사람 목록은 화면(`app`)이 보여 줘요
