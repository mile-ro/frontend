import { notFound } from "next/navigation";
import { publicEnv } from "@/shared/config/public-env";
import { PresomaPreview } from "./PresomaPreview";

/** 행사장 장면 확인용(예시 데이터). 운영에는 없어요. 실제 /presoma 는 따로 만들어요 */
export default function Page() {
  if (publicEnv.appEnv === "production") notFound();
  return <PresomaPreview />;
}
