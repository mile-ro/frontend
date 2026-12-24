import type { QueryClient } from "@tanstack/react-query";
import type { OpenedLetter } from "@/entities/letter/model";
import { openFailure, openLetterQuery } from "../api/use-open-letter";
import { loadPhoto, photoDataUrl } from "./letter-photo";

export type CollectedLetter = { letterId: number; letter: OpenedLetter; photo: string | null };
export class SessionLostError extends Error {}

const AT_ONCE = 3; // 0시 직후에 한꺼번에 몰리지 않게 셋씩만

/**
 * 저장할 편지를 모두 받아요. 사진 주소는 5분만 유효해서 편지를 받자마자 그 사진까지 읽어요.
 * 한 통 · 한 장이 끝내 안 되면 그것만 빼고 이어 가요(빠진 수는 부르는 쪽이 알려요)
 */
export async function collectLetters(qc: QueryClient, ids: number[], { onProgress, signal }: { onProgress: (n: number) => void; signal: AbortSignal }) {
  const out: (CollectedLetter | null)[] = ids.map(() => null);
  let next = 0, finished = 0, lostPhotos = 0;
  const get = (id: number, fresh = false) => qc.fetchQuery({ ...openLetterQuery(id), ...(fresh && { staleTime: 0 }) });
  const one = async (letterId: number): Promise<CollectedLetter | null> => {
    let letter: OpenedLetter;
    try {
      letter = await get(letterId).catch((e) => {
        if (openFailure(e) !== "retry") throw e;
        return get(letterId);
      });
    } catch (e) {
      if (openFailure(e) === "session") {
        next = ids.length; // 세션이 끊기면 나머지도 다 실패해요. 더 받지 않아요
        throw new SessionLostError();
      }
      return null;
    }
    if (!letter.photo) return { letterId, letter, photo: null };
    const read = async (l: OpenedLetter) => {
      if (!l.photo?.url) throw new Error("사진 주소 없음");
      return photoDataUrl(await loadPhoto(l.photo.url));
    };
    const photo = await read(letter).catch(() => get(letterId, true).then(read)).catch(() => null); // 만료됐으면 새 주소로 한 번 더
    if (!photo) lostPhotos++;
    return { letterId, letter, photo };
  };
  const worker = async () => {
    while (next < ids.length) {
      signal.throwIfAborted();
      const i = next++;
      out[i] = await one(ids[i]);
      onProgress(++finished);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, ids.length) }, worker));
  signal.throwIfAborted();
  const letters = out.filter((l) => l !== null);
  return { letters, lostLetters: ids.length - letters.length, lostPhotos };
}
