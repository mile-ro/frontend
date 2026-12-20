"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "@/shared/lib/back-to-close";
import { KAKAO_TO_ME, MANAGE_LINK_WARNING, manageKakaoText } from "@/shared/lib/kakao";
import { copyText } from "@/shared/lib/copy-text";
import { Button, LinkBox, PixelIcon } from "@/shared/ui";
import { MiloFace } from "@/seasons/ui/MiloFace";
import styles from "./MiloTour.module.css";

/**
 * A4 · A5 마일로 온보딩 (#132). 마일섬을 처음 만든 직후, 섬 위에 어두운 막을 깔고 마일로가 말하듯 한 줄씩 알려 줘요.
 * 설명하는 곳(편지 수 · 카운트다운 · 마일스톤 · 「편지 받기」)만 밝게 비춰요. 그 자리는 화면 쪽에 붙은 data-tour 로 찾아요.
 * 1. 섬 → 2. 요정이 편지를 들고 와요(섬) → 3. 카운트다운 → 4. 마일스톤 → 5. 관리 링크(설명 + 저장) → 6. 「편지 받기」
 * - 1~4 는 막을 누르면 넘어가고 「건너뛰기」는 5 로 가요. 5 는 건너뛸 수 없어요. 저장(복사 · 카톡 열기)해야 6 으로 가요
 * - 잃어버려도 지도 오른쪽 위 프로필(메뉴)에서 새로 받을 수 있다고 알려요
 * - 관리 링크 원본은 부모(app/map)가 메모리에서 넘겨줘요. 이 화면도 저장소에 넣지 않아요
 * - 「나와의 채팅」으로 보내기(KAKAO_TO_ME)는 버튼 위 경고 · 카톡 글 첫 줄로 친구에게 보내지 않게 알려요 (#178). 카톡 열기는 부모가 sendToKakao 로 넘겨줘요(shared/lib/kakao, 테스트하기 쉽게 화면이 넣어 줘요). 못 열면 false → 복사
 *   카톡 창을 연 것만으로는 보냈는지 알 수 없어서(닫고 돌아와도 true), 돌아오면 「다음」을 직접 눌러야 저장한 걸로 보고 넘어가요. 「카카오톡 다시 열기」는 글자 버튼으로 둬요 (#174)
 * - 링크 칸(LinkBox)은 보여 주지 않고 카톡 「나와의 채팅」으로만 보내요. 카톡을 못 열면 복사로 대신하고, 복사도 막히면 그때만 링크 칸을 꺼내 길게 눌러 복사하게 해요
 * - 레이어는 body 바로 아래라 앱 폭(480px) 칸이에요. 넓은 화면에서도 구멍이 제자리에 오게, 비출 곳은 레이어 기준 좌표로 재요
 * - 뒤로 가기는 한 단계 앞으로(1 에선 그대로), 「편지 받기부터 시작」은 onDone
 */
type Spot = "island" | "countdown" | "milestone" | "receive";
type Step = { spot: Spot | null; line: string };
const STEPS = ["island", "elves", "countdown", "milestone", "key", "receive"] as const;
type StepId = (typeof STEPS)[number];
const FIRST_LINK_STEP = STEPS.indexOf("key");

const SELECTOR: Record<Exclude<Spot, "island">, string> = {
  countdown: '[role="timer"]',
  milestone: '[data-tour="milestone"]',
  receive: '[data-tour="receive"]',
};

type Rect = { x: number; y: number; w: number; h: number; r: number };

/**
 * 비출 곳의 자리 (레이어 기준). 섬은 헤더 아래 ~ 버튼 위 가운데 원이에요.
 * 레이어는 앱 폭(480px) 칸이라, 화면이 더 넓으면 뷰포트 좌표에서 레이어 왼쪽 · 위를 빼요
 */
function measure(spot: Spot | null, layer: HTMLElement | null): Rect | null {
  if (!spot) return null;
  const frame = layer?.getBoundingClientRect() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
  if (spot === "island") {
    const top = (document.querySelector('[data-tour="letters"]')?.getBoundingClientRect().bottom ?? 160) - frame.top;
    const bottom = (document.querySelector('[data-tour="receive"]')?.getBoundingClientRect().top ?? frame.top + frame.height - 100) - frame.top;
    const size = Math.min(frame.width * 0.86, bottom - top - 24);
    return { x: (frame.width - size) / 2, y: top + (bottom - top - size) / 2 + 30, w: size, h: size, r: size / 2 };
  }
  const el = document.querySelector(SELECTOR[spot]);
  const box = el?.getBoundingClientRect();
  if (!box || !box.width) return null;
  const pad = spot === "receive" ? 6 : 10;
  return { x: box.left - frame.left - pad, y: box.top - frame.top - pad, w: box.width + pad * 2, h: box.height + pad * 2, r: spot === "receive" ? 20 : 16 };
}

