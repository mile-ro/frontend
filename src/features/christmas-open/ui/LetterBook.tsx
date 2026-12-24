"use client";

import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/analytics/track";
import type { OpenedLetter } from "@/entities/letter/model";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { saveFile, type SaveResult } from "@/shared/lib/save-file";
import { Button, CaptureView, Icon, ScreenLayout, useToast } from "@/shared/ui";
import { openFailure, useOpenLetter } from "../api/use-open-letter";
import { collectLetters, SessionLostError } from "../lib/collect-letters";
import { fileName, keptLetter } from "../lib/kept-letter";
import { drawLetterImage } from "../lib/letter-image";
import { loadPhoto } from "../lib/letter-photo";
import { buildLettersHtml, toDataUrl } from "../lib/letters-html";
import { FALLBACK_ELF, ISLAND_PICTURE, useElfPictures } from "../lib/use-elf-pictures";
import styles from "./LetterBook.module.css";
import { LetterPaper, type LetterPreview, PaperState } from "./LetterPaper";
import { SaveBlockedDialog } from "./SaveBlockedDialog";

type BookPin = LetterPreview & { letterId: number; characterFaceUrl?: string | null };

/**
 * 편지 모아 보기 (/map/letters). 다 읽은 뒤에 받은 편지를 한 화면에서 다시 보고 저장해요. 처음 읽기에는 저장 버튼을 두지 않아요(읽기에만 집중하게).
 * - 요정을 누르면 그 자리에서 편지가 펼쳐져요. 한 번에 한 통만, 다시 누르면 접혀요
 * - 「이 편지 사진으로 저장」: 펼친 편지를 그림 한 장으로 / 「편지 N통 모두 파일로 저장」: 모든 편지를 HTML 파일 하나로(lib/letters-html)
 * - 저장이 막힌 인앱(카톡 · 안드로이드 인스타): 그림은 크게 보기로 캡처, 파일은 다른 브라우저로 내 마일섬을 넘겨서 저장해요(SaveBlockedDialog)
 */
export function LetterBook({ name, pins, getManageUrl, onBack, onSessionLost }: {
  name: string;
  pins: BookPin[];
  getManageUrl: () => string | null; // 다른 브라우저로 넘길 관리 링크
  onBack: () => void;
  onSessionLost: () => void;
}) {
  const [openId, setOpenId] = useState<number | null>(null);
  const { elfOf, island, done } = useElfPictures(pins);
  const { toast, show } = useToast();
  const root = useRef<HTMLDivElement>(null);
  const regions = new Set(pins.map((p) => p.departureSigunguCode).filter(Boolean)).size;

  const toggle = (letterId: number) => setOpenId((id) => (id === letterId ? null : letterId));
  useEffect(() => { // 위에 펼쳐져 있던 편지가 접히면 자리가 밀려서, 새로 펼친 편지를 화면 위로 데려와요
    if (openId === null) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.current?.querySelector("[data-open]")?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  }, [openId]);

  return (
    <ScreenLayout theme="sky" background={<div className={styles.stars} aria-hidden />}>
      <div ref={root} className={styles.book}>
        <button type="button" className={styles.back} onClick={onBack} aria-label="뒤로"><Icon name="back" size={20} /></button>
        <header className={styles.head}>
          <p className={styles.merry} lang="en">Merry Christmas!</p>
          <h1 className={styles.title}>{name}의 2026<br />크리스마스 마일섬</h1>
          <p className={styles.sub}>2026년 12월 25일 0시에 열린 편지들이에요</p>
          <div className={styles.island}>
            {/* eslint-disable-next-line @next/next/no-img-element -- 방금 그린 그림(data:)이라 최적화가 필요 없어요 */}
            {island && <img src={island} alt="" {...ISLAND_PICTURE} draggable={false} />}
          </div>
          <p className={styles.stats}><span>편지 <b>{pins.length}</b>통</span>{regions > 0 && <span>지역 <b>{regions}</b>곳</span>}</p>
        </header>
        <p className={styles.hint}>{"요정을 누르면 편지가 열려요\n한 통씩 사진으로, 맨 아래에서 한 번에 저장할 수 있어요"}</p>
        <ul className={styles.grid}>
          {pins.map((p) => {
            const open = p.letterId === openId;
            const elf = elfOf(p);
            return (
              <li key={p.letterId} className={styles.elf} data-open={open || undefined}>
                <button type="button" className={styles.card} aria-expanded={open} onClick={() => toggle(p.letterId)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- 방금 그린 그림(data:)이에요 */}
                  <span className={styles.face}>{(elf || done) && <img src={elf ?? FALLBACK_ELF} alt="" draggable={false} />}</span>
                  <b>{p.senderNickname}</b>
                  <small>{p.departureSigunguCode ? regionLabel(p.departureSigunguCode) : ""}</small>
                  {open && <span className={styles.fold} aria-hidden>접기</span>}
                </button>
                {open && <OpenedElf pin={p} elf={elf ?? FALLBACK_ELF} show={show} onSessionLost={onSessionLost} />}
              </li>
            );
          })}
        </ul>
        <SaveAll name={name} pins={pins} elfOf={elfOf} island={island} ready={done} getManageUrl={getManageUrl} show={show} onSessionLost={onSessionLost} />
        {toast}
      </div>
    </ScreenLayout>
  );
}

