"use client";

/** 공통 에러 화면 (화면 디자인은 이슈에서) */
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main>
      <p>문제가 생겼어요.</p>
      <button onClick={reset}>다시 시도</button>
    </main>
  );
}
