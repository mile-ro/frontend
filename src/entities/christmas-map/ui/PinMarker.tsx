import type { CSSProperties } from "react";
import { DEFAULT_ART, envelopeArt } from "@/seasons/christmas/objects";
import { RemoteImage } from "@/shared/ui";
import { useRefreshMileMaps } from "../api";
import type { MapPin } from "../model";
import styles from "./MapCanvas.module.css";

/**
 * 지도 마커 (DESIGN_SYSTEM §6): 흰 테두리 스티커 72 + 뒤에 --lamp 빛 + Night Glass 이름표.
 * more > 0 이면 묶음: 스티커 세 장 겹침 + +N 배지(100 이상 99+). 누르면 확대
 * 오픈 전이라 편지 내용은 없고 오브제 그림만 보여요(사진 스티커를 고른 편지는 스티커). 개봉 뒤 주인 지도에서는 낱개 핀도 눌러 편지를 봐요
 */
export function PinMarker({ pin, more, mine, style, onClick }: { pin: MapPin; more: number; mine?: boolean; style: CSSProperties; onClick?: () => void }) {
  const refresh = useRefreshMileMaps();
  const name = (more > 0 ? `${pin.senderNickname} 외` : pin.senderNickname) + (mine ? " · 나" : "");
  const sticker = (
    <span className={styles.sticker}>
      {/* 사진 스티커는 5분 유효한 S3 주소라, 깨지면 마일섬을 다시 받아요 */}
      <RemoteImage src={envelopeArt(pin.envelopeDesign, pin.envelopeImageUrl)} fallback={DEFAULT_ART} alt="" draggable={false} onExpired={refresh} />
    </span>
  );
  const body = (
    <>
      <span className={styles.stack} data-cluster={more > 0 || undefined}>
        {more > 0 && <><span className={styles.sticker} /><span className={styles.sticker} /></>}
        {sticker}
        {more > 0 && <span className={styles.badge}>+{more >= 100 ? "99+" : more}</span>}
      </span>
      <span className={styles.tag} data-mine={mine || undefined}>{name}</span>
    </>
  );
  return onClick ? (
    <button type="button" className={styles.marker} style={style} onClick={onClick} aria-label={more > 0 ? `${name} ${more + 1}통, 눌러서 확대` : `${name} 편지 보기`}>
      {body}
    </button>
  ) : (
    <div className={styles.marker} style={style}>{body}</div>
  );
}
