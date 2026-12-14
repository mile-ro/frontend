"use client";

import { BottomSheet, List, ListRow, SheetHead } from "@/shared/ui";
import styles from "./MyMenuSheet.module.css";

/**
 * A6-m 내 마일섬 메뉴 (유저 아이콘 버튼). 지도 위에서도 라이트 유리 시트로 떠요.
 * 하는 일은 호출한 쪽(app/map)이 정해요: 공유 링크 복사 · 관리 링크 새로 받기(→ A7)
 * 맨 아래에 3D 지도 경계의 출처를 적어요(SGIS 공공누리 제1유형은 출처표시 필수, src/entities/sigungu/README.md)
 */
export function MyMenuSheet({ open, onCopyShare, onRenew, onClose }: {
  open: boolean;
  onCopyShare: () => void;
  onRenew: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={open} label="내 마일섬 메뉴" onClose={onClose}>
      <SheetHead title="내 마일섬" center={false} />
      <List plain>
        <ListRow nav title="공유 링크 복사" sub="친구가 편지를 남기는 링크" onClick={onCopyShare} />
        <ListRow nav title="관리 링크 새로 받기" sub="예전 링크는 바로 막혀요" onClick={onRenew} />
      </List>
      <p className={styles.credit}>지도 경계: 국가데이터처 통계지리정보서비스(SGIS), 센서스용 행정구역경계(2025.6.30. 기준), 공공누리 제1유형</p>
    </BottomSheet>
  );
}
