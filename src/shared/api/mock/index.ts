/**
 * 목업 서버. http.ts 가 NEXT_PUBLIC_API_MOCK=1 일 때만 불러요 (운영 번들에서는 실행되지 않아요).
 * 계약서(backend docs/milemap-api.md)의 상태 코드 · 에러 코드 · 응답 모양을 그대로 흉내 내요.
 */
import {
  FRIEND_MAP_ID, OPENS_AT, ORIGIN, OWNER_MAP_ID, countedLetters, mapStatus, mockImageUrl, mockNow, pickNickname, store,
  type MockLandmarkLayout, type MockLetter, type MockMap,
} from "./data";

type Body = Record<string, unknown> | undefined;
type Reply = { status: number; body?: unknown };
type Handler = (params: string[], body: Body) => Reply;

const DELAY_MS = 250;
const uploaded = new Set<string>(); // mockUpload 로 올라간 키
const characterFaces = new Map<string, string>();
const ok = (body?: unknown, status = 200): Reply => ({ status, body });
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { code, message } });
const noSession = () => fail(401, "NO_SESSION", "세션이 없습니다.");

function myLetter(letterId: string): MockLetter | Reply {
  if (!store.hasSession) return noSession();
  const letter = store.letters.get(Number(letterId));
  if (!letter) return fail(404, "LETTER_NOT_FOUND", "편지를 찾을 수 없습니다.");
  if (!letter.mine) return fail(403, "NOT_LETTER_OWNER", "내가 쓴 편지가 아닙니다.");
  return letter;
}
/** 백엔드 판정 순서: 404 → 403(myLetter) → 409 ALREADY_SEALED → 409 MAILBOX_CLOSED(12/25 0시 정각부터) → 400 */
function notEditable(l: MockLetter): Reply | null {
  if (l.status === "SEALED") return fail(409, "ALREADY_SEALED", "이미 봉인된 편지입니다.");
  if (mockNow() >= Date.parse(OPENS_AT)) return fail(409, "MAILBOX_CLOSED", "이미 닫힌 마일섬입니다.");
  return null;
}
/** 한 사람 한 통: 이 마일섬에 내가 이미 보낸 편지가 있으면 409 */
function alreadyWrote(mapId: string): Reply | null {
  const forced = (globalThis as { __mockWrote?: boolean }).__mockWrote; // e2e 개발용: 예전에 보낸 사람 흉내 (새로고침하면 목업이 보낸 편지를 잊어서)
  const sent = [...store.letters.values()].some((l) => l.mine && l.mapId === mapId && l.status === "SEALED");
  return forced || sent ? fail(409, "ALREADY_WROTE", "이 마일맵에는 이미 편지를 보냈습니다.") : null;
}
const isReply = (v: MockLetter | Reply): v is Reply => "status" in v && !("letterId" in v);

/** 마일맵 주인만 쓰는 API 공통 검사. 백엔드 계약: 401 NO_SESSION → 404 MAILBOX_NOT_FOUND → 403 NOT_MAILBOX_OWNER */
function ownerMap(mapId: string): MockMap | Reply {
  if (!store.hasSession) return noSession();
  const map = store.maps.get(mapId);
  if (!map) return fail(404, "MAILBOX_NOT_FOUND", "마일섬을 찾을 수 없습니다.");
  if (!map.isOwner) return fail(403, "NOT_MAILBOX_OWNER", "내 마일섬이 아닙니다.");
  return map;
}
const isMapReply = (v: MockMap | Reply): v is Reply => "status" in v;

