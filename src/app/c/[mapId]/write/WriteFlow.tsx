"use client";

import { useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { notFound, useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LetterStep, ObjectAction } from "@/analytics/events";
import { track } from "@/analytics/track";
import { useMileMap } from "@/entities/christmas-map/api";
import { useUntilOpen } from "@/entities/christmas-map/lib/countdown";
import { normalizeLayout } from "@/entities/letter/lib/photo-layout";
import type { Letter, PhotoLayout } from "@/entities/letter/model";
import { useMe } from "@/entities/user/api";
import { regionLabel } from "@/entities/sigungu/lib/regions";
import { useAutosaveLetter } from "@/features/map-letter/api/use-autosave-letter";
import { useCharacterFace } from "@/features/map-letter/api/use-character-face";
import { createLetterRecovery } from "@/features/map-letter/api/letter-recovery";
import { letterDraftErrorMessage, useLetterDraft, useRefreshDraftImages, useRerollNickname } from "@/features/map-letter/api/use-letter-draft";
import { letterPhotoErrorMessage, useLetterPhoto } from "@/features/map-letter/api/use-letter-photo";
import { useSaveLocation } from "@/features/map-letter/api/use-save-location";
import { cleanNickname, nicknameErrorMessage, useSaveNickname } from "@/features/map-letter/api/use-save-nickname";
import { useSaveObject } from "@/features/map-letter/api/use-save-object";
import { sealErrorMessage, useSealLetter } from "@/features/map-letter/api/use-seal-letter";
import { useSaveSticker } from "@/features/map-letter/api/use-save-sticker";
import { NoSubjectError, preparePhoto, stickerFromCutout, stickerFromMask, StickerTimeoutError, within, type PreparedPhoto } from "@/features/map-letter/lib/make-sticker";
import { drawFace, encodeFace, loadFacePhoto, type FaceCrop, type FacePhoto } from "@/features/map-letter/lib/face-photo";
import { ImageReadError } from "@/features/map-letter/lib/resize-image";
import { createSegmenter, SegmenterLoadError } from "@/features/map-letter/lib/sam-segmenter";
import { FaceStep } from "@/features/map-letter/ui/FaceStep";
import { LetterComposeStep } from "@/features/map-letter/ui/LetterComposeStep";
import { LetterLocationStep } from "@/features/map-letter/ui/LetterLocationStep";
import { LetterPhoto } from "@/features/map-letter/ui/LetterPhoto";
import { MiloStage, type StageShot } from "@/features/map-letter/ui/MiloStage";
import { NicknameStep } from "@/features/map-letter/ui/NicknameStep";
import { ObjectPickStep } from "@/features/map-letter/ui/ObjectPickStep";
import { SealStep } from "@/features/map-letter/ui/SealStep";
import { OneOnOneDialog, SentStep } from "@/features/map-letter/ui/SentStep";
import { StickerStep, type StickerState } from "@/features/map-letter/ui/StickerStep";
import { loadFaceTexture, type FaceTexture } from "@/seasons/christmas/face-texture";
import { DEFAULT_OBJECT, MILO_OUTFITS, PHOTO_DESIGN, findObject, letterPaper, type EnvelopeChoice } from "@/seasons/christmas/objects";
import { afterOverlayClose, useBackToClose } from "@/shared/lib/back-to-close";
import { isApiError } from "@/shared/api/http";
import { letterErrorKind } from "@/shared/api/letter-errors";
import { queryKeys } from "@/shared/query/keys";
import { BottomSheet, Button, Dialog, ScreenLayout, ScreenTitle, SheetActions, SheetHead, TopBar, useToast } from "@/shared/ui";

type Step = LetterStep | "sent";
/** 단계마다 3D 무대 카메라 (features/map-letter/lib/milo-stage.ts) */
const SHOT: Record<Exclude<Step, "sent">, StageShot> = { object: "pick", face: "face", sticker: "pick", nickname: "name", location: "place", compose: "write", seal: "seal" };
// B7 친구 눈섬. three.js 는 첫 청크에 안 들어가게 나눠서 불러와요(서버에서는 그리지 않음)
const MapScene = dynamic(() => import("@/features/christmas-map/ui/MapScene").then((m) => m.MapScene), { ssr: false });
const SENT_PAUSE_MS = 500; // 마일로가 봉투를 받고 뛴 뒤 전송 완료로 넘어가기 전 잠깐

/**
 * /c/[mapId]/write = 방문자 편지 남기기 (Figma B 방문자, #106).
 * B2 오브제 담기 → 닉네임 정하기 → B4 보내는 위치 → B5 편지 쓰기(고른 옷의 편지지) → B6 전달 → B7 (→ B7-o)
 * B2 ~ B6 은 3D 무대(MiloStage) 하나를 유지하며 카메라 · 연출만 바꿔요. 단계 화면은 그 위에 투명하게 올라가요.
 * 단계는 이 컴포넌트 상태예요. 본문 · 사진 위치는 서버에 자동 저장돼서 다시 들어와도 이어 써요.
 * - 주인이 자기 마일맵에 쓰려 하면(isOwner · 403 MAILBOX_OWNER_CANNOT_WRITE) /map 으로
 * - 12/25 0시가 지나 닫혔으면(409 MAILBOX_CLOSED) 친구 마일맵(C01)으로. 거기서 닫힘 안내를 보여요
 *   쓰던 중에 0시가 지나도(타이머 · 어느 단계의 409 든) 「받는 시간이 끝났어요」 토스트 뒤 C01 로 가요
 * - 쿠키를 잃었으면(NO_SESSION · NOT_LETTER_OWNER) 새 세션 · 새 초안으로 이어 가요. 화면의 본문 · 오브제 · 지역을 옮겨 담고 닉네임이 바뀐 걸 알려요 (fail)
 * - 이 마일섬에 이미 편지를 보낸 사람(409 ALREADY_WROTE)은 다시 쓸 수 없다고 시트로 알리고 친구 마일섬(C01)으로 보내요
 * - 이미 봉인된 편지(ALREADY_SEALED)는 C04 로. 모든 단계가 같은 fail 로 처리해요
 * - 없는 마일맵(404) → not-found
 */
export function WriteFlow() {
  const { mapId } = useParams<{ mapId: string }>();
  const router = useRouter();
  const map = useMileMap(mapId);
  const me = useMe(); // C04 「나도 받아 보기」: 이미 내 마일맵이 있는지
  const isOwner = Boolean(map.data?.isOwner);
  const draft = useLetterDraft(mapId);
  const refreshDraftImages = useRefreshDraftImages(mapId); // 사진 · 스티커 주소(5분 유효)가 깨지면
  const reroll = useRerollNickname(mapId);
  const saveNickname = useSaveNickname(mapId);
  const photo = useLetterPhoto(mapId);
  const saveObject = useSaveObject(mapId);
  const saveLocation = useSaveLocation(mapId);
  const seal = useSealLetter(mapId);
  const sealing = useRef(false); // 봉인은 딱 한 번: 빠른 두 번 누름도 막아요
  const { toast, show } = useToast();
  const qc = useQueryClient();
  const busy = useRef(false); // isPending 은 다음 렌더에야 바뀌어서, 빠른 두 번 누름은 ref 로 막아요
  const [step, setStep] = useState<Step>("object");
  const [flying, setFlying] = useState(false); // 봉투가 마일로에게 날아가는 동안은 봉인돼도 전달 화면에 머물러요
  /**
   * 단계마다 history 한 칸 (안드로이드 뒤로 키가 마일맵으로 나가지 않고 이전 단계로).
   * go: 앞으로 가기(push). replace 는 되돌아오면 안 되는 곳(봉인 뒤 · 스티커 저장 뒤)에서 써요
   * 앞 단계로 가는 「뒤로」 버튼은 history.back() 이고, 실제 단계 바꿈은 popstate 에서 해요
   */
  const alive = useRef(true);
  const sealedRef = useRef(false);
  const go = (next: Step, replace = false) => {
    if (!alive.current) return;
    // writeDepth: 이 화면이 쌓은 history 칸 수. 봉인 뒤 뒤로 가기에서 한 번에 C01 로 나갈 때 써요
    const { overlayKey, ...here } = window.history.state ?? {};
    const depth = (here.writeDepth ?? 0) + (replace ? 0 : 1);
    const state = { ...here, writeStep: next, writeDepth: depth };
    // 나가기 전에 물으려고 쌓아 둔 칸(아래 useBackToClose) 위라면 그 칸을 다음 단계로 바꿔 써요
    if (replace || overlayKey) window.history.replaceState(state, "");
    else window.history.pushState(state, "");
    setStep(next);
  };
  const started = useRef(false);
  const hasDraft = draft.data?.status === "DRAFT";
  useEffect(() => { sealedRef.current = draft.data?.status === "SEALED"; }, [draft.data?.status]);
  useEffect(() => {
    if (!hasDraft || started.current) return;
    started.current = true;
    track("letter_start"); // 초안이 열린 때 한 번 (복구로 초안이 바뀌어도 다시 세지 않아요)
  }, [hasDraft]);
  const seenSteps = useRef(new Set<LetterStep>());
  const seenObject = useRef(new Set<ObjectAction>());
  const trackObject = (action: ObjectAction) => { // 행동마다 처음 한 번
    if (seenObject.current.has(action)) return;
    seenObject.current.add(action);
    track("letter_object_action", { action });
  };
  const releasedEarly = useRef(false);
  const [leaveOpen, setLeaveOpen] = useState(false); // 저장 전 글이 있을 때 나갈지 묻는 Dialog
  const [leaving, setLeaving] = useState(false); // 「나갈게요」를 눌러 나가는 중
  const [oneOnOneOpen, setOneOnOneOpen] = useState(false); // C04-b 1:1 안내 팝업
  const [sentFocus, setSentFocus] = useState<number | null | undefined>(undefined); // B7 에서 다가가 있는 요정. undefined = 처음(내 요정)
  const [edited, setEdited] = useState<string | null>(null); // 손대기 전에는 서버 본문(이어 쓰기)
  const letter = draft.data;
  // B7: 섬 전체를 잠깐 보여 준 뒤 내 요정에게 다가가요(마일섬에서 요정을 누를 때와 같은 확대 전환)
  const sentShown = (step === "sent" || letter?.status === "SEALED") && !flying;
  const [sentArrived, setSentArrived] = useState(false);
  useEffect(() => {
    if (!sentShown) return;
    const t = setTimeout(() => setSentArrived(true), 900);
    return () => clearTimeout(t);
  }, [sentShown]);
  const content = edited ?? letter?.content ?? "";
  const [nickEdited, setNickEdited] = useState<string | null>(null); // 손대기 전에는 서버 닉네임
  const nickname = nickEdited ?? letter?.senderNickname ?? "";
  const [movedLayout, setMovedLayout] = useState<PhotoLayout | null>(null); // 끌기 · 확대 전에는 서버 값
  const photoUrl = letter?.photo?.url ?? null;
  const layout = movedLayout ?? normalizeLayout(letter?.photo?.layout);
  const failRef = useRef<(e: unknown, fallback: string, retry?: undefined, usedId?: number) => void>(() => {});
  const autosave = useAutosaveLetter(mapId, letter, { content, photoLayout: photoUrl ? layout : null }, (e, usedId) => failRef.current(e, "", undefined, usedId));
  const [picked, setPickedCode] = useState<EnvelopeChoice | null>(null); // 고르기 전에는 저장된 오브제(없으면 기본 마일로)
  const saved = letter?.envelopeDesign;
  const choice: EnvelopeChoice =
    picked ?? (saved === PHOTO_DESIGN && letter?.envelopeImageUrl ? PHOTO_DESIGN : findObject(saved)?.code ?? DEFAULT_OBJECT);
  // B2 에 보여 주고 저장할 값: 예전 오브제(봉투 등) · 사진 스티커로 저장된 초안이면 고르기에는 없으니 기본 마일로로 보여요(#102)
  const pickChoice = MILO_OUTFITS.some((o) => o.code === choice) ? choice : DEFAULT_OBJECT;
  const [region, setRegion] = useState<string | null>(null); // 고르기 전에는 저장된 출발 지역
  const regionCode = region ?? letter?.departureSigunguCode ?? null;

  // 에러 처리: 어느 단계든 fail 하나로 (shared/api/letter-errors.ts)
  const snap = useRef({ senderNickname: nickname as string | null, content, envelopeDesign: null as string | null, sigunguCode: regionCode }); // 복구가 읽는 최신 화면 값
  useEffect(() => {
    snap.current = {
      senderNickname: nickname || null,
      content,
      envelopeDesign: choice === PHOTO_DESIGN ? null : picked ?? (saved ? choice : null), // 스티커 파일은 못 옮겨요
      sigunguCode: regionCode,
    };
  });
  const recoverRef = useRef<ReturnType<typeof createLetterRecovery>>(null);
  const untilOpen = useUntilOpen(); // 쓰는 중에 12/25 0시가 되면 닫힘 안내 (이미 보낸 사람은 C04 그대로)
  const [failedClosed, setFailedClosed] = useState(false); // 어느 단계의 409 MAILBOX_CLOSED
  const closedNow = failedClosed || (untilOpen === 0 && letter?.status !== "SEALED");
  const endClosed = () => setFailedClosed(true);
  const [failedWrote, setFailedWrote] = useState(false); // 쓰는 사이 다른 창에서 먼저 보냈을 때 (전달의 409 ALREADY_WROTE)
  const [wroteLeft, setWroteLeft] = useState(false); // 「이미 보냈어요」 시트를 닫고 나가는 중
  useEffect(() => () => setWroteLeft(false), []); // 떠난 화면은 상태가 남은 채 숨겨져요(cacheComponents). 다시 들어오면 시트가 또 나오게 되돌려요
  // 본문이 저장 전이거나 저장에 실패했어요
  const unsaved = letter?.status === "DRAFT" && (autosave.status === "error" || content !== (letter.content ?? ""));
  // 첫 단계에서 휴대폰 뒤로 가기를 눌러도 「←」처럼 먼저 물어요 (다른 단계에서는 이전 단계로만 가서 안 막아요)
  useBackToClose(unsaved && step === "object" && !closedNow && !leaveOpen && !leaving, () => setLeaveOpen(true));
  useEffect(() => {
    if (!closedNow) return;
    show("받는 시간이 끝났어요");
    const t = setTimeout(() => router.replace(`/c/${encodeURIComponent(mapId)}`), 1200); // 토스트를 읽을 시간
    return () => clearTimeout(t);
  }, [closedNow, mapId, router, show]);
  /**
   * retry: 복구한 새 초안으로 같은 동작을 한 번 다시 해요. "again" 은 되돌릴 수 없는 동작(봉인)이라 사용자가 다시 누르게 해요
   * fallback 이 빈 문자열이면 알리지 않아요(백그라운드 자동 저장)
   */
  const fail = (e: unknown, fallback: string, retry?: ((letterId: number) => void) | "again", usedId?: number) => {
    if (isApiError(e, "MAILBOX_OWNER_CANNOT_WRITE")) return router.replace("/map");
    const kind = letterErrorKind(e);
    if (kind === "closed") return endClosed();
    if (kind === "wrote") return setFailedWrote(true);
    if (kind === "sealed") {
      qc.setQueryData<Letter>(queryKeys.letterDraft(mapId), (old) => old && { ...old, status: "SEALED" });
      void qc.invalidateQueries({ queryKey: queryKeys.milemap(mapId) });
      go("sent", true); // C04
      return;
    }
    if (kind !== "lost") return fallback ? show(fallback) : undefined;
    // 실패한 요청이 이전 초안(이미 복구돼 바뀜)으로 보낸 거면, 또 복구해서 새 초안을 버리지 않아요
    const cur = qc.getQueryData<Letter>(queryKeys.letterDraft(mapId))?.letterId;
    if (usedId !== undefined && cur !== undefined && usedId !== cur) {
      if (typeof retry === "function") retry(cur); // 이미 새 초안이에요. 사용자가 다시 안 눌러도 같은 동작을 이어 해요
      return;
    }
    const before = qc.getQueryData<Letter>(queryKeys.letterDraft(mapId));
    const lost = [before?.photo && "사진", before?.envelopeDesign === PHOTO_DESIGN && "사진 스티커", before?.characterFaceUrl && "얼굴 사진"].filter(Boolean);
    const wanted = snap.current.senderNickname; // 새 초안에 옮겨 담는 이름. 서버가 못 받으면 새 이름이라 알려요
    recoverRef.current ??= createLetterRecovery(qc, mapId, () => snap.current);
    recoverRef.current().then(
      (fresh) => {
        setPickedCode((p) => (p === PHOTO_DESIGN ? null : p)); // 새 초안에는 스티커가 없어요
        setMovedLayout(null);
        setNickEdited(null);
        const nameNote = fresh.senderNickname !== wanted ? ` 이름이 ${fresh.senderNickname}(으)로 바뀌었어요.` : "";
        const photoNote = lost.length ? ` ${lost.join("과 ")}${lost.at(-1) === "사진" ? "은" : "는"} 다시 붙여 주세요` : "";
        show(`이어 쓸 수 있게 다시 연결했어요.${nameNote}${photoNote}${retry === "again" ? " 한 번 더 눌러 주세요" : ""}`);
        if (typeof retry === "function") retry(fresh.letterId);
      },
      (e2) => fail2(e2, fallback),
    );
  };
  // 복구 도중 실패: 닫힘 · 주인은 그대로 처리하고, 그 밖에는 안내만 해요(다시 복구하지 않아요 = 무한 반복 없음)
  const fail2 = (e: unknown, fallback: string) => {
    if (isApiError(e, "MAILBOX_OWNER_CANNOT_WRITE")) return router.replace("/map");
    if (letterErrorKind(e) === "closed") return endClosed();
    if (fallback) show(fallback);
  };
  useEffect(() => { failRef.current = fail; });

  // A03-b 내 사진 스티커: 고르면 사진을 바로 읽기 시작하고(인코더), 사용자가 주인공을 누르면 그 자리 후보로 만들어요(S02 → S03).
  // 배경이 이미 투명한 사진은 누르기 없이 바로 만들어요. 주인공이 없으면 S03-f
  const saveSticker = useSaveSticker(mapId);
  const [sticker, setSticker] = useState<StickerState | null>(null);
  const stickerBlob = useRef<Blob | null>(null);
  const stickerBlobs = useRef<Blob[]>([]); // 후보별 스티커. 고른 것이 stickerBlob
  const stickerRun = useRef(0); // 「취소」 · 다른 사진을 고르면 앞의 만들기 결과는 버려요
  const prepared = useRef<{ photoUrl: string; photo: PreparedPhoto; segmenter: ReturnType<typeof createSegmenter> } | null>(null);
  const urls = useRef<string[]>([]); // 화면에 띄운 사진 · 스티커 주소. 바꿀 때 메모리에서 놓아줘요
  const showUrl = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    return url;
  };
  const releaseSticker = () => {
    stickerRun.current++;
    prepared.current?.segmenter.close();
    prepared.current = null;
    stickerBlob.current = null;
    stickerBlobs.current = [];
    urls.current.forEach((url) => URL.revokeObjectURL(url));
    urls.current = [];
  };
  useEffect(() => step === "sticker" ? releaseSticker : undefined, [step]);
  const stickerFailed = (run: number) => (e: unknown) => {
    if (run !== stickerRun.current) return;
    if (e instanceof NoSubjectError) {
      releaseSticker();
      return setSticker({ kind: "failed" });
    }
    cancelSticker(); // 열 수 없는 사진 · 준비 실패는 A03 으로 돌아가서 알려요
    show(
      e instanceof SegmenterLoadError ? "인터넷 연결을 확인하고 다시 골라 주세요"
        : e instanceof ImageReadError ? "이 사진은 열 수 없어요. 다른 사진을 골라 주세요"
          : e instanceof StickerTimeoutError ? "너무 오래 걸려요. 다른 사진을 고르거나 기본 스티커를 써 주세요"
          : "스티커를 만들지 못했어요. 다른 사진을 골라 주세요",
    );
  };
  const showStickers = (run: number, blobs: Blob[], picked: number) => {
    if (run !== stickerRun.current) return;
    stickerBlobs.current = blobs;
    stickerBlob.current = blobs[picked];
    setSticker({ kind: "done", options: blobs.map(showUrl), picked, canRetap: prepared.current !== null });
  };
  const startSticker = (file: File) => {
    releaseSticker();
    const run = stickerRun.current;
    const photoUrl = showUrl(file);
    setSticker({ kind: "making", photoUrl });
    const photo = within(preparePhoto(file), 30_000);
    go("sticker", step === "sticker");
    photo.then((p) => {
      if (run !== stickerRun.current) return;
      if (p.transparent) { // 이미 딴 사진(아이폰 꾹 누르기 등): 누를 것 없이 테두리만
        return within(stickerFromCutout(p), 30_000).then((blob) => showStickers(run, [blob], 0));
      }
      const segmenter = createSegmenter(p.photo);
      prepared.current = { photoUrl, photo: p, segmenter };
      setSticker({ kind: "tap", photoUrl, ready: false });
      // 누르기 전에 실패하면(모델을 못 받음 등) 바로 알려요. 이미 눌렀다면 누른 쪽(tapSticker)이 알려요
      return within(segmenter.ready, 30_000).then(() => {
        if (run === stickerRun.current) setSticker((s) => (s?.kind === "tap" ? { ...s, ready: true } : s));
      });
    }).catch(stickerFailed(run));
  };
  const saveFace = useCharacterFace(mapId);
  const [savingFace, setSavingFace] = useState(false);
  const faceBusy = useRef(false);
  const [face, setFace] = useState<FacePhoto | null>(null);
  const [faceVersion, setFaceVersion] = useState(0);
  const faceRun = useRef(0);
  const faceUrl = letter?.characterFaceUrl;
  const [savedFace, setSavedFace] = useState<{ url: string; texture: FaceTexture } | null>(null);
  const faceRefresh = useRef<string | null>(null);
  useEffect(() => {
    if (!faceUrl) return;
    let current = true;
    void loadFaceTexture(faceUrl).then(
      (texture) => { if (current) setSavedFace({ url: faceUrl, texture }); },
      () => {
        const path = faceUrl.split("?")[0];
        if (current && /^https?:/.test(faceUrl) && faceRefresh.current !== path) {
          faceRefresh.current = path;
          void refreshDraftImages();
        }
      },
    );
    return () => { current = false; };
  }, [faceUrl, refreshDraftImages]);
  const startFace = (file: File) => {
    const run = ++faceRun.current;
    loadFacePhoto(file).then((f) => {
      if (!alive.current || run !== faceRun.current) return;
      setFace(f);
      setFaceVersion((v) => v + 1);
      go("face", step === "face");
    }, () => { if (run === faceRun.current) show("이 사진은 열 수 없어요. 다른 사진을 골라 주세요"); });
  };
  const changeFace = async (letterId: number, next: FacePhoto | null) => {
    if (faceBusy.current) return;
    faceBusy.current = true;
    faceRun.current++;
    setSavingFace(true);
    try {
      const png = next ? await encodeFace(next) : null;
      await saveFace.mutateAsync({ letterId, face: png });
      if (next && window.history.state?.writeStep === "face") stepBack();
    } catch (e) {
      fail(e, "얼굴을 저장하지 못했어요. 다시 눌러 주세요", undefined, letterId);
    } finally {
      faceBusy.current = false;
      setSavingFace(false);
    }
  };
  const cropFace = (crop: FaceCrop) => {
    if (!face || faceBusy.current) return;
    const next = { ...face, crop };
    drawFace(next);
    setFace(next);
    setFaceVersion((v) => v + 1);
  };
  // 옷은 바로 선택해요. 사진은 얼굴 맞추기로 가요(사진 스티커 StickerStep 은 #102 부터 입구 없이 남아 있어요)
  const setPicked = (selection: EnvelopeChoice | File) => {
    trackObject(typeof selection === "string" ? "outfit" : "face_pick");
    if (typeof selection === "string") setPickedCode(selection);
    else startFace(selection);
  };

  // 후보 순서와 무관하게 다듬은 뒤 남은 면적이 가장 큰 스티커를 먼저 보여 줘요.
  const tapSticker = (x: number, y: number) => {
    const ready = prepared.current;
    if (!ready) return;
    const run = ++stickerRun.current;
    setSticker({ kind: "making", photoUrl: ready.photoUrl });
    within((async () => {
      const masks = await ready.segmenter.candidatesAt(x, y);
      const blobs: Blob[] = [];
      let largest = 0;
      let picked = 0;
      for (const mask of masks) {
        if (run !== stickerRun.current) return;
        try {
          const { blob, cover } = await stickerFromMask(ready.photo, mask);
          if (cover > largest) {
            picked = blobs.length;
            largest = cover;
          }
          blobs.push(blob);
        } catch (e) {
          if (!(e instanceof NoSubjectError)) throw e;
        }
      }
      if (!blobs.length) throw new NoSubjectError();
      return { blobs, picked };
    })(), 30_000).then((result) => {
      if (result) showStickers(run, result.blobs, result.picked);
    }, stickerFailed(run));
  };
  const retapSticker = () => {
    const ready = prepared.current;
    if (!ready) return;
    stickerRun.current++;
    stickerBlobs.current = [];
    stickerBlob.current = null;
    // 첫 주소는 다시 누를 원본 사진이고 나머지는 이전 후보예요.
    for (const url of urls.current.splice(1)) URL.revokeObjectURL(url);
    setSticker({ kind: "tap", photoUrl: ready.photoUrl, ready: true });
  };
  const cancelSticker = () => {
    releaseSticker();
    setSticker(null);
    if (window.history.state?.writeStep === "sticker") stepBack(); // 단계 이동은 popstate 에서
    else setStep("object");
  };

  // 뒤로 · 앞으로 키: history 에 적어 둔 단계로 (없으면 오브제 담기). 다른 화면으로 가는 거면 Next 가 처리해요
  useEffect(() => {
    alive.current = true;
    const path = window.location.pathname;
    // 새로고침 · 사진 고르러 갤러리에 다녀와 페이지가 다시 열린 경우(안드로이드 · 인앱): history 에 적어 둔 단계로 다시 열어요
    // 글 · 닉네임 · 오브제 · 위치는 서버 초안에 있어서 그대로 이어져요. 스티커 만들기는 사진 · 작업이 메모리에만 있어 오브제로 돌려요
    const here = window.history.state;
    const saved: Step | undefined = here?.writeStep;
    if (saved && saved !== "object" && saved !== "sent") { // sent 는 봉인된 초안이 알아서 C04 로 열어요
      const restored: Step = saved === "sticker" || saved === "face" ? "object" : saved;
      if (restored !== saved) window.history.replaceState({ ...here, writeStep: restored }, "");
      setStep(restored); // eslint-disable-line react-hooks/set-state-in-effect -- 처음 한 번, 저장된 단계 복원
    }
    const onPop = (e: PopStateEvent) => {
      if (window.location.pathname !== path) return;
      const next: Step = e.state?.writeStep ?? "object";
      faceRun.current++;
      if (sealedRef.current && next !== "sent") { // 봉인 뒤 뒤로 = 쓰던 단계들을 건너뛰고 마일맵으로 (이 화면의 칸 + 1)
        window.history.go(-((e.state?.writeDepth ?? 0) + 1));
        return;
      }
      if (next === "object") { stickerRun.current++; setSticker(null); } // 스티커 만들기에서 뒤로 = 취소
      setStep(next);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      alive.current = false;
      window.removeEventListener("popstate", onPop);
    };
  }, []);
  const stepBack = () => window.history.back();

  const error = draft.error ?? map.error;
  const closed = isApiError(error, "MAILBOX_CLOSED");
  const ownerBlocked = isOwner || isApiError(error, "MAILBOX_OWNER_CANNOT_WRITE");
  useEffect(() => {
    if (ownerBlocked) router.replace("/map");
    else if (closed) router.replace(`/c/${encodeURIComponent(mapId)}`);
  }, [ownerBlocked, closed, mapId, router]);
  const stageShown = hasDraft && Boolean(map.data) && !error && !ownerBlocked && !closedNow; // 단계 화면이 실제로 보여요
  useEffect(() => {
    if (!stageShown || step === "sent" || seenSteps.current.has(step)) return;
    if ((window.history.state?.writeStep ?? "object") !== step) return; // 새로고침 뒤 단계 복원 전. 복원되면 다시 불려요
    seenSteps.current.add(step);
    track("letter_step", { step }); // 단계마다 처음 열렸을 때 한 번 (뒤로 갔다 와도 다시 세지 않아요)
  }, [stageShown, step]);

  if (isApiError(error, "MAILBOX_NOT_FOUND") || (isApiError(error) && error.status === 404)) notFound();

  const back = () => (window.history.length > 1 ? router.back() : router.replace(`/c/${encodeURIComponent(mapId)}`));

  const wrote = failedWrote || isApiError(error, "ALREADY_WROTE");
  if (error && !wrote && !closed && !ownerBlocked) {
    return (
      <ScreenLayout
        top={<TopBar onBack={back} />}
        title={<ScreenTitle sub="잠시 뒤 다시 열어 주세요">{letterDraftErrorMessage(error)}</ScreenTitle>}
        cta={<Button onClick={() => { void map.refetch(); void draft.refetch(); }}>다시 불러오기</Button>}
      />
    );
  }
  if (closedNow) return <ScreenLayout top={<TopBar onBack={back} />} cta={toast} />;

  // B2 ~ B6: 3D 무대 하나 위에 단계 화면. 무대는 매번 같은 자리(맨 바깥)에 있어서 단계가 바뀌어도 새로 만들지 않아요
  const milo = MILO_OUTFITS.find((o) => o.code === pickChoice) ?? MILO_OUTFITS[0];
  const displayedFace = step === "face" ? face : savedFace && savedFace.url === faceUrl ? savedFace.texture : null;
  const onStage = (screen: ReactNode) => (
    <MiloStage outfit={milo.outfit} face={displayedFace} faceVersion={faceVersion} shot={SHOT[step === "sent" || flying ? "seal" : step]}>{screen}</MiloStage>
  );

  if (wrote) { // 불러오는 동안 보던 마일로 무대 위에 시트만 올려요
    const leave = (go: () => void) => { setWroteLeft(true); afterOverlayClose(go); };
    const toIsland = () => leave(() => router.replace(`/c/${encodeURIComponent(mapId)}`));
    return onStage(
      <>
        <ScreenLayout theme="stage" />
        <div>{/* 무대 바로 아래에 두면 MiloStage 의 position: relative 가 시트의 fixed 를 덮어 화면 밖에 그려져요 */}
          <BottomSheet open={!wroteLeft} onClose={toIsland} label="이미 편지를 보냈어요">
            <SheetHead
              title={map.data ? `${map.data.name}님에게\n이미 편지를 보냈어요!` : "이미 편지를 보냈어요!"}
              description={"한 섬에는 한 통만 보낼 수 있어요.\n편지는 25일 0시에 열려요"}
            />
            <SheetActions stack>
              <Button onClick={toIsland}>섬 둘러보기</Button>
              <Button variant="text" onClick={() => leave(() => router.replace(me.data?.milemapId ? "/map" : "/start"))}>{me.data?.milemapId ? "내 마일섬 보기" : "나도 받아 보기"}</Button>
            </SheetActions>
          </BottomSheet>
        </div>
      </>,
    );
  }
  if (!letter || !map.data || ownerBlocked || closed) return onStage(<ScreenLayout theme="stage" top={<TopBar onBack={back} />} />);

  if ((step === "sent" || letter.status === "SEALED") && !flying) {
    // C04 전송 완료. 봉인한 편지는 다시 고칠 수 없어서 「닫기」는 친구 마일섬으로
    // 친구 화면 pins 에는 내 편지 표시가 없어서, 닉네임 · 출발 지역이 같은 핀 하나를 내 요정으로 보고 섬에서 그리로 다가가요
    // 내 편지는 아직 가는 중이지만 B7 에서는 섬에 세워 둬요(mineIndex)
    const pins = map.data.pins;
    const mineAt = pins.findLastIndex((p) => p.senderNickname === letter.senderNickname && p.departureSigunguCode === letter.departureSigunguCode);
    const sentPin = sentFocus === undefined ? (sentArrived && mineAt >= 0 ? mineAt : null) : sentFocus;
    return (
      <SentStep
        mapName={map.data.name}
        map={<MapScene data={map.data} focusPin={sentPin} onFocusChange={setSentFocus} mineIndex={mineAt >= 0 ? mineAt : null} focusFace={sentPin === mineAt ? displayedFace : null} />} // 주소(5분)가 만료돼도 보이게 이미 불러온 얼굴을 넘겨요
        onClose={() => router.replace(`/c/${encodeURIComponent(mapId)}`)}
        onMakeMine={() => router.push(me.data?.milemapId ? "/map" : "/start")} // 이미 마일섬이 있으면 새로 만들지 않고 내 마일섬으로
        onOneOnOne={() => setOneOnOneOpen(true)}
      >
        <OneOnOneDialog open={oneOnOneOpen} onClose={() => setOneOnOneOpen(false)} />
        {toast}
      </SentStep>
    );
  }

  if (step === "location") {
    return onStage(
      <LetterLocationStep
        code={regionCode}
        onCodeChange={setRegion}
        onBack={() => { if (!saveLocation.isPending) stepBack(); }} // 저장 중에는 막아요. 끝나면 편지 쓰기로 넘어가서 화면이 튀어요
        onLocateFail={() => show("위치를 못 찾았어요. 직접 골라 주세요")}
        onNext={() => {
          if (saveLocation.isPending) return;
          if (!regionCode) return show("지역을 골라 주세요");
          const save = (letterId: number, retry: boolean) => saveLocation.mutate(
            { letterId, code: regionCode },
            {
              onSuccess: () => go("compose"),
              onError: (e) => fail(
                e,
                isApiError(e, "INVALID_REGION") ? "지역을 다시 골라 주세요" : "저장하지 못했어요. 다시 눌러 주세요",
                retry ? (id) => save(id, false) : undefined,
                letterId,
              ),
            },
          );
          save(letter.letterId, true);
        }}
        saving={saveLocation.isPending}
        toast={toast}
      />,
    );
  }

  if (step === "seal" || flying) {
    return onStage(
      <SealStep
        nickname={letter.senderNickname}
        onBack={() => { if (!seal.isPending) stepBack(); }}
        onSeal={() => new Promise<void>((resolve, reject) => {
          if (faceBusy.current) return reject(new Error("얼굴 사진을 저장하는 중"));
          if (sealing.current) return reject(new Error("이미 보내는 중"));
          sealing.current = true;
          setFlying(true); // 봉인이 끝나도 봉투가 마일로에게 닿을 때까지 이 화면에 머물러요
          track("letter_seal_action", { action: "submit" });
          seal.mutate(letter.letterId, {
            onSuccess: (sealResult) => {
              navigator.vibrate?.(30); // 지원하는 기기만 (iOS 는 없어요)
              track("letter_sent", { sticker_count: letter.envelopeImageUrl ? 1 : 0, has_photo: Boolean(letter.photo), seal_result: sealResult });
              resolve();
            },
            onError: (e) => {
              track("letter_seal_action", { action: "error" });
              setFlying(false);
              reject(e);
              fail(e, sealErrorMessage(e), "again", letter.letterId); // 전달은 되돌릴 수 없어서 복구 뒤에 다시 누르게 해요
            },
            onSettled: () => { sealing.current = false; },
          });
        })}
        onSent={() => setTimeout(() => {
          if (!alive.current) return;
          setFlying(false);
          go("sent", true); // C04. replace 라서 뒤로 가도 전달 · 위치 단계로 돌아오지 않아요
        }, SENT_PAUSE_MS)}
        onEarlyRelease={() => {
          if (releasedEarly.current) return;
          releasedEarly.current = true;
          track("letter_seal_action", { action: "early_release" });
        }}
        sealing={seal.isPending || flying || savingFace}
        toast={toast}
      />,
    );
  }

  if (step === "face" && face) {
    return onStage(
      <FaceStep
        face={face}
        version={faceVersion}
        onCrop={cropFace}
        onRepick={startFace}
        onDone={() => { void changeFace(letter.letterId, face); }}
        onBack={() => { if (!faceBusy.current) stepBack(); }}
        saving={savingFace}
        toast={toast}
      />,
    );
  }

  if (step === "sticker" && sticker) {
    // 올리는 중에는 「뒤로」 · 「다른 사진 고르기」를 막아요. 업로드는 중간에 멈출 수 없어서, 끝나면 닉네임 단계로 넘어가요
    const saving = saveSticker.isPending;
    return (
      <StickerStep
        state={sticker}
        onBack={() => { if (!saving) cancelSticker(); }}
        onRepick={(file) => { if (!saving) startSticker(file); }}
        onTap={tapSticker}
        onPick={(i) => {
          if (saving || sticker.kind !== "done" || !stickerBlobs.current[i]) return;
          stickerBlob.current = stickerBlobs.current[i];
          setSticker({ ...sticker, picked: i });
        }}
        onRetap={() => { if (!saving) retapSticker(); }}
        onSave={() => {
          if (sticker.kind !== "done" || saveSticker.isPending || !stickerBlob.current) return;
          const blob = stickerBlob.current;
          const save = (letterId: number, retry: boolean) => saveSticker.mutate(
            { letterId, sticker: blob },
            {
              onSuccess: () => { setPicked(PHOTO_DESIGN); go("nickname", true); }, // 스티커 단계로는 되돌아오지 않아요
              onError: (e) => fail(
                e,
                isApiError(e, "NETWORK_ERROR") ? "인터넷 연결을 확인해 주세요" : "스티커를 올리지 못했어요. 다시 눌러 주세요",
                retry ? (id) => save(id, false) : undefined,
                letterId,
              ),
            },
          );
          save(letter.letterId, true);
        }}
        onUseDefault={() => { cancelSticker(); setPicked(DEFAULT_OBJECT); }}
        saving={saving}
        toast={toast}
      />
    );
  }

  // 저장 안 된 글이 있으면 나가기 전에 물어요(나가도 마지막으로 한 번 더 보내 봐요)
  const leave = () => {
    if (unsaved) setLeaveOpen(true);
    else back();
  };
  const leaveDialog = (
    <Dialog open={leaveOpen} onClose={() => setLeaveOpen(false)} title="작성 중인 글이 저장되지 않았어요" description="나갈까요?">
      <SheetActions>
        <Button variant="neutral" onClick={() => setLeaveOpen(false)}>계속 쓸게요</Button>
        <Button onClick={() => { setLeaving(true); setLeaveOpen(false); afterOverlayClose(back); }}>나갈게요</Button>
      </SheetActions>
    </Dialog>
  );

  if (step === "compose") {
    const onDone = async () => {
      if (!content.trim()) return show("편지 내용을 적어 주세요");
      if (photo.attach.isPending) return show("사진을 올리는 중이에요. 잠시만 기다려 주세요");
      if (busy.current) return;
      busy.current = true;
      try {
        await autosave.flush(); // 마지막 글자까지 저장한 뒤 넘어가요
        go("seal");
      } catch (e) {
        fail(e, "저장하지 못했어요. 다시 눌러 주세요", () => go("seal"), letter.letterId); // 복구하면 본문도 새 초안에 옮겨 담아서 바로 넘어가요
      } finally {
        busy.current = false;
      }
    };
    return onStage(
      <LetterComposeStep
        to={map.data.name}
        nickname={letter.senderNickname}
        paper={letterPaper(letter.envelopeDesign)}
        region={letter.departureSigunguCode ? regionLabel(letter.departureSigunguCode) || null : null}
        content={content}
        onContentChange={setEdited}
        photo={
          <LetterPhoto
            url={photoUrl}
            layout={layout}
            onLayoutChange={setMovedLayout}
            onExpired={() => void refreshDraftImages()}
            onPick={(file) => {
              if (photo.attach.isPending) return;
              const attach = (letterId: number, retry: boolean) => photo.attach.mutate(
                { letterId, file },
                {
                  onSuccess: () => setMovedLayout(null),
                  onError: (e) => fail(e, letterPhotoErrorMessage(e), retry ? (id) => attach(id, false) : undefined, letterId),
                },
              );
              attach(letter.letterId, true);
            }}
            onRemove={() => {
              if (photo.remove.isPending) return;
              photo.remove.mutate(letter.letterId, {
                onSuccess: () => setMovedLayout(null),
                onError: (e) => fail(e, "사진을 빼지 못했어요. 다시 눌러 주세요", undefined, letter.letterId), // 복구한 새 초안에는 사진이 없어서 다시 지우지 않아요
              });
            }}
            uploading={photo.attach.isPending}
            removing={photo.remove.isPending}
          />
        }
        notice={`편지는 암호화해서 보관하고, 12월 25일에 ${map.data.name}만 열어 볼 수 있어요`}
        onBack={stepBack} // 위치 단계로. 자동 저장은 이 화면 밖에서도 이어져요
        onDone={onDone}
        doneBlocked={!content.trim()}
        saveStatus={autosave.status}
        onRetrySave={() => void autosave.retry()}
        toast={toast}
      />,
    );
  }

  if (step === "nickname") {
    // 이름이 바뀌었으면 저장하고, 그대로면 요청 없이 위치로 넘어가요
    const trimmed = nickname.trim();
    return onStage(
      <NicknameStep
        to={map.data.name}
        nickname={nickname}
        onNicknameChange={(v) => setNickEdited(cleanNickname(v))}
        onRandom={() => {
          if (reroll.isPending || saveNickname.isPending || sealing.current) return; // 봉인 중 · 봉인 뒤에는 서버가 막지 않아서 여기서 막아요
          reroll.mutate(letter.letterId, {
            onSuccess: () => setNickEdited(null), // 뽑은 이름(서버 값)으로
            onError: (e) => fail(e, "이름을 뽑지 못했어요. 다시 눌러 주세요", undefined, letter.letterId),
          });
        }}
        randomizing={reroll.isPending}
        onNext={() => {
          if (saveNickname.isPending || reroll.isPending) return;
          if (!trimmed) return show("닉네임을 적어 주세요");
          if (trimmed === letter.senderNickname) return go("location");
          const save = (letterId: number, retry: boolean) => saveNickname.mutate(
            { letterId, nickname: trimmed },
            {
              onSuccess: () => { setNickEdited(null); go("location"); },
              onError: (e) => fail(
                e,
                nicknameErrorMessage(e) ?? "저장하지 못했어요. 다시 눌러 주세요",
                retry ? (id) => save(id, false) : undefined,
                letterId,
              ),
            },
          );
          save(letter.letterId, true);
        }}
        onBack={stepBack}
        saving={saveNickname.isPending}
        toast={toast}
      />,
    );
  }

  // 첫 단계: B2 오브제 담기. 나가기 전에 저장 안 된 글이 있으면 물어요
  return onStage(
    <>
      <ObjectPickStep
        selected={pickChoice}
        onSelect={setPicked}
        hasFace={Boolean(faceUrl)}
        onRemoveFace={() => { void changeFace(letter.letterId, null); }}
        onBack={leave}
        onDone={() => {
          if (saveObject.isPending || faceBusy.current) return;
          faceRun.current++;
          trackObject("continue");
          const save = (letterId: number, retry: boolean) => saveObject.mutate(
            { letterId, code: pickChoice },
            {
              onSuccess: () => go("nickname"),
              onError: (e) => {
                trackObject("save_error");
                fail(e, "저장하지 못했어요. 다시 눌러 주세요", retry ? (id) => save(id, false) : undefined, letterId);
              },
            },
          );
          save(letter.letterId, true);
        }}
        saving={saveObject.isPending || savingFace}
        toast={toast}
      />
      <div>{leaveDialog}</div>{/* 위 시트와 같은 이유로 한 번 감싸요 */}
    </>,
  );
}
