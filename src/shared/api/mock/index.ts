/**
 * 목업 서버. http.ts 가 NEXT_PUBLIC_API_MOCK=1 일 때만 불러요 (운영 번들에서는 실행되지 않아요).
 * 계약서(backend docs/milemap-api.md)의 상태 코드 · 에러 코드 · 응답 모양을 그대로 흉내 내요.
 */
import {
  FRIEND_MAP_ID, OPENS_AT, ORIGIN, OWNER_MAP_ID, countedLetters, mapStatus, mockImageUrl, mockNow, pickNickname, store,
  type MockLetter,
} from "./data";

type Body = Record<string, unknown> | undefined;
type Reply = { status: number; body?: unknown };
type Handler = (params: string[], body: Body) => Reply;

const DELAY_MS = 250;
const uploaded = new Set<string>(); // mockUpload 로 올라간 키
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
const isReply = (v: MockLetter | Reply): v is Reply => "status" in v && !("letterId" in v);

const routes: Array<[method: string, pattern: RegExp, handler: Handler]> = [
  // ── 1. 세션 ──
  ["POST", /^\/api\/sessions$/, () => {
    const created = !store.hasSession;
    store.hasSession = true;
    return ok(undefined, created ? 201 : 200);
  }],
  ["GET", /^\/api\/me$/, () => {
    if (!store.hasSession) return noSession();
    const own = store.maps.get(OWNER_MAP_ID);
    const draft = [...store.letters.values()].find((l) => l.mine && l.status === "DRAFT");
    return ok({ milemapId: own ? OWNER_MAP_ID : null, hasMailbox: !!own, draftLetterId: draft?.letterId ?? null, emailVerified: false });
  }],

  // ── 2. 마일맵 ──
  ["POST", /^\/api\/milemaps$/, (_, body) => {
    if (!store.hasSession) return noSession();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (name.length < 1 || name.length > 20) return fail(400, "INVALID_REQUEST", "이름은 1~20자입니다.");
    const code = body?.sigunguCode;
    if (typeof code !== "string" || !/^\d{5}$/.test(code)) return fail(400, "INVALID_LOCATION", "지역을 다시 골라 주세요.");
    if (store.maps.has(OWNER_MAP_ID)) return fail(409, "MAILBOX_ALREADY_EXISTS", "이미 마일맵이 있습니다.");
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
    if (!map) return fail(404, "MAILBOX_NOT_FOUND", "마일맵을 찾을 수 없습니다.");
    if (!map.isOwner) return fail(403, "NOT_MAILBOX_OWNER", "내 마일맵이 아닙니다.");
    store.manageToken = `mock-manage-token-${Date.now().toString(36)}`;
    return ok({ manageUrl: `${ORIGIN}/m/${store.manageToken}` }, 201);
  }],
  ["GET", /^\/api\/milemaps\/([^/]+)$/, ([mapId]) => {
    const map = store.maps.get(mapId);
    if (!map) return fail(404, "MAILBOX_NOT_FOUND", "마일맵을 찾을 수 없습니다.");
    const isOwner = map.isOwner && store.hasSession; // 쿠키를 잃은 주인은 친구처럼 보여요
    const pins = countedLetters(mapId).map((l) => ({
      letterId: isOwner ? l.letterId : null,
      senderNickname: l.senderNickname,
      envelopeDesign: l.envelopeDesign,
      envelopeImageUrl: l.envelopeImageKey ? mockImageUrl(l.envelopeImageKey) : null,
      departureSigunguCode: l.departureSigunguCode,
      departedAt: l.departedAt,
    }));
    return ok({
      milemapId: mapId, name: map.name, status: mapStatus(mapId), letterCount: pins.length,
      ownerSigunguCode: map.ownerSigunguCode, pins, isOwner, shareUrl: isOwner ? `${ORIGIN}/c/${mapId}` : null,
    });
  }],

  // ── 3. 편지 ──
  ["POST", /^\/api\/letters$/, (_, body) => {
    if (!store.hasSession) return noSession();
    const mapId = body?.milemapId;
    if (typeof mapId !== "string") return fail(403, "DISTANCE_LETTER_CLOSED", "지금은 마일맵 없이 편지를 쓸 수 없습니다.");
    const map = store.maps.get(mapId);
    if (!map) return fail(404, "MAILBOX_NOT_FOUND", "마일맵을 찾을 수 없습니다.");
    if (map.isOwner) return fail(403, "MAILBOX_OWNER_CANNOT_WRITE", "내 마일맵에는 편지를 쓸 수 없습니다.");
    if (mockNow() >= Date.parse(OPENS_AT)) return fail(409, "MAILBOX_CLOSED", "이미 닫힌 마일맵입니다.");
    if (typeof body?.content === "string" && body.content.length > 1000) return fail(400, "CONTENT_TOO_LONG", "본문은 1,000자까지입니다.");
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
    if (l.status === "SEALED") return fail(409, "ALREADY_SEALED", "이미 봉인된 편지입니다.");
    if (typeof body.content === "string") {
      if (body.content.length > 1000) return fail(400, "CONTENT_TOO_LONG", "본문은 1,000자까지입니다.");
      l.content = body.content;
    }
    if ("sigunguCode" in body) {
      if (typeof body.sigunguCode !== "string" || !/^\d{5}$/.test(body.sigunguCode)) return fail(400, "INVALID_SIGUNGU_CODE", "지역을 다시 골라 주세요.");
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
    if (typeof body.envelopeDesign === "string") l.envelopeDesign = body.envelopeDesign;
    if (body.photoLayout && l.photo) l.photo.layout = body.photoLayout as NonNullable<MockLetter["photo"]>["layout"];
    return ok(undefined, 204);
  }],
  ["POST", /^\/api\/letters\/(\d+)\/photo\/upload-url$/, ([id], body) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    if (l.status === "SEALED") return fail(409, "ALREADY_SEALED", "이미 봉인된 편지입니다.");
    const purpose = body?.purpose;
    if (purpose !== "LETTER_PHOTO" && purpose !== "ENVELOPE_IMAGE") return fail(400, "INVALID_PURPOSE", "purpose가 잘못됐습니다.");
    const type = body?.contentType;
    if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return fail(400, "UNSUPPORTED_CONTENT_TYPE", "jpg, png, webp만 올릴 수 있습니다.");
    const size = Number(body?.contentLength);
    if (!Number.isInteger(size) || size <= 0) return fail(400, "INVALID_CONTENT_LENGTH", "파일 크기가 잘못됐습니다.");
    if (size > 5 * 1024 * 1024) return fail(400, "PHOTO_TOO_LARGE", "사진은 5MB까지입니다.");
    const ext = type.split("/")[1].replace("jpeg", "jpg");
    const photoKey = `letters/${l.letterId}/${purpose === "LETTER_PHOTO" ? "photo" : "envelope"}/${crypto.randomUUID()}.${ext}`;
    return ok({ uploadUrl: `mock-s3://${photoKey}`, photoKey });
  }],
  ["PUT", /^\/api\/letters\/(\d+)\/photo$/, ([id], body) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    if (l.status === "SEALED") return fail(409, "ALREADY_SEALED", "이미 봉인된 편지입니다.");
    const key = body?.photoKey;
    if (typeof key !== "string" || !key.startsWith(`letters/${l.letterId}/photo/`)) return fail(400, "INVALID_PHOTO_KEY", "이 편지의 사진이 아닙니다.");
    if (!uploaded.has(key)) return fail(400, "PHOTO_NOT_UPLOADED", "사진이 아직 올라가지 않았습니다.");
    l.photo = { key, layout: (body?.layout as NonNullable<MockLetter["photo"]>["layout"]) ?? null };
    return ok(undefined, 204);
  }],
  ["DELETE", /^\/api\/letters\/(\d+)\/photo$/, ([id]) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    if (l.status === "SEALED") return fail(409, "ALREADY_SEALED", "이미 봉인된 편지입니다.");
    l.photo = null;
    return ok(undefined, 204);
  }],
  ["POST", /^\/api\/letters\/(\d+)\/seal$/, ([id]) => {
    const l = myLetter(id);
    if (isReply(l)) return l;
    if (l.status === "SEALED") return fail(409, "ALREADY_SEALED", "이미 봉인된 편지입니다.");
    if (!l.content?.trim() || !l.departureSigunguCode) return fail(400, "MISSING_FIELDS", "본문과 출발 지역이 필요합니다.");
    if (mockNow() >= Date.parse(OPENS_AT)) return fail(409, "MAILBOX_CLOSED", "이미 닫힌 마일맵입니다.");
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
  if (!uploadUrl.startsWith("mock-s3://") || file.size === 0) return false;
  uploaded.add(uploadUrl.slice("mock-s3://".length));
  return true;
}

export { FRIEND_MAP_ID, OWNER_MAP_ID };
