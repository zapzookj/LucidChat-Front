/**
 * [채팅 무대] 새 무대 — 2026-12-11부터 기본으로 켜진다(종원 지시 "그냥 다 켜라").
 * 주소에 ?stage=0 을 한 번 붙이면 이 탭에서 종전 화면으로 돌아가고, ?stage=1 로 다시 켠다.
 * 전체를 되돌리려면 DEFAULT_ON 을 false 로 바꿔 배포한다 (aichat docs/70 M-4).
 */
const KEY = "lc.stage";
const DEFAULT_ON = true;

export function isStageEnabled() {
  try {
    const q = new URLSearchParams(window.location.search).get("stage");
    if (q === "1" || q === "0") window.sessionStorage.setItem(KEY, q);
    const saved = window.sessionStorage.getItem(KEY);
    return saved === null ? DEFAULT_ON : saved === "1";
  } catch {
    return DEFAULT_ON;
  }
}