/** 장식 배치 값 검사 (backend#75). 잘못되면 null → 400 LANDMARK_LAYOUT_INVALID, 아무것도 저장하지 않아요 */
function parseLayout(body: Body): MockLandmarkLayout | null {
  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
  if (!isObj(body) || !isObj(body.placements) || !Array.isArray(body.grown)) return null;
  const placements: MockLandmarkLayout["placements"] = {};
  for (const [kind, v] of Object.entries(body.placements)) {
    if (!/^[0-3]$/.test(kind) || !isObj(v)) return null;
    const { code, site = null, turn } = v;
    if (typeof code !== "string" || !/^\d{5}$/.test(code)) return null;
    if (site !== null && !(Number.isInteger(site) && (site as number) >= 0 && (site as number) <= 999)) return null;
    if (!Number.isInteger(turn) || (turn as number) < 0 || (turn as number) > 3) return null;
    placements[kind] = { code, site: site as number | null, turn: turn as number };
  }
  const grown = body.grown as unknown[];
  if (!grown.every((k): k is string => typeof k === "string" && /^[0-3]$/.test(k)) || new Set(grown).size !== grown.length) return null;
  return { placements, grown };
}

const routes: Array<[method: string, pattern: RegExp, handler: Handler]> = [
  // ── 1. 세션 ──
  ["POST", /^\/api\/sessions$/, () => {
    const created = !store.hasSession;
    store.hasSession = true;
    if (created) store.letters.forEach((l) => { l.mine = false; }); // 새 세션 = 새 익명 사용자. 옛 초안은 남의 편지(403 NOT_LETTER_OWNER)
    return ok(undefined, created ? 201 : 200);
  }],
  ["GET", /^\/api\/me$/, () => {
    if (!store.hasSession) return noSession();
    const own = store.maps.get(OWNER_MAP_ID);
    const draft = [...store.letters.values()].find((l) => l.mine && l.status === "DRAFT");
    return ok({ milemapId: own ? OWNER_MAP_ID : null, milemapName: own?.name ?? null, hasMailbox: !!own, draftLetterId: draft?.letterId ?? null, emailVerified: false });
  }],

  ["GET", /^\/api\/stats\/writers$/, () => ok({ count: 755 })], // 스토리 카드 작성자 수 (#195)

  // ── 2. 마일섬 ──
  ["POST", /^\/api\/milemaps$/, (_, body) => {
    if (!store.hasSession) return noSession();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (name.length < 1 || name.length > 20) return fail(400, "INVALID_REQUEST", "이름은 1~20자입니다.");
    const code = body?.sigunguCode;
    if (typeof code !== "string" || !/^\d{5}$/.test(code)) return fail(400, "INVALID_LOCATION", "지역을 다시 골라 주세요.");
    if (store.maps.has(OWNER_MAP_ID)) return fail(409, "MAILBOX_ALREADY_EXISTS", "이미 마일섬이 있습니다.");
    store.maps.set(OWNER_MAP_ID, { milemapId: OWNER_MAP_ID, name, ownerSigunguCode: code, isOwner: true });
    return ok({
      milemapId: OWNER_MAP_ID, name, shareUrl: `${ORIGIN}/c/${OWNER_MAP_ID}`,
      manageUrl: `${ORIGIN}/m/${store.manageToken}`, status: mapStatus(OWNER_MAP_ID), letterCount: 0,
    }, 201);
  }],
  ["POST", /^\/api\/milemaps\/sessions$/, (_, body) => {
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    if (!token) return fail(400, "INVALID_REQUEST", "토큰이 비었습니다.");
    if (token !== store.manageToken || !store.maps.has(OWNER_MAP_ID)) {
      return fail(404, "INVALID_MANAGE_TOKEN", "관리 링크가 맞지 않습니다.");
    }
    store.hasSession = true;
    return ok({ milemapId: OWNER_MAP_ID });
  }],
  ["POST", /^\/api\/milemaps\/([^/]+)\/manage-link$/, ([mapId]) => {
    if (!store.hasSession) return noSession();
    const map = store.maps.get(mapId);
    if (!map) return fail(404, "MAILBOX_NOT_FOUND", "마일섬을 찾을 수 없습니다.");
    if (!map.isOwner) return fail(403, "NOT_MAILBOX_OWNER", "내 마일섬이 아닙니다.");
    store.manageToken = `mock-manage-token-${Date.now().toString(36)}`;
    return ok({ manageUrl: `${ORIGIN}/m/${store.manageToken}` }, 201);
  }],
  ["GET", /^\/api\/milemaps\/([^/]+)$/, ([mapId]) => {
    const map = store.maps.get(mapId);
    if (!map) return fail(404, "MAILBOX_NOT_FOUND", "마일섬을 찾을 수 없습니다.");
    const isOwner = map.isOwner && store.hasSession; // 쿠키를 잃은 주인은 친구처럼 보여요
    const pins = countedLetters(mapId).map((l) => ({
      letterId: isOwner ? l.letterId : null,
      senderNickname: l.senderNickname,
      envelopeDesign: l.envelopeDesign,
      envelopeImageUrl: l.envelopeImageKey ? mockImageUrl(l.envelopeImageKey) : null,
      departureSigunguCode: l.departureSigunguCode,
      departedAt: l.departedAt,
      // 도착은 12/25 0시(오픈)에 한꺼번에. 그 전에는 이동 중(3D 지도에서는 기차에 실려요). openedAt = 주인이 처음 연 시각
      arrivedAt: mockNow() >= Date.parse(OPENS_AT) ? OPENS_AT : null,
      openedAt: isOwner && mockNow() >= Date.parse(OPENS_AT) ? l.firstOpenedAt : null, // 열람 여부는 주인만 알아요(백엔드 #79)
    }));
    return ok({
      milemapId: mapId, name: map.name, status: mapStatus(mapId), letterCount: pins.length,
      ownerSigunguCode: map.ownerSigunguCode, pins, isOwner, shareUrl: isOwner ? `${ORIGIN}/c/${mapId}` : null,
    });
  }],

  // ── 2-1. 3D 마일맵: 장식 배치 (주인 전용, 저장은 전체 덮어쓰기. 새로고침하면 초기화) ──
  ["GET", /^\/api\/milemaps\/([^/]+)\/landmarks$/, ([mapId]) => {
    const map = ownerMap(mapId);
    if (isMapReply(map)) return map;
    return ok(store.layouts.get(mapId) ?? { placements: {}, grown: [] });
  }],
  ["PUT", /^\/api\/milemaps\/([^/]+)\/landmarks$/, ([mapId], body) => {
    const map = ownerMap(mapId);
    if (isMapReply(map)) return map;
    const layout = parseLayout(body);
    if (!layout) return fail(400, "LANDMARK_LAYOUT_INVALID", "장식 배치 값이 올바르지 않습니다.");
    store.layouts.set(mapId, layout);
    return ok(layout);
  }],

  // ── 3. 편지 ──
  ["POST", /^\/api\/letters$/, (_, body) => {
    if (!store.hasSession) return noSession();
    const mapId = body?.milemapId;
    if (typeof mapId !== "string") return fail(403, "DISTANCE_LETTER_CLOSED", "지금은 마일섬 없이 편지를 쓸 수 없습니다.");
    const map = store.maps.get(mapId);
    if (!map) return fail(404, "MAILBOX_NOT_FOUND", "마일섬을 찾을 수 없습니다.");
    if (map.isOwner) return fail(403, "MAILBOX_OWNER_CANNOT_WRITE", "내 마일섬에는 편지를 쓸 수 없습니다.");
    if (mockNow() >= Date.parse(OPENS_AT)) return fail(409, "MAILBOX_CLOSED", "이미 닫힌 마일섬입니다.");
    if (typeof body?.content === "string" && body.content.length > 1000) return fail(400, "CONTENT_TOO_LONG", "본문은 1,000자까지입니다.");
    const wrote = alreadyWrote(mapId);
    if (wrote) return wrote;
    const draft = [...store.letters.values()].find((l) => l.mine && l.mapId === mapId && l.status === "DRAFT");
    if (draft) return ok({ letterId: draft.letterId, senderNickname: draft.senderNickname }, 200);
    const letter: MockLetter = {
      letterId: store.nextLetterId++, mapId, mine: true, senderNickname: pickNickname(mapId),
      envelopeDesign: typeof body?.envelopeDesign === "string" ? body.envelopeDesign : null,
      envelopeDecoration: body?.envelopeDecoration ?? null, envelopeImageKey: null,
      content: typeof body?.content === "string" ? body.content : null, photo: null,
      departureSigunguCode: null, status: "DRAFT", departedAt: null, firstOpenedAt: null,
    };
    store.letters.set(letter.letterId, letter);
    return ok({ letterId: letter.letterId, senderNickname: letter.senderNickname }, 201);
  }],
  ["GET", /^\/api\/letters\/(\d+)$/, ([id]) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    return ok({
      letterId: l.letterId, senderNickname: l.senderNickname, envelopeDesign: l.envelopeDesign,
      envelopeDecoration: l.envelopeDecoration, envelopeImageUrl: l.envelopeImageKey ? mockImageUrl(l.envelopeImageKey) : null,
      characterFaceUrl: characterFaces.get(l.characterFaceKey ?? "") ?? null,
      content: l.content, photo: l.photo ? { url: mockImageUrl(l.photo.key), layout: l.photo.layout } : null,
      departureSigunguCode: l.departureSigunguCode, status: l.status, sealedAt: l.departedAt,
    });
  }],
  ["POST", /^\/api\/letters\/(\d+)\/nickname$/, ([id]) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    if (l.status === "SEALED") return fail(409, "ALREADY_SEALED", "이미 봉인된 편지입니다.");
    l.senderNickname = pickNickname(l.mapId, l.senderNickname);
    return ok({ senderNickname: l.senderNickname });
  }],
  ["PATCH", /^\/api\/letters\/(\d+)$/, ([id], body = {}) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    const blocked = notEditable(l);
    if (blocked) return blocked;
    if (typeof body.content === "string") {
      if (body.content.length > 1000) return fail(400, "CONTENT_TOO_LONG", "본문은 1,000자까지입니다.");
      l.content = body.content;
    }
    if ("sigunguCode" in body) {
      if (typeof body.sigunguCode !== "string" || !/^\d{5}$/.test(body.sigunguCode)) return fail(400, "INVALID_REGION", "지역을 다시 골라 주세요.");
      l.departureSigunguCode = body.sigunguCode;
    }
    if ("envelopeDecoration" in body) {
      const d = body.envelopeDecoration;
      if (d !== null && (typeof d !== "object" || Array.isArray(d))) return fail(400, "INVALID_ENVELOPE_DECORATION", "봉투 꾸미기 모양이 잘못됐습니다.");
      l.envelopeDecoration = d;
    }
    if ("envelopeImageKey" in body) {
      const key = body.envelopeImageKey;
      if (key !== null && (typeof key !== "string" || !key.startsWith(`letters/${l.letterId}/envelope/`))) {
        return fail(400, "INVALID_PHOTO_KEY", "이 편지의 이미지가 아닙니다.");
      }
      l.envelopeImageKey = key as string | null;
    }
    if (typeof body.senderNickname === "string") { // 닉네임 직접 정하기 (backend#74). null 은 그대로
      const n = body.senderNickname.trim();
      if (!n) return fail(400, "NICKNAME_REQUIRED", "닉네임은 필수입니다.");
      if (n.length > 10) return fail(400, "NICKNAME_TOO_LONG", "닉네임은 10자 이하여야 합니다.");
      if (/\p{Cc}/u.test(n)) return fail(400, "INVALID_NICKNAME", "닉네임에 쓸 수 없는 글자가 있습니다.");
      l.senderNickname = n;
    }
    if (typeof body.envelopeDesign === "string") l.envelopeDesign = body.envelopeDesign;
    if (typeof body.characterFaceKey === "string") {
      const key = body.characterFaceKey;
      if (!key.startsWith(`letters/${l.letterId}/character-face/`)) return fail(400, "INVALID_CHARACTER_FACE_KEY", "이 편지의 얼굴이 아닙니다.");
      if (!characterFaces.has(key)) return fail(404, "PHOTO_NOT_UPLOADED", "업로드된 얼굴을 찾을 수 없습니다.");
      l.characterFaceKey = key;
    }
    if (typeof body.photoKey === "string") { // 사진 붙이기 (backend#56: PATCH 의 photoKey)
      if (!body.photoKey.startsWith(`letters/${l.letterId}/photo/`)) return fail(400, "INVALID_PHOTO_KEY", "사진 경로 형식이 올바르지 않습니다.");
      if (!uploaded.has(body.photoKey)) return fail(404, "PHOTO_NOT_UPLOADED", "업로드된 사진을 찾을 수 없습니다.");
      l.photo = { key: body.photoKey, layout: null };
    }
    if (body.photoLayout && l.photo) l.photo.layout = body.photoLayout as NonNullable<MockLetter["photo"]>["layout"];
    return ok(undefined, 204);
  }],
  ["POST", /^\/api\/letters\/(\d+)\/photo\/upload-url$/, ([id], body) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    const blocked = notEditable(l);
    if (blocked) return blocked;
    const purpose = body?.purpose;
    if (purpose !== "LETTER_PHOTO" && purpose !== "ENVELOPE_IMAGE" && purpose !== "CHARACTER_FACE") return fail(400, "INVALID_PURPOSE", "purpose가 잘못됐습니다.");
    const type = body?.contentType;
    if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return fail(400, "UNSUPPORTED_CONTENT_TYPE", "jpg, png, webp만 올릴 수 있습니다.");
    const size = Number(body?.contentLength);
    if (purpose === "CHARACTER_FACE" && (type !== "image/png" || !Number.isInteger(size) || size <= 0 || size > 1024 * 1024)) {
      return fail(400, "INVALID_CHARACTER_FACE", "얼굴 사진은 1 MiB 이하의 PNG여야 합니다.");
    }
    if (!Number.isInteger(size) || size <= 0) return fail(400, "INVALID_CONTENT_LENGTH", "파일 크기가 잘못됐습니다.");
    if (size > 5 * 1024 * 1024) return fail(400, "PHOTO_TOO_LARGE", "사진은 5MB까지입니다.");
    const ext = type.split("/")[1].replace("jpeg", "jpg");
    const dir = { LETTER_PHOTO: "photo", ENVELOPE_IMAGE: "envelope", CHARACTER_FACE: "character-face" }[purpose];
    const key = `letters/${l.letterId}/${dir}/${crypto.randomUUID()}.${ext}`;
    return ok({ key, uploadUrl: `mock-s3://${key}` });
  }],
  ["DELETE", /^\/api\/letters\/(\d+)\/character-face$/, ([id]) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    const blocked = notEditable(l);
    if (blocked) return blocked;
    delete l.characterFaceKey;
    return ok(undefined, 204);
  }],
  ["DELETE", /^\/api\/letters\/(\d+)\/photo$/, ([id]) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    const blocked = notEditable(l);
    if (blocked) return blocked;
    l.photo = null;
    return ok(undefined, 204);
  }],
  ["POST", /^\/api\/letters\/(\d+)\/seal$/, ([id]) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    const blocked = notEditable(l);
    if (blocked) return blocked;
    if (!l.content?.trim() || !l.departureSigunguCode) return fail(400, "MISSING_FIELDS", "본문과 출발 지역이 필요합니다.");
    const wrote = alreadyWrote(l.mapId);
    if (wrote) return wrote;
    l.status = "SEALED";
    l.departedAt = new Date(mockNow()).toISOString();
    return ok({ shareUrl: null });
  }],
  ["POST", /^\/api\/letters\/(\d+)\/open$/, ([id]) => {
    if (!store.hasSession) return noSession();
    const l = store.letters.get(Number(id));
    if (!l || l.status !== "SEALED") return fail(404, "LETTER_NOT_FOUND", "편지를 찾을 수 없습니다.");
    const map = store.maps.get(l.mapId);
    if (!map?.isOwner) return fail(403, "NOT_RECIPIENT", "받은 편지가 아닙니다.");
    if (mockNow() < Date.parse(OPENS_AT)) return fail(409, "NOT_YET_ARRIVED", "아직 도착하지 않았습니다.");
    l.firstOpenedAt ??= new Date(mockNow()).toISOString();
    return ok({
      senderNickname: l.senderNickname, recipientName: map.name, envelopeDesign: l.envelopeDesign,
      envelopeDecoration: l.envelopeDecoration, envelopeImageUrl: l.envelopeImageKey ? mockImageUrl(l.envelopeImageKey) : null,
      characterFaceUrl: characterFaces.get(l.characterFaceKey ?? "") ?? null,
      content: l.content, hanmadi: null, photo: l.photo ? { url: mockImageUrl(l.photo.key), layout: l.photo.layout } : null,
      departureSigunguCode: l.departureSigunguCode, arrivalSigunguCode: map.ownerSigunguCode,
      departedAt: l.departedAt, arrivedAt: OPENS_AT,
    });
  }],
];


