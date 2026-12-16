/* eslint-disable @next/next/no-img-element -- 작은 고정 그림이라 next/image 최적화가 필요 없어요 */

/**
 * 마일로 얼굴 그림 (#124). 3D 마일로 기본 초록 옷(요정 모자)의 머리만 그려 둔 그림이에요(public/seasons/christmas/milo-face.webp).
 * 404 · 시즌 끝 · 쿠키 없음 · 첫 안내 · 2D 섬 요정처럼 마일로가 나오는 곳에 써요. 섬 헤더 메뉴 버튼은 픽셀 아이콘 그대로예요
 */
export function MiloFace({ size = 96, className, label }: { size?: number; className?: string; label?: string }) {
  return (
    <img
      src="/seasons/christmas/milo-face.webp" width={size} height={size} className={className}
      alt={label ?? ""} aria-hidden={label ? undefined : true} draggable={false}
    />
  );
}
