"use client";

import { notFound, useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMileMap, useRefreshMileMaps } from "@/entities/christmas-map/api";
import { normalizeLayout } from "@/entities/letter/lib/photo-layout";
import type { PhotoLayout } from "@/entities/letter/model";
import { useMe } from "@/entities/user/api";
import { useAutosaveLetter } from "@/features/map-letter/api/use-autosave-letter";
import { letterDraftErrorMessage, useLetterDraft, useRefreshDraftImages, useRerollNickname } from "@/features/map-letter/api/use-letter-draft";
import { letterPhotoErrorMessage, useLetterPhoto } from "@/features/map-letter/api/use-letter-photo";
import { useSaveLocation } from "@/features/map-letter/api/use-save-location";
import { useSaveObject } from "@/features/map-letter/api/use-save-object";
import { sealErrorMessage, useSealLetter } from "@/features/map-letter/api/use-seal-letter";
import { useSaveSticker } from "@/features/map-letter/api/use-save-sticker";
import { makeSticker, NoSubjectError } from "@/features/map-letter/lib/make-sticker";
import { ImageReadError } from "@/features/map-letter/lib/resize-image";
import { SegmenterLoadError } from "@/features/map-letter/lib/segment-subject";
import { LetterComposeStep } from "@/features/map-letter/ui/LetterComposeStep";
import { LetterLocationStep } from "@/features/map-letter/ui/LetterLocationStep";
import { LetterPhoto } from "@/features/map-letter/ui/LetterPhoto";
import { ObjectPickStep } from "@/features/map-letter/ui/ObjectPickStep";
import { SealStep } from "@/features/map-letter/ui/SealStep";
import { OneOnOneDialog, SentStep } from "@/features/map-letter/ui/SentStep";
import { StickerStep, type StickerState } from "@/features/map-letter/ui/StickerStep";
import { DEFAULT_OBJECT, PHOTO_DESIGN, envelopeArt, findObject, type EnvelopeChoice } from "@/seasons/christmas/objects";
import { isApiError } from "@/shared/api/http";
import { Button, ScreenLayout, ScreenTitle, TopBar, useToast } from "@/shared/ui";

type Step = "compose" | "object" | "sticker" | "location" | "seal" | "sent";

