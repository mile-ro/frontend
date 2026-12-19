import type { Metadata } from "next";

/** 카톡 · 인스타 DM 등에 링크를 붙였을 때 뜨는 그림(1200×630). 카톡 공유 버튼의 카드도 같은 그림을 써요 */
export const LINK_PREVIEW_IMAGE = { url: "/seasons/christmas/link-preview.png", width: 1200, height: 630, alt: "크리스마스트리 둘레에 모인 마일로 요정들" };

/**
 * 링크 미리보기 글자와 그림. 아래 경로가 openGraph 를 새로 쓰면 위의 값이 합쳐지지 않고 통째로 바뀌어서, 화면마다 이 함수로 전부 채워요.
 * 주인 이름이나 링크 토큰은 넣지 않아요(미리보기는 누구나 볼 수 있어요)
 */
export function linkPreview(title: string, description: string): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: { type: "website", siteName: "마일로", locale: "ko_KR", title, description, images: [LINK_PREVIEW_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [LINK_PREVIEW_IMAGE.url] },
  };
}
