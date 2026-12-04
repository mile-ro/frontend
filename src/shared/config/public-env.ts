/**
 * NEXT_PUBLIC_* 모음. 운영 컨테이너는 런타임 env 가 없어서 빌드할 때 번들에 박혀요 (Dockerfile · docker-publish.yml).
 * process.env.NEXT_PUBLIC_X 는 이렇게 글자 그대로 써야 빌드가 값으로 바꿔 줘요.
 */
export const publicEnv = {
  kakaoJsKey: process.env.NEXT_PUBLIC_KAKAO_JS_KEY ?? "",
};
