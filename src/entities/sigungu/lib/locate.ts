/**
 * 「현재 위치」: 기기 위치 → 좌표. 인앱 브라우저는 권한 팝업 없이 멈추기도 해서 시간 제한을 꼭 둬요.
 * 실패: 권한 거부 · 시간 초과 · geolocation 없음 · HTTPS 아님 → 모두 reject (화면은 직접 고르기로 안내)
 */
export function locate(timeoutMs = 8000): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation || !window.isSecureContext) {
      reject(new Error("unavailable"));
      return;
    }
    const timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        clearTimeout(timer);
        resolve({ latitude: coords.latitude, longitude: coords.longitude });
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 10 * 60_000 },
    );
  });
}