/** 마일로가 말하듯 한 글자씩. 모션 줄이기면 바로 다 보여요 */
function useTyped(text: string, calm: boolean) {
  const [shown, setShown] = useState({ text, n: calm ? text.length : 0 });
  if (shown.text !== text) setShown({ text, n: calm ? text.length : 0 });
  const n = shown.text === text ? shown.n : 0;
  useEffect(() => {
    if (n >= text.length) return;
    const t = setTimeout(() => setShown((s) => (s.text === text ? { text, n: s.n + 1 } : s)), 34);
    return () => clearTimeout(t);
  }, [n, text]);
  return { typed: text.slice(0, n), done: n >= text.length, finish: () => setShown({ text, n: text.length }) };
}

const reducedQuery = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (fn: () => void) => {
  const q = window.matchMedia(reducedQuery);
  q.addEventListener("change", fn);
  return () => q.removeEventListener("change", fn);
};

export function MiloTour({ name, manageUrl, countdown, sendToKakao, onSaved, onDone }: {
  name: string;
  manageUrl: string;
  sendToKakao: (url: string, text: string) => boolean;
  countdown: string | null; // 「DD:HH:MM:SS」, null = 계산 전
  onSaved: (how: "copy" | "kakao") => void;
  onDone: () => void; // 「편지 받기부터 시작」: 링크 원본을 지우고 공유 화면으로
}) {
  const [at, setAt] = useState(0);
  const [saved, setSaved] = useState<"copy" | "kakao" | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const [kakaoOpened, setKakaoOpened] = useState(false); // 카톡 창을 열었어요(보냈는지는 아직 몰라요)
  const [rect, setRect] = useState<Rect | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const calm = useSyncExternalStore(subscribeReduced, () => window.matchMedia(reducedQuery).matches, () => false);
  const id: StepId = STEPS[at];

  useBackToClose(true, () => setAt((i) => Math.max(0, i - 1)));

  const until = countdown ? untilText(countdown) : null;
  const steps: Record<StepId, Step> = {
    island: { spot: "island", line: `여기가 ${name}님의 마일섬이에요!\n나와 친구 모두 보이는 지도예요` },
    elves: { spot: "island", line: "친구가 편지를 쓰면\n요정이 편지를 들고 내 섬에 찾아와요" },
    countdown: { spot: "countdown", line: "편지는 크리스마스 자정에\n모두 열려요" },
    milestone: { spot: "milestone", line: "편지를 받아 마일스톤을 달성하면\n섬을 꾸밀 수 있어요" },
    key: { spot: null, line: "잠깐, 가장 중요한 이야기예요!\n내 마일섬 열쇠를 챙겨주세요" },
    receive: { spot: "receive", line: "준비 끝! 이제 편지 받기부터\n시작해 볼까요?" },
  };
  const step = steps[id];
  const { typed, done, finish } = useTyped(step.line, calm);

  // 비출 곳: 단계가 바뀔 때 · 화면 크기 · 3D 섬이 뜨며 자리가 움직일 때를 따라가요
  useLayoutEffect(() => {
    const update = () => setRect(measure(step.spot, layer.current));
    update();
    const t = setInterval(update, 400);
    addEventListener("resize", update);
    return () => { clearInterval(t); removeEventListener("resize", update); };
  }, [step.spot]);

  const next = () => {
    if (!done) return finish();
    if (at < FIRST_LINK_STEP) setAt(at + 1);
  };

  const copy = async () => {
    if (await copyText(manageUrl)) {
      setCopyFailed(false);
      setSaved("copy");
      onSaved("copy");
    } else setCopyFailed(true); // 길게 눌러 복사하는 길만 남아요. 그걸로 저장한 걸로 봐요
  };
  const kakao = () => {
    if (sendToKakao(manageUrl, manageKakaoText(name, "12월 25일에 이 링크로 들어와 편지를 열어요."))) setKakaoOpened(true);
    else void copy();
  };
  const kakaoSent = () => { // 카톡에서 보내고 돌아와 직접 눌러요
    setSaved("kakao");
    onSaved("kakao");
  };
  const canGo = saved !== null || copyFailed;

  const dots = (
    <ol className={styles.dots} aria-hidden>
      {STEPS.map((s, i) => <li key={s} data-on={i === at ? "" : undefined} data-past={i < at ? "" : undefined} />)}
    </ol>
  );
  const bubbleBelow = rect !== null && rect.y + rect.h / 2 < innerHeight * 0.45; // 비춘 곳이 위쪽이면 말풍선은 아래에 (레이어 높이 = 화면 높이)
  const card = id === "key";

  return createPortal(
    <div ref={layer} className={styles.layer} data-theme="map" role="dialog" aria-modal aria-label="마일섬 안내" data-step={id}>
      {/* 어두운 막 + 비추는 구멍. 막을 누르면 다음(1~4) */}
      <button type="button" className={styles.dim} onClick={next} aria-label="다음" disabled={card || id === "receive"} />
      <div
        className={styles.hole}
        data-on={rect ? "" : undefined}
        data-island={step.spot === "island" ? "" : undefined}
        style={rect ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h, borderRadius: rect.r } : undefined}
        aria-hidden
      />
      {id === "receive" && rect && (
        <button type="button" className={styles.tapTarget} style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} onClick={onDone} aria-label="편지 받기" />
      )}

      {!card && (
        <div className={styles.talk} data-below={bubbleBelow ? "" : undefined} onClick={next} key={id}>
          <MiloFace size={64} className={styles.milo} />
          <div className={styles.bubble}>
            <p className={styles.line} aria-live="polite">{typed}<span className={styles.caret} data-done={done ? "" : undefined} aria-hidden /></p>
            {id === "countdown" && until && done && <p className={styles.until}>열리기까지 <b>{until}</b></p>}
            {id === "milestone" && done && <p className={styles.hint}><PixelIcon name="milestone" size={16} />오른쪽 위 버튼으로 장식을 볼 수 있어요</p>}
            {id === "receive" ? (
              <p className={styles.point} data-show={done ? "" : undefined}>아래 「편지 받기」를 눌러요</p>
            ) : (
              <div className={styles.foot}>
                {dots}
                {at < FIRST_LINK_STEP && (
                  <button type="button" className={styles.skip} onClick={(e) => { e.stopPropagation(); setAt(FIRST_LINK_STEP); }}>건너뛰기</button>
                )}
                <span className={styles.more} data-show={done ? "" : undefined} aria-hidden>눌러서 계속</span>
              </div>
            )}
          </div>
        </div>
      )}

      {card && (
        <div className={styles.card} key={id}>
          {dots}
          <div className={styles.cardHead}>
            <MiloFace size={72} className={styles.milo} />
            <p className={styles.cardLine} aria-live="polite" onClick={finish}>{typed}<span className={styles.caret} data-done={done ? "" : undefined} aria-hidden /></p>
          </div>

          <div className={styles.keyArt} aria-hidden><PixelIcon name="key" size={56} /></div>
          <ul className={styles.facts}>
            <li><PixelIcon name="mail" size={20} /><span><b>12월 25일</b>, 내게 온 편지를 모두 읽는 링크예요</span></li>
            <li data-one-line=""><PixelIcon name="player" size={20} /><span>잃어버리면 <b>프로필</b>에서 다시 받아요</span></li>
            <li className={styles.warn}><PixelIcon name="key" size={20} /><span><b>나만 가지는 열쇠예요.</b> {MANAGE_LINK_WARNING}</span></li>
          </ul>
          {/* 링크는 보여 주지 않고 카톡 「나와의 채팅」으로만 보내요. 카톡도 복사도 막힌 브라우저에서만 길게 눌러 복사하게 링크를 꺼내요 */}
          {copyFailed && !saved && <LinkBox kind="manage" url={manageUrl} />}
          {saved && <p className={styles.ok} role="status"><span aria-hidden>✓</span>{saved === "copy" ? "카톡을 열 수 없어 링크를 복사했어요. 「나와의 채팅」에 붙여넣어 주세요" : "카톡으로 보냈어요"}</p>}
          {copyFailed && !saved && <p className={styles.alert} role="alert">카톡을 열 수 없는 브라우저예요. 위 링크를 길게 눌러 복사해 「나와의 채팅」에 붙여넣어 주세요</p>}
          {kakaoOpened && !saved && !copyFailed && <p className={styles.ask} role="status">카톡 「나와의 채팅」에 보냈다면 「다음」을 눌러 주세요</p>}
          <div className={styles.actions}>
            {canGo ? (
              <Button onClick={() => setAt(at + 1)}>다음</Button>
            ) : kakaoOpened ? (
              <>
                <Button onClick={() => { kakaoSent(); setAt(at + 1); }}>다음</Button>
                <Button variant="text" onClick={kakao}>카카오톡 다시 열기</Button>
              </>
            ) : (
              <Button onClick={kakao}>{KAKAO_TO_ME}</Button>
            )}
          </div>
        </div>
      )}

    </div>,
    document.body, // 화면 본문이 따로 층을 만들어서, 그 안에 두면 헤더 · 「편지 받기」가 막 위로 올라와요
  );
}

/** 「DD:HH:MM:SS」 → 「6일 3시간 12분」 (초는 빼요) */
function untilText(v: string) {
  const [d, h, m] = v.split(":").map(Number);
  if ([d, h, m].some(Number.isNaN)) return null;
  return [d ? `${d}일` : "", h ? `${h}시간` : "", `${m}분`].filter(Boolean).join(" ");
}
