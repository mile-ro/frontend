"use client";

import { BottomSheet, List, ListRow, SheetHead } from "@/shared/ui";

/**
 * A6-m 내 마일맵 메뉴 (유저 아이콘 버튼). 지도 위에서도 라이트 유리 시트로 떠요.
 * 하는 일은 호출한 쪽(app/map)이 정해요: 공유 링크 복사 · 관리 링크 새로 받기(→ A7)
 */
export function MyMenuSheet({ open, onCopyShare, onRenew, onClose }: {
  open: boolean;
  onCopyShare: () => void;
  onRenew: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={open} label="내 마일맵 메뉴" onClose={onClose}>
      <SheetHead title="내 마일맵" center={false} />
      <List plain>
        <ListRow nav title="공유 링크 복사" sub="친구가 편지를 남기는 링크" onClick={onCopyShare} />
        <ListRow nav title="관리 링크 새로 받기" sub="예전 링크는 바로 막혀요" onClick={onRenew} />
      </List>
    </BottomSheet>
  );
}
