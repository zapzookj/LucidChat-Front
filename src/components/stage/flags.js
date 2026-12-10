/**
 * [채팅 무대] 새 무대 켜기 — 주소에 ?stage=1 을 한 번 붙이면 이 탭에서 계속 켜진다(?stage=0 으로 끔).
 * 종원 확인 뒤 단계별로 기본값을 바꾼다 (aichat docs/70 M-4).
 */
const KEY = "lc.stage";

export function isStageEnabled() {
  try {
    const q = new URLSearchParams(window.location.search).get("stage");
    if (q === "1") window.sessionStorage.setItem(KEY, "1");
    else if (q === "0") window.sessionStorage.removeItem(KEY);
    return window.sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
