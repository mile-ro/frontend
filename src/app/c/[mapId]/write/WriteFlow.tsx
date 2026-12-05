"use client";

import { notFound, useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMileMap } from "@/entities/christmas-map/api";
import { normalizeLayout } from "@/entities/letter/lib/photo-layout";
import type { PhotoLayout } from "@/entities/letter/model";
import { useAutosaveLetter } from "@/features/map-letter/api/use-autosave-letter";
import { letterDraftErrorMessage, useLetterDraft, useRerollNickname } from "@/features/map-letter/api/use-letter-draft";
import { letterPhotoErrorMessage, useLetterPhoto } from "@/features/map-letter/api/use-letter-photo";
import { useSaveLocation } from "@/features/map-letter/api/use-save-location";
import { useSaveObject } from "@/features/map-letter/api/use-save-object";
import { LetterComposeStep } from "@/features/map-letter/ui/LetterComposeStep";
import { LetterLocationStep } from "@/features/map-letter/ui/LetterLocationStep";
import { LetterPhoto } from "@/features/map-letter/ui/LetterPhoto";
import { ObjectPickStep } from "@/features/map-letter/ui/ObjectPickStep";
import { DEFAULT_OBJECT, findObject, type ObjectCode } from "@/seasons/christmas/objects";
import { isApiError } from "@/shared/api/http";
import { Button, ScreenLayout, ScreenTitle, TopBar, useToast } from "@/shared/ui";

type Step = "compose" | "object" | "sticker" | "location" | "seal";

/**
 * /c/[mapId]/write = 방문자 편지 남기기. C02 편지 쓰기 → A03 오브제 (→ A03-b 사진 스티커) → A07 출발 위치 → A08 봉인 → C04
 * 단계는 이 컴포넌트 상태예요. 본문 · 사진 위치는 서버에 자동 저장돼서 다시 들어와도 이어 써요.
 * - 주인이 자기 마일맵에 쓰려 하면(isOwner · 403 MAILBOX_OWNER_CANNOT_WRITE) /map 으로
 * - 12/25 0시가 지나 닫혔으면(409 MAILBOX_CLOSED) 친구 마일맵(C01)으로. 거기서 닫힘 안내를 보여요
 * - 없는 마일맵(404) → not-found
 */
export function WriteFlow() {
  const { mapId } = useParams<{ mapId: string }>();
  const router = useRouter();
  const map = useMileMap(mapId);
  const isOwner = Boolean(map.data?.isOwner);
  const draft = useLetterDraft(mapId);
  const reroll = useRerollNickname(mapId);
  const photo = useLetterPhoto(mapId);
  const saveObject = useSaveObject(mapId);
  const saveLocation = useSaveLocation(mapId);
  const { toast, show } = useToast();
  const busy = useRef(false); // isPending 은 다음 렌더에야 바뀌어서, 빠른 두 번 누름은 ref 로 막아요
  const [step, setStep] = useState<Step>("compose");
  const [edited, setEdited] = useState<string | null>(null); // 손대기 전에는 서버 본문(이어 쓰기)
  const letter = draft.data;
  const content = edited ?? letter?.content ?? "";
  const [movedLayout, setMovedLayout] = useState<PhotoLayout | null>(null); // 끌기 · 확대 전에는 서버 값
  const photoUrl = letter?.photo?.url ?? null;
  const layout = movedLayout ?? normalizeLayout(letter?.photo?.layout);
  const autosave = useAutosaveLetter(mapId, letter, { content, photoLayout: photoUrl ? layout : null });
  const [picked, setPicked] = useState<ObjectCode | null>(null); // 고르기 전에는 저장된 오브제(없으면 기본 봉투)
  const object = findObject(picked ?? letter?.envelopeDesign) ?? findObject(DEFAULT_OBJECT)!;
  const [region, setRegion] = useState<string | null>(null); // 고르기 전에는 저장된 출발 지역
  const regionCode = region ?? letter?.departureSigunguCode ?? null;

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
        onBack={() => setStep("object")}
        onLocateFail={() => show("위치를 못 찾았어요. 직접 골라 주세요")}
        onNext={() => {
          if (saveLocation.isPending) return;
          if (!regionCode) return show("지역을 골라 주세요");
          saveLocation.mutate(
            { letterId: letter.letterId, code: regionCode },
            {
              onSuccess: () => setStep("seal"),
              onError: (e) => show(
                isApiError(e, "INVALID_LOCATION") || isApiError(e, "INVALID_REGION") ? "지역을 다시 골라 주세요" : "저장하지 못했어요. 다시 눌러 주세요",
              ),
            },
          );
        }}
        saving={saveLocation.isPending}
        toast={toast}
      />
    );
  }

  if (step === "sticker" || step === "seal") {
    // A03-b 사진 스티커(#23) · A08 봉인 확인은 다음 작업에서 만들어요
    const sticker = step === "sticker";
    return (
      <ScreenLayout
        top={<TopBar onBack={() => setStep(sticker ? "object" : "location")} />}
        title={
          <ScreenTitle sub="다음 작업에서 만들어요">
            {sticker ? "내 사진으로 스티커 만들기" : "편지를 봉인해요"}
          </ScreenTitle>
        }
      />
    );
  }

  if (step === "object") {
    return (
      <ObjectPickStep
        selected={object}
        onSelect={setPicked}
        onPhoto={() => setStep("sticker")}
        onBack={() => setStep("compose")}
        onDone={() => {
          if (saveObject.isPending) return;
          saveObject.mutate(
            { letterId: letter.letterId, code: object.code },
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
