/* eslint-disable @next/next/no-img-element -- 작은 고정 그림이라 next/image 최적화가 필요 없어요 */

/**
 * 마일로 얼굴 그림 (#124). 3D 마일로 기본 초록 옷(요정 모자)의 머리만 그려 둔 그림이에요(public/seasons/christmas/milo-face.webp).
 * 404 · 시즌 끝 · 쿠키 없음 · 첫 안내 · 2D 섬 요정처럼 마일로가 나오는 곳에 써요. 섬 헤더 메뉴 버튼은 픽셀 아이콘 그대로예요
 * smile: 눈웃음 + 볼 터치(milo-smile.webp, 12/25 마무리 인사 #134)
 */
export function MiloFace({ size = 96, className, label, smile = false }: { size?: number; className?: string; label?: string; smile?: boolean }) {
  return (
    <img
      src={smile ? "/seasons/christmas/milo-smile.webp" : "/seasons/christmas/milo-face.webp"} width={size} height={size} className={className}
      alt={label ?? ""} aria-hidden={label ? undefined : true} draggable={false}
    />
  );
}
