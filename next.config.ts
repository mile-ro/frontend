import type { NextConfig } from "next";

/**
 * 운영 구조 (pr-obably-fine/infra):
 *   Caddy ─ /api/*  → backend-(blue|green):8080
 *         └ 나머지 → frontend-(blue|green):3000   ← 이 앱 (GHCR 이미지, mem 300MB, env 없음)
 * deploy.sh 가 쉬는 쪽에 새 이미지를 띄우고 GET / 헬스 체크 후 Caddy 를 전환한다.
 */
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  output: "standalone", // Dockerfile 이 .next/standalone 만 복사
  // blue → green 전환 직후 옛 버전 탭이 새 서버에 붙으면 하드 리로드로 자산 불일치를 막는다
  deploymentId: process.env.DEPLOYMENT_VERSION || undefined,
  poweredByHeader: false,
  devIndicators: false, // 개발 서버 왼쪽 아래 N 배지가 버튼을 가려 e2e 클릭이 막혀요
  // e2e 전용: 시나리오별 dev 서버를 한 폴더에서 동시에 띄우려고 빌드 폴더와 tsconfig(Next 가 자동 수정함)를 나눠요. playwright.config.ts 참고
  distDir: process.env.NEXT_DIST_DIR || undefined,
  typescript: process.env.NEXT_TSCONFIG ? { tsconfigPath: process.env.NEXT_TSCONFIG } : undefined,
  async rewrites() {
    // 로컬 개발에서만: Caddy 대신 /api/* 를 백엔드로. 운영에선 Caddy 가 먼저 가로채 여기까지 오지 않는다
    if (process.env.NODE_ENV !== "development") return [];
    return [{ source: "/api/:path*", destination: `${process.env.DEV_API_ORIGIN ?? "http://localhost:8080"}/api/:path*` }];
  },
};

export default nextConfig;
