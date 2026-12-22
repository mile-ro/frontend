"use client";

import { BottomSheet, Icon, PixelIcon, SheetHead } from "@/shared/ui";
import styles from "./MyMenuSheet.module.css";

/**
 * A6-m 내 마일섬 메뉴 (유저 아이콘 버튼). 지도 위에서도 라이트 유리 시트로 떠요.
 * 하는 일은 호출한 쪽(app/map)이 정해요: 공유 링크 복사 · 관리 링크 새로 받기(→ A7)
 * 두 일은 왼쪽에 링크 · 열쇠 픽셀 아이콘이 있는 버튼 카드예요(#132)
 * 그 아래 「문의하기」는 마일로 인스타그램 DM 창을 열어요(ig.me/m/아이디: 폰에 인스타 앱이 있으면 앱의 DM 창, 없으면 인스타 웹)
 * 맨 아래에 3D 지도 경계의 출처를 적어요(SGIS 공공누리 제1유형은 출처표시 필수, src/entities/sigungu/README.md)
 */
/** 마일로 인스타그램 아이디(@ 빼고). 문의하기가 이 계정 DM 으로 가요 */
const MILO_INSTAGRAM = "milero.kr";
const CONTACT_URL = `https://ig.me/m/${MILO_INSTAGRAM}`;

export function MyMenuSheet({ open, onCopyShare, onRenew, onClose }: {
  open: boolean;
  onCopyShare: () => void;
  onRenew: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={open} label="내 마일섬 메뉴" onClose={onClose}>
      <SheetHead title="내 마일섬" center={false} />
      <div className={styles.actions}>
        <button type="button" className={styles.action} onClick={onCopyShare}>
          <span className={styles.icon} aria-hidden><PixelIcon name="link" size={26} /></span>
          <span className={styles.text}>
            <span className={styles.title}>공유 링크 복사</span>
            <span className={styles.sub}>친구가 편지를 남기는 링크</span>
          </span>
          <Icon name="copy" size={20} className={styles.end} />
        </button>
        <button type="button" className={styles.action} onClick={onRenew}>
          <span className={styles.icon} aria-hidden><PixelIcon name="key" size={26} /></span>
          <span className={styles.text}>
            <span className={styles.title}>관리 링크 새로 받기</span>
            <span className={styles.sub}>예전 링크는 바로 막혀요</span>
          </span>
          <Icon name="chevron" size={18} className={styles.end} />
        </button>
        <a className={styles.action} href={CONTACT_URL} target="_blank" rel="noopener noreferrer">
          <span className={styles.icon} aria-hidden><PixelIcon name="mail" size={26} /></span>
          <span className={styles.text}>
            <span className={styles.title}>문의하기</span>
            <span className={styles.sub}>인스타그램 DM으로 연결돼요</span>
          </span>
          <Icon name="chevron" size={18} className={styles.end} />
        </a>
      </div>
      <p className={styles.credit}>지도 경계: 국가데이터처 통계지리정보서비스(SGIS), 센서스용 행정구역경계(2025.6.30. 기준), 공공누리 제1유형</p>
    </BottomSheet>
  );
}