type Show = ReturnType<typeof useToast>["show"];

/** 저장 결과를 알리고 GA 로 보내요. 막혔으면 true 를 돌려줘요 */
function report(kind: "image" | "html", result: SaveResult, show: Show, note = ""): boolean {
  if (result === "shared" || result === "downloaded") {
    track("letter_save", { kind, method: result === "shared" ? "share_sheet" : "download" });
    show(note || "저장했어요", { done: !note });
  } else if (result === "again") {
    show("다 준비됐어요. 한 번 더 눌러 주세요");
  }
  return result === "blocked";
}

/** 펼친 편지 + 「이 편지 사진으로 저장」 */
function OpenedElf({ pin, elf, show, onSessionLost }: { pin: BookPin; elf: string; show: Show; onSessionLost: () => void }) {
  const letter = useOpenLetter(pin.letterId);
  const failure = letter.isError ? openFailure(letter.error) : null;
  const box = useRef<HTMLDivElement>(null);
  const made = useRef<{ from: OpenedLetter; elf: string; file: File } | null>(null); // 한 번 만든 그림은 다시 눌러도 그대로 써요
  const [busy, setBusy] = useState(false);
  const [capture, setCapture] = useState<string | null>(null);
  useEffect(() => {
    if (failure === "session") onSessionLost();
  }, [failure, onSessionLost]);
  useEffect(() => () => { if (capture) URL.revokeObjectURL(capture); }, [capture]);
  const closeCapture = useCallback(() => setCapture(null), []);

  const make = async (opened: OpenedLetter) => {
    if (made.current?.from === opened && made.current.elf === elf) return made.current.file;
    let photo: HTMLImageElement | null = null;
    if (opened.photo) {
      const read = (l?: OpenedLetter) => (l?.photo?.url ? loadPhoto(l.photo.url) : Promise.reject(new Error("사진 주소 없음")));
      photo = await read(opened).catch(async () => read((await letter.refetch()).data)); // 주소가 만료됐으면 새로 받아 한 번 더
    }
    const kept = keptLetter(opened);
    const blob = await drawLetterImage({ letter: kept, elf, photo, layout: opened.photo?.layout, themeEl: box.current! });
    const file = new File([blob], fileName(["마일로", "편지", kept.from], "png"), { type: "image/png" });
    made.current = { from: opened, elf, file };
    return file;
  };
  const save = async () => {
    if (!letter.data || busy) return;
    setBusy(true);
    try {
      const file = await make(letter.data);
      if (report("image", await saveFile(file), show)) {
        setCapture(URL.createObjectURL(file));
        track("letter_save", { kind: "image", method: "capture" });
      }
    } catch {
      show("저장하지 못했어요. 다시 눌러 주세요", { error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={box} className={styles.letter}>
      {/* 편지지 글자는 밝은 화면 색을 써요 */}
      <div data-theme="light" className={styles.paper}>
        {letter.data
          ? <LetterPaper letter={letter.data} onPhotoExpired={() => void letter.refetch()} />
          : <PaperState error={letter.isError} closed={failure === "closed"} onRetry={() => letter.refetch()} preview={pin} />}
      </div>
      {letter.data && (
        <Button className={styles.saveOne} onClick={save} disabled={busy}>
          <Icon name="image" size={18} />{busy ? "사진을 만들고 있어요" : "이 편지 사진으로 저장"}
        </Button>
      )}
      {capture && <CaptureView src={capture} alt={`${pin.senderNickname}의 편지`} hint="화면을 캡처하고 아무 곳이나 눌러 나와요" onClose={closeCapture} />}
    </div>
  );
}

/** 「편지 N통 모두 파일로 저장」. 편지가 많아도 바로 보이게 버튼은 늘 화면 아래에 붙어 있어요 */
function SaveAll({ name, pins, elfOf, island, ready, getManageUrl, show, onSessionLost }: {
  name: string; pins: BookPin[]; elfOf: (p: BookPin) => string | null; island: string | null; ready: boolean; getManageUrl: () => string | null; show: Show; onSessionLost: () => void;
}): ReactNode {
  const qc = useQueryClient();
  const box = useRef<HTMLDivElement>(null);
  const made = useRef<{ file: File; note: string } | null>(null); // 공유창이 막히면(again) 만든 파일로 바로 다시 열어요
  const abort = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null); // 담은 편지 수. null = 쉬는 중
  const [blocked, setBlocked] = useState(false);
  useEffect(() => () => abort.current?.abort(), []); // 화면을 나가면 남은 편지는 받지 않아요
  const closeBlocked = useCallback(() => setBlocked(false), []);

  const make = async () => {
    const job = (abort.current = new AbortController());
    const { letters, lostLetters, lostPhotos } = await collectLetters(qc, pins.map((p) => p.letterId), { onProgress: setProgress, signal: job.signal });
    if (!letters.length) throw new Error("담은 편지 없음");
    const byId = new Map(pins.map((p) => [p.letterId, p]));
    const fallback = await toDataUrl(FALLBACK_ELF).catch(() => "");
    const html = await buildLettersHtml({
      name, island, themeEl: box.current!,
      letters: letters.map(({ letterId, letter, photo }) => ({
        ...keptLetter(letter),
        elf: elfOf(byId.get(letterId)!) ?? fallback,
        photo: letter.photo && { src: photo, layout: letter.photo.layout },
      })),
    });
    job.signal.throwIfAborted();
    const lost = [lostLetters && `편지 ${lostLetters}통`, lostPhotos && `사진 ${lostPhotos}장`].filter(Boolean).join(", ");
    return {
      file: new File([html], fileName([`${name}의 마일로 편지`], "html"), { type: "text/html" }),
      note: lost && `저장했어요. ${lost}은 담지 못했어요`,
    };
  };
  const save = async () => {
    if (progress !== null || !ready) return;
    setProgress(0);
    try {
      const { file, note } = (made.current ??= await make());
      if (note) made.current = null; // 빠진 게 있으면 다음에 누를 때 처음부터 다시 담아요
      const result = await saveFile(file);
      if (result === "again") made.current = { file, note };
      if (report("html", result, show, note)) setBlocked(true);
    } catch (e) {
      if (abort.current?.signal.aborted) return;
      if (e instanceof SessionLostError) return onSessionLost();
      show("저장하지 못했어요. 다시 눌러 주세요", { error: true });
    } finally {
      setProgress(null);
    }
  };

  const label = progress !== null ? `편지를 담고 있어요 ${progress}/${pins.length}`
    : !ready ? "요정을 그리고 있어요"
    : pins.length > 1 ? `편지 ${pins.length}통 모두 파일로 저장` : "편지 파일로 저장";
  return (
    <div ref={box} className={styles.saveAll}>
      <p>{"파일 하나에 편지가 다 담겨요\n인터넷 없이도 열어 볼 수 있어요"}</p>
      <div className={styles.bar}>
        <Button onClick={save} disabled={progress !== null || !ready}>{label}</Button>
      </div>
      <SaveBlockedDialog open={blocked} manageUrl={blocked ? getManageUrl() : null} onClose={closeBlocked} />
    </div>
  );
}
