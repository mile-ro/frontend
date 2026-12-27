import { letterDraftSchema } from "@/entities/letter/model";
import { placeOf, seatOf, type SeatCode } from "@/entities/presoma/model";
import { api, isApiError } from "@/shared/api/http";
import { endpoints } from "@/shared/api/endpoints";
import { publicEnv } from "@/shared/config/public-env";
import { encodeRosterEntry } from "../lib/roster";

/** 행사장(부산대)의 시군구 코드. 섬과 명부 편지에 같이 써요 */
export const PRESOMA_SIGUNGU = "26410";

/**
 * 명부용 섬에 편지 1통을 봉인해요. 다시 불러도 괜찮아요(서버가 쓰던 초안을 돌려주고, 이미 보냈으면 성공으로 봐요).
 * 정말 내 섬이 올라갔는지는 부르는 쪽이 명부를 다시 받아 확인해요.
 * 닉네임은 관리자 화면에서 잘못 만든 캐릭터의 편지를 찾을 수 있게 자리 이름으로 바꿔요.
 */
export async function registerToRoster(seat: SeatCode, milemapId: string) {
  const { nickname } = seatOf(seat)!;
  try {
    const { letterId } = await api.post(endpoints.letters, { milemapId: publicEnv.presomaRosterId }, letterDraftSchema);
    await api.patch(endpoints.letter(letterId), {
      envelopeDesign: encodeRosterEntry(seat, milemapId),
      content: `${placeOf(seat).team} ${nickname}`,
      senderNickname: nickname,
      sigunguCode: PRESOMA_SIGUNGU,
    });
    await api.post(endpoints.letterSeal(letterId));
  } catch (e) {
    if (!isApiError(e, "ALREADY_WROTE") && !isApiError(e, "ALREADY_SEALED")) throw e;
  }
}
