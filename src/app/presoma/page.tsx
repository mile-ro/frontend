import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicEnv } from "@/shared/config/public-env";
import { PresomaFlow } from "./PresomaFlow";

export const metadata: Metadata = { title: "프리소마 마일섬", robots: { index: false, follow: false } };

/** 프리소마 행사 화면. 개발 서버에서만 열려요(운영에 배포돼도 404). 시즌 종료 · DevStartGate 는 거치지 않아요 */
export default function Page() {
  if (publicEnv.appEnv !== "dev") notFound();
  return <PresomaFlow />;
}
