import { PixelIcon } from "./PixelIcon";
import styles from "./SendToMeHowTo.module.css";

/**
 * 관리 링크를 카톡 「나와의 채팅」으로 보내는 법을 짧은 반복 동작으로 보여 줘요 (#178, 스토리 안내 StoryHowTo 와 같은 방식).
 * 공유창에서 손가락이 「나와의 채팅」을 고르고 → 「보내기」 → 내 채팅방에 열쇠 말풍선이 와요(6초 반복).
 * 카톡 화면을 그대로 옮기지 않고 단순한 도형으로만 그려요. 동작 줄이기면 멈춘 채 마지막 모습(채팅방의 열쇠)과 설명 한 줄을 보여 줘요.
 * 온보딩 열쇠 카드(MiloTour)와 새로 받은 관리 링크 카드(ManageLinkSheet)가 같이 써요
 */
export function SendToMeHowTo() {
  return (
    <div className={styles.wrap} aria-label="카톡 공유창에서 「나와의 채팅」을 골라 보내면, 내 채팅방에 열쇠가 보관돼요">
      <div className={styles.phone} aria-hidden>
        {/* 1. 공유창: 나와의 채팅 · 친구 둘 */}
        <div className={styles.picker}>
          <p className={styles.head}>보낼 곳</p>
          <div className={styles.row} data-me="">
            <i className={styles.avatar}>나</i><span className={styles.name}>나와의 채팅</span><i className={styles.check} />
          </div>
          <div className={styles.row}><i className={styles.avatar} /><span className={styles.bar} /><i className={styles.check} /></div>
          <div className={styles.row}><i className={styles.avatar} /><span className={styles.bar} data-short="" /><i className={styles.check} /></div>
          <span className={styles.send}>보내기</span>
        </div>
        {/* 2. 나와의 채팅방에 온 열쇠 */}
        <div className={styles.chat}>
          <p className={styles.head}>나와의 채팅</p>
          <div className={styles.bubble}><PixelIcon name="key" size={14} /><span>나만 보기<br />마일섬 열쇠</span></div>
        </div>
        <i className={styles.finger} />
      </div>
      <ol className={styles.captions}>
        <li>「나와의 채팅」 고르기</li>
        <li>보내기</li>
        <li>내 채팅방에 열쇠 보관 끝!</li>
      </ol>
    </div>
  );
}