/**
 * /c/[mapId]/write = 방문자 편지 남기기. C02 편지 쓰기 → A03 오브제 (→ A03-b 사진 스티커) → A07 출발 위치 → A08 봉인 → C04 (→ C04-b)
 * 단계는 이 컴포넌트 상태예요. 본문 · 사진 위치는 서버에 자동 저장돼서 다시 들어와도 이어 써요.
 * - 주인이 자기 마일맵에 쓰려 하면(isOwner · 403 MAILBOX_OWNER_CANNOT_WRITE) /map 으로
 * - 12/25 0시가 지나 닫혔으면(409 MAILBOX_CLOSED) 친구 마일맵(C01)으로. 거기서 닫힘 안내를 보여요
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
  const refreshMaps = useRefreshMileMaps();
  const reroll = useRerollNickname(mapId);
  const photo = useLetterPhoto(mapId);
  const saveObject = useSaveObject(mapId);
  const saveLocation = useSaveLocation(mapId);
  const seal = useSealLetter(mapId);
  const sealing = useRef(false); // 봉인은 딱 한 번: 빠른 두 번 누름도 막아요
  const { toast, show } = useToast();
  const busy = useRef(false); // isPending 은 다음 렌더에야 바뀌어서, 빠른 두 번 누름은 ref 로 막아요
  const [step, setStep] = useState<Step>("compose");
  const [oneOnOneOpen, setOneOnOneOpen] = useState(false); // C04-b 1:1 안내 팝업
  const [edited, setEdited] = useState<string | null>(null); // 손대기 전에는 서버 본문(이어 쓰기)
  const letter = draft.data;
  const content = edited ?? letter?.content ?? "";
  const [movedLayout, setMovedLayout] = useState<PhotoLayout | null>(null); // 끌기 · 확대 전에는 서버 값
  const photoUrl = letter?.photo?.url ?? null;
  const layout = movedLayout ?? normalizeLayout(letter?.photo?.layout);
  const autosave = useAutosaveLetter(mapId, letter, { content, photoLayout: photoUrl ? layout : null });
  const [picked, setPicked] = useState<EnvelopeChoice | null>(null); // 고르기 전에는 저장된 오브제(없으면 기본 봉투)
  const saved = letter?.envelopeDesign;
  const choice: EnvelopeChoice =
    picked ?? (saved === PHOTO_DESIGN && letter?.envelopeImageUrl ? PHOTO_DESIGN : findObject(saved)?.code ?? DEFAULT_OBJECT);
  const [region, setRegion] = useState<string | null>(null); // 고르기 전에는 저장된 출발 지역
  const regionCode = region ?? letter?.departureSigunguCode ?? null;

  // A03-b 내 사진 스티커: 고르면 바로 만들기 시작(S02). 다 만들면 S03, 주인공이 없으면 S03-f
  const saveSticker = useSaveSticker(mapId);
  const [sticker, setSticker] = useState<StickerState | null>(null);
  const stickerBlob = useRef<Blob | null>(null);
  const stickerRun = useRef(0); // 「취소」 · 다른 사진을 고르면 앞의 만들기 결과는 버려요
  const urls = useRef<string[]>([]); // 화면에 띄운 사진 · 스티커 주소. 바꿀 때 메모리에서 놓아줘요
  const showUrl = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    return url;
  };
  const releaseUrls = () => {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current = [];
  };
  useEffect(() => releaseUrls, []);
  const startSticker = (file: File) => {
    const run = ++stickerRun.current;
    releaseUrls();
    stickerBlob.current = null;
    setSticker({ kind: "making", photoUrl: showUrl(file) });
    setStep("sticker");
    makeSticker(file).then(
      (blob) => {
        if (run !== stickerRun.current) return;
        stickerBlob.current = blob;
        setSticker({ kind: "done", stickerUrl: showUrl(blob) });
      },
      (e) => {
        if (run !== stickerRun.current) return;
        if (e instanceof NoSubjectError) return setSticker({ kind: "failed" });
        cancelSticker(); // 열 수 없는 사진 · 준비 실패는 A03 으로 돌아가서 알려요
        show(
          e instanceof SegmenterLoadError ? "인터넷 연결을 확인하고 다시 골라 주세요"
            : e instanceof ImageReadError ? "이 사진은 열 수 없어요. 다른 사진을 골라 주세요"
              : "스티커를 만들지 못했어요. 다른 사진을 골라 주세요",
        );
      },
    );
  };
  const cancelSticker = () => {
    stickerRun.current++;
    stickerBlob.current = null;
    setSticker(null);
    setStep("object");
  };

  const error = draft.error ?? map.error;
  const closed = isApiError(error, "MAILBOX_CLOSED");
  const ownerBlocked = isOwner || isApiError(error, "MAILBOX_OWNER_CANNOT_WRITE");
  useEffect(() => {
    if (ownerBlocked) router.replace("/map");
    else if (closed) router.replace(`/c/${encodeURIComponent(mapId)}`);
  }, [ownerBlocked, closed, mapId, router]);

  if (isApiError(error, "MAILBOX_NOT_FOUND") || (isApiError(error) && error.status === 404)) notFound();

  const back = () => (window.history.length > 1 ? router.back() : router.replace(`/c/${encodeURIComponent(mapId)}`));

  if (error && !closed && !ownerBlocked) {
    return (
      <ScreenLayout
        top={<TopBar onBack={back} />}
        title={<ScreenTitle sub="잠시 뒤 다시 열어 주세요">{letterDraftErrorMessage(error)}</ScreenTitle>}
        cta={<Button onClick={() => { void map.refetch(); void draft.refetch(); }}>다시 불러오기</Button>}
      />
    );
  }
  if (!letter || !map.data || ownerBlocked || closed) return <ScreenLayout top={<TopBar onBack={back} />} />;

  if (step === "location") {
    return (
      <LetterLocationStep
        code={regionCode}
        onCodeChange={setRegion}
        onBack={() => { if (!saveLocation.isPending) setStep("object"); }} // 저장 중에는 막아요. 끝나면 봉인 단계로 넘어가서 화면이 튀어요
        onLocateFail={() => show("위치를 못 찾았어요. 직접 골라 주세요")}
        onNext={() => {
          if (saveLocation.isPending) return;
          if (!regionCode) return show("지역을 골라 주세요");
          saveLocation.mutate(
            { letterId: letter.letterId, code: regionCode },
            {
              onSuccess: () => setStep("seal"),
              onError: (e) => show(
                isApiError(e, "INVALID_REGION") ? "지역을 다시 골라 주세요" : "저장하지 못했어요. 다시 눌러 주세요",
              ),
            },
          );
        }}
        saving={saveLocation.isPending}
        toast={toast}
      />
    );
  }

  if (step === "seal") {
    return (
      <SealStep
        onBack={() => { if (!seal.isPending) setStep("location"); }}
        onSeal={() => {
          if (sealing.current) return;
          sealing.current = true;
          seal.mutate(letter.letterId, {
            onSuccess: () => setStep("sent"),
            onError: (e) => {
              if (isApiError(e, "MAILBOX_CLOSED")) return router.replace(`/c/${encodeURIComponent(mapId)}`);
              show(sealErrorMessage(e));
            },
            onSettled: () => { sealing.current = false; },
          });
        }}
        sealing={seal.isPending}
        toast={toast}
      />
    );
  }

  if (step === "sent" || letter.status === "SEALED") {
    // C04 전송 완료. 봉인한 편지는 다시 고칠 수 없어서 「닫기」는 친구 마일맵으로
    // 지도 조각의 다른 편지: 친구 마일맵 핀에서 내 편지(같은 닉네임 · 출발 지역 하나)를 빼고 앞에서부터
    const others = [...map.data.pins];
    const mineAt = others.findIndex((p) => p.senderNickname === letter.senderNickname && p.departureSigunguCode === letter.departureSigunguCode);
    if (mineAt >= 0) others.splice(mineAt, 1);
    return (
      <SentStep
        mapName={map.data.name}
        mine={{ name: letter.senderNickname, imageUrl: envelopeArt(letter.envelopeDesign, letter.envelopeImageUrl) }}
        others={others.map((p) => ({ name: p.senderNickname, imageUrl: envelopeArt(p.envelopeDesign, p.envelopeImageUrl) }))}
        onImageExpired={() => { refreshMaps(); void refreshDraftImages(); }}
        onClose={() => router.replace(`/c/${encodeURIComponent(mapId)}`)}
        onMakeMine={() => (me.data?.milemapId ? show("이미 마일맵이 있어요") : router.push("/start"))}
        onOneOnOne={() => setOneOnOneOpen(true)}
      >
        <OneOnOneDialog open={oneOnOneOpen} onClose={() => setOneOnOneOpen(false)} />
        {toast}
      </SentStep>
    );
  }


  if (step === "sticker" && sticker) {
    // 올리는 중에는 「뒤로」 · 「다른 사진 고르기」를 막아요. 업로드는 중간에 멈출 수 없어서, 끝나면 위치 단계로 넘어가요
    const saving = saveSticker.isPending;
    return (
      <StickerStep
        state={sticker}
        onBack={() => { if (!saving) cancelSticker(); }}
        onRepick={(file) => { if (!saving) startSticker(file); }}
        onSave={() => {
          if (sticker.kind !== "done" || saveSticker.isPending || !stickerBlob.current) return;
          saveSticker.mutate(
            { letterId: letter.letterId, sticker: stickerBlob.current },
            {
              onSuccess: () => { setPicked(PHOTO_DESIGN); setStep("location"); },
              onError: (e) => show(isApiError(e, "NETWORK_ERROR") ? "인터넷 연결을 확인해 주세요" : "스티커를 올리지 못했어요. 다시 눌러 주세요"),
            },
          );
        }}
        onUseDefault={() => { cancelSticker(); setPicked(DEFAULT_OBJECT); }}
        saving={saving}
        toast={toast}
      />
    );
  }

  if (step === "object" || step === "sticker") {
    return (
      <ObjectPickStep
        selected={choice}
        onSelect={setPicked}
        sticker={letter.envelopeImageUrl}
        onStickerExpired={() => void refreshDraftImages()}
        onPhoto={startSticker}
        onBack={() => setStep("compose")}
        onDone={() => {
          if (saveObject.isPending) return;
          saveObject.mutate(
            { letterId: letter.letterId, code: choice },
            { onSuccess: () => setStep("location"), onError: () => show("저장하지 못했어요. 다시 눌러 주세요") },
          );
        }}
        saving={saveObject.isPending}
        toast={toast}
      />
    );
  }

  const onDone = async () => {
    if (!content.trim()) return show("편지 내용을 적어 주세요");
    if (photo.attach.isPending) return show("사진을 올리는 중이에요. 잠시만 기다려 주세요");
    if (busy.current) return;
    busy.current = true;
    try {
      await autosave.flush(); // 마지막 글자까지 저장한 뒤 넘어가요
      setStep("object");
    } catch {
      show("저장하지 못했어요. 다시 눌러 주세요");
    } finally {
      busy.current = false;
    }
  };

  return (
    <LetterComposeStep
      to={map.data.name}
      nickname={letter.senderNickname}
      content={content}
      onContentChange={setEdited}
      onReroll={() => {
        if (reroll.isPending) return;
        reroll.mutate(letter.letterId, { onError: () => show("이름을 바꾸지 못했어요. 다시 눌러 주세요") });
      }}
      rerolling={reroll.isPending}
      photo={
        <LetterPhoto
          url={photoUrl}
          layout={layout}
          onLayoutChange={setMovedLayout}
          onExpired={() => void refreshDraftImages()}
          onPick={(file) => {
            if (photo.attach.isPending) return;
            photo.attach.mutate(
              { letterId: letter.letterId, file },
              { onSuccess: () => setMovedLayout(null), onError: (e) => show(letterPhotoErrorMessage(e)) },
            );
          }}
          onRemove={() => {
            if (photo.remove.isPending) return;
            photo.remove.mutate(letter.letterId, {
              onSuccess: () => setMovedLayout(null),
              onError: () => show("사진을 빼지 못했어요. 다시 눌러 주세요"),
            });
          }}
          uploading={photo.attach.isPending}
          removing={photo.remove.isPending}
        />
      }
      notice={`편지는 암호화해서 보관하고, 12월 25일에 ${map.data.name}만 열어 볼 수 있어요`}
      onBack={back}
      onDone={onDone}
      doneBlocked={!content.trim()}
      toast={toast}
    />
  );
}
