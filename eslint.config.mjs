import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * 레이어 의존 방향을 린트로 강제한다.
 *   app → features → entities → shared
 *   seasons / analytics 는 shared 와 같은 '공용 인프라' 층 (features 를 몰라야 함)
 *   server/ 는 서버 전용 (클라이언트에서 import 시 server-only 가 빌드 에러를 냄)
 */
const restrict = (patterns) => ({
  "no-restricted-imports": ["error", { patterns: patterns.map((group) => ({ group: [group], message: "레이어 의존 방향 위반 (docs/ARCHITECTURE.md §2)" })) }],
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  { files: ["src/shared/**"], rules: restrict(["@/features/*", "@/entities/*", "@/seasons/*", "@/analytics/*", "@/server/*", "@/app/*"]) },
  { files: ["src/entities/**"], rules: restrict(["@/features/*", "@/server/*", "@/app/*"]) },
  { files: ["src/seasons/**", "src/analytics/**"], rules: restrict(["@/features/*", "@/app/*"]) },
  // feature 끼리는 서로 import 금지 (같은 feature 내부는 상대경로). 공유가 필요하면 shared/entities 로 내린다
  { files: ["src/features/**"], rules: restrict(["@/app/*", "@/features/*"]) },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "playwright-report/**", "test-results/**", "e2e-smoke-report/**", "e2e-smoke-results/**"]),
]);

export default eslintConfig;
