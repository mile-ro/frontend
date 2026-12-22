"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import type { AnalyticsEvents } from "@/analytics/events";
import { track } from "@/analytics/track";
import { Snowfall } from "@/seasons/ui/Snowfall";
import { useBackToClose } from "@/shared/lib/back-to-close";
import { copyText } from "@/shared/lib/copy-text";
import { KAKAO_SDK_SRC, kakaoEnabled, sendCardToKakao } from "@/shared/lib/kakao";
import { useWriterCount } from "@/entities/stats/api";
import { canShareFile } from "@/shared/lib/story-card";
import { Button, CaptureView, Icon, LinkBox, ScreenLayout, useToast } from "@/shared/ui";
import styles from "./ShareScreen.module.css";
import { drawInviteStill, makeInviteVideo } from "../lib/story-video";
import { type ShareSource, withSource } from "../lib/with-source";
import { StoryHowTo } from "./StoryHowTo";

/**
 * C03-s 친구들에게 편지 받기 (#128). 「편지 받기」를 누르면 지도 위에 화면 가득 떠요.
 * 웹에서는 인스타 스토리에 바로 올리거나 링크 스티커를 미리 채울 수 없어서, 스토리에 링크 스티커를 붙이는 법을 짧은 동작으로 보여 줘요.
 * - 고르기: 카드 미리 보기 + 「인스타 스토리에 올리기」 · 「카톡 채팅방에 보내기」 · 「링크만 복사」
 * - 인스타: 가운데 동작 안내(StoryHowTo: 스티커 → 링크 → 붙여넣기 → 점선 칸에 놓기) + 아래 버튼
 *   「카드 저장하기」(공유창) · 「링크 복사」 · 「저장이 안 되면 캡처하기」. 공유가 막힌 브라우저(안드로이드 인스타 인앱, 12/7 확인)는 저장 대신 캡처가 첫 버튼이에요.
 *   복사와 공유창을 다른 버튼으로 나눠서, 복사를 기다리느라 공유창이 안 뜨는 일이 없어요(#87).
 *   공유창은 고른 동작이 끝나면 알려요. 저장했는지 다른 앱으로 보냈는지는 알 수 없어서 「저장했다면」이라고 해요.
 *   캡처 · 길게 눌러 저장은 브라우저가 알려 주지 않아서, 크게 보기를 닫을 때 사진첩을 확인하라고만 해요(저장했다고 하지 않아요)
 *   카드 맨 아래 「링크붙이기」 점선 칸이 스토리 편집 화면에서 어디에 붙일지 다시 알려 줘요(shared/lib/story-card)
 * - 카톡: 카카오 공유(채팅방 고르기) → 안 되면 기기 공유창 → 그것도 안 되면 링크 복사
 * - 복사가 막히면 링크 박스를 보여 길게 눌러 복사하게 해요. 공유 링크는 언제든 다시 복사할 수 있어요(관리 링크와 달라요)
 * - 나가는 링크에는 누른 버튼마다 utm_source 를 붙여요(lib/with-source). 친구가 어느 공유로 들어왔는지 GA 에서 나눠 봐요
 * - variant: 같은 흐름에 카드 · 글자만 바꿔 써요. 12/25 「스토리에 자랑하기」(C06-s, #134)는 app/map/open 이 넘겨 줘요
 * - 영상(#195, 편지 받기 카드만): 그림 카드를 그린 뒤 같은 카드를 8초 MP4 로 만들어요(lib/story-video). 다 되면 미리 보기가 영상으로 바뀌고
 *   인스타 첫 버튼이 「영상 저장하기」가 돼요. 만드는 동안은 첫 버튼이 「카드 저장하기」 그대로이고 진행률은 안내 아래에 따로 보여요.
 *   만들 수 없으면 그림 카드 그대로, 영상 공유가 막히면 첫 버튼을 「카드 저장하기」로 되돌려요(다시 누르게 하고, 저절로 다시 공유하지 않아요)
 * - 카드의 「요정 N명이 함께하는 중」은 편지를 봉인한 사람 수(entities/stats). 최대 1.5초만 기다리고, 늦거나 못 받으면 그 줄만 빼고 그려요
 */
const COUNT_WAIT_MS = 1500;

export type ShareVariant = {
  title: string;
  sub: string;
  alt: string; // 카드 그림 설명
  kakao: { title: string; description: string; button: string };
  draw: (themeEl: Element) => Promise<Blob>; // 1080×1920 카드
  spot?: "dashed" | "link"; // 링크 스티커를 놓을 자리(StoryHowTo). 기본은 카드 아래 점선 칸
  video?: (themeEl: Element, onProgress: (p: number) => void, signal: AbortSignal) => Promise<Blob | null>; // 같은 카드의 MP4. 못 만들면 null
  event: "share_link_share" | "story_share";
};