/** http.ts 가 fetch 대신 부르는 함수. 실제 Response 를 만들어 돌려줘요 (Date 헤더 = 목업 서버 시각) */
export async function mockFetch(method: string, path: string, body: unknown): Promise<Response> {
  await new Promise((r) => setTimeout(r, DELAY_MS));
  const url = new URL(path, "http://mock.local");
  const meGate = (globalThis as { __mockMeGate?: Promise<void> }).__mockMeGate; // e2e 개발용: 이 Promise 가 풀릴 때까지 GET /api/me 만 답하지 않아요
  if (url.pathname === "/api/me" && meGate) await meGate;
  let reply: Reply = fail(404, "NOT_FOUND", `목업에 없는 주소: ${method} ${url.pathname}`);
  for (const [m, pattern, handler] of routes) {
    const match = m === method ? pattern.exec(url.pathname) : null;
    if (match) {
      reply = handler(match.slice(1).map(decodeURIComponent), body as Body);
      break;
    }
  }
  const headers = new Headers({ Date: new Date(mockNow()).toUTCString() });
  if (reply.body === undefined) return new Response(null, { status: reply.status, headers });
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify(reply.body), { status: reply.status, headers });
}

/** 사진 올리기 2단계 목업. mock-s3:// 주소만 받아요. 성공하면 true */
export async function mockUpload(uploadUrl: string, file: Blob): Promise<boolean> {
  await new Promise((r) => setTimeout(r, DELAY_MS));
  const failLeft = (globalThis as { __mockUploadFail?: number }).__mockUploadFail; // e2e 개발용: 남은 횟수만큼 403(UPLOAD_FAILED)
  if (typeof failLeft === "number" && failLeft > 0) {
    (globalThis as { __mockUploadFail?: number }).__mockUploadFail = failLeft - 1;
    return false;
  }
  if (!uploadUrl.startsWith("mock-s3://") || file.size === 0) return false;
  const key = uploadUrl.slice("mock-s3://".length);
  uploaded.add(key);
  if (key.includes("/character-face/")) characterFaces.set(key, URL.createObjectURL(file));
  return true;
}

/** 쿠키 소실 재현(개발용). 브라우저 콘솔에서 mockLoseSession() → 다음 요청부터 401 NO_SESSION, 새 세션을 받으면 옛 초안은 403 NOT_LETTER_OWNER */
export function mockLoseSession() {
  store.hasSession = false;
}
(globalThis as { mockLoseSession?: () => void }).mockLoseSession = mockLoseSession;

export { FRIEND_MAP_ID, OWNER_MAP_ID };