export function ShareScreen({ name, shareUrl, onClose, variant }: { name: string; shareUrl: string; onClose: () => void; variant?: ShareVariant }) {
  const writers = useWriterCount();
  const count = writers.data || null; // 0 명이면 숫자 줄을 빼요
  const v: ShareVariant = variant ?? {
    title: "친구들에게 편지 받기",
    sub: "링크를 받은 친구들이 내 마일섬에 편지를 남겨요",
    alt: `Merry Christmas! ${name}님이 마일섬에 초대했어요`,
    kakao: {
      title: `${name}의 마일섬에 크리스마스 편지를 남겨 주세요 🎄`,
      description: "12월 25일에 한꺼번에 열려요",
      button: "편지 남기러 가기",
    },
    draw: (el) => drawInviteStill({ name, count }, el),
    video: (el, onProgress, signal) => makeInviteVideo({ name, count }, el, onProgress, signal),
    spot: "link", // 카드 가운데 「링크」 글자
    event: "share_link_share",
  };
  const { draw, event } = v;
  const send = (method: AnalyticsEvents["share_link_share"]["method"]) => track(event, { method });
  const { toast, show } = useToast();
  const box = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState<{ url: string; file: File } | null>(null);
  const [video, setVideo] = useState<{ url: string; file: File } | null>(null);
  const [making, setMaking] = useState<number | null>(null); // 영상 만드는 중 (0~1). null = 안 만들어요 · 다 됐어요 · 못 만들어요
  const [videoBlocked, setVideoBlocked] = useState(false); // 영상 공유가 거부됐어요. 그 뒤로는 그림 카드를 저장해요
  const [countLate, setCountLate] = useState(false); // 작성자 수를 1.5초 넘게 기다렸어요
  const [mode, setMode] = useState<"pick" | "insta">("pick");
  const [copyFailed, setCopyFailed] = useState<ShareSource | null>(null); // 복사가 막힌 버튼. 링크 박스도 같은 링크를 보여요
  const [full, setFull] = useState(false); // 캡처용 크게 보기
  useBackToClose(true, onClose);
  useBackToClose(mode === "insta", () => setMode("pick"));

  // 편지 받기 카드는 작성자 수를 받은 뒤 그려요. 숫자 줄은 없어도 되는 정보라 1.5초만 기다려요(요청 제한 시간 15초를 다 기다리지 않아요)
  const waiting = !variant && writers.isPending && !countLate;
  useEffect(() => {
    if (!waiting) return;
    const t = window.setTimeout(() => setCountLate(true), COUNT_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [waiting]);
  useEffect(() => {
    const el = box.current;
    if (!el || waiting) return;
    const urls: string[] = [];
    const stop = new AbortController();
    draw(el)
      .then(async (blob) => {
        if (stop.signal.aborted) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        setCard({ url, file: new File([blob], "milero-christmas.png", { type: "image/png" }) });
        // 영상을 사진첩에 넘길 수 없는 브라우저(파일 공유가 막힌 인앱 등)는 만들지 않아요(배터리 · 발열). 그림 카드 그대로
        if (!v.video || !canShareFile(new File([""], "milero-christmas.mp4", { type: "video/mp4" }))) return;
        setMaking(0);
        const mp4 = await v.video(el, setMaking, stop.signal).catch(() => null);
        if (stop.signal.aborted) return;
        setMaking(null);
        if (!mp4) return; // 그림 카드 그대로
        const videoUrl = URL.createObjectURL(mp4);
        urls.push(videoUrl);
        setVideo({ url: videoUrl, file: new File([mp4], "milero-christmas.mp4", { type: "video/mp4" }) });
      })
      .catch(() => {}); // 못 그리면 카드 없이 카톡 · 링크만
    return () => {
      stop.abort();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 카드는 이 화면을 열 때(작성자 수를 받은 뒤) 한 번만 그려요
  }, [waiting]);

  const copyLink = async (source: ShareSource) => {
    const ok = await copyText(withSource(shareUrl, source));
    setCopyFailed(ok ? null : source); // 막히면 링크 박스를 길게 눌러 복사
    return ok;
  };
  const copyOnly = async () => {
    if (!(await copyLink("copy"))) return;
    send("copy");
    show("링크를 복사했어요", { done: true });
  };
  const storyLink = async () => {
    if (!(await copyLink("instagram"))) return;
    send("story_link");
    show("링크를 복사했어요", { done: true });
  };
  const canShare = !!card && canShareFile(card.file);
  const canShareVideo = !!video && !videoBlocked && canShareFile(video.file);
  const capture = () => {
    setFull(true);
    send("story_capture");
  };
  const closeCapture = () => {
    setFull(false);
    show("캡처한 카드는 사진첩에서 찾을 수 있어요");
  };
  const saveCard = () => {
    if (!card) return;
    if (!canShare) return capture();
    // 누른 직후 바로 공유창을 열어요(앞에서 기다리면 iOS 가 공유창을 막아요)
    navigator.share({ files: [card.file] })
      .then(() => {
        send("story_card");
        show("저장했다면 사진첩에서 확인해 주세요");
      })
      .catch((e) => { // 닫은 건 그대로, 막힌 건 캡처로
        if (!(e instanceof DOMException && e.name === "AbortError")) capture();
      });
  };
  const saveVideo = () => {
    if (!video) return;
    navigator.share({ files: [video.file] })
      .then(() => {
        send("story_video");
        show("저장했다면 사진첩에서 확인해 주세요");
      })
      .catch((e) => { // 닫은 건 그대로. 막히면 첫 버튼을 「카드 저장하기」로 바꾸고 다시 누르게 해요(누른 직후가 아니면 공유창이 또 막혀요)
        if (e instanceof DOMException && e.name === "AbortError") return;
        setVideoBlocked(true);
        show("영상은 저장할 수 없어요. 카드로 저장해 주세요");
      });
  };
  const kakao = async () => {
    if (sendCardToKakao(withSource(shareUrl, "kakao"), v.kakao)) return send("kakao");
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: `${v.kakao.title} ${v.kakao.description}`, url: withSource(shareUrl, "share_sheet") });
        return send("share_sheet");
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    if (!(await copyLink("kakao"))) return; // 카톡에 붙여 넣으라고 안내해요
    send("copy");
    show("링크를 복사했어요. 카톡 채팅방에 붙여 넣어 주세요", { done: true });
  };

  const alt = v.alt;
  const insta = mode === "insta";

  return (
    <div className={styles.layer} data-rows={insta && !canShare ? 2 : 3}>
      {kakaoEnabled() && <Script src={KAKAO_SDK_SRC} strategy="lazyOnload" />}
      <ScreenLayout
        theme="sky"
        background={<Snowfall />}
        top={
          <div className={styles.top}>
            {insta && <button type="button" onClick={() => setMode("pick")} aria-label="뒤로"><Icon name="back" /></button>}
            <button type="button" className={styles.close} onClick={onClose} aria-label="닫기"><Icon name="close" /></button>
          </div>
        }
        title={
          <div className={styles.head}>
            <h1>{insta ? "인스타 스토리에 올리기" : v.title}</h1>
            <p>{insta ? "카드를 스토리에 올리고 링크 스티커를 붙여요" : v.sub}</p>
          </div>
        }
        cta={insta ? (
          <>
            {canShareVideo ? <Button onClick={saveVideo}>영상 저장하기</Button>
              : <Button onClick={saveCard} disabled={!card}>{canShare || !card ? "카드 저장하기" : "카드 캡처하기"}</Button>}
            <Button variant="secondary" className={styles.ghost} onClick={() => void storyLink()}>링크 복사</Button>
            {canShare && <Button variant="text" onClick={capture}>저장이 안 되면 캡처하기</Button>}
          </>
        ) : (
          <>
            <Button onClick={() => setMode("insta")}>인스타 스토리에 올리기</Button>
            <Button variant="secondary" className={styles.ghost} onClick={() => void kakao()}>카톡 채팅방에 보내기</Button>
            <Button variant="text" onClick={() => void copyOnly()}>링크만 복사</Button>
          </>
        )}
      >
        <div ref={box} className={styles.card} hidden={insta}>
          {/* blob 주소라 next/image 최적화를 거치지 않아요 */}
          {video ? <video src={video.url} poster={card?.url} autoPlay muted loop playsInline aria-label={alt} />
            // eslint-disable-next-line @next/next/no-img-element
            : card && <img src={card.url} alt={alt} />}
        </div>
        {insta && <StoryHowTo card={card?.url ?? null} spot={v.spot} />}
        {insta && making !== null && canShare && (
          <p className={styles.making} aria-live="polite">영상 만드는 중 {Math.round(making * 100)}% · 다 되면 영상으로 저장할 수 있어요</p>
        )}
        {copyFailed && (
          <div className={styles.fallback}>
            <LinkBox kind="share" url={withSource(shareUrl, copyFailed)} onCopy={() => void copyLink(copyFailed)} />
            <p role="alert">복사가 안 되는 브라우저예요. 위 링크를 길게 눌러 복사해 주세요</p>
          </div>
        )}
      </ScreenLayout>
      {full && card && <CaptureView src={card.url} alt={alt} hint="화면을 캡처하고 아무 곳이나 눌러 나와요" onClose={closeCapture} />}
      {!full && toast}
    </div>
  );
}
