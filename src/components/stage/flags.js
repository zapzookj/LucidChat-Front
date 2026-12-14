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

/**
 * [채팅 무대] 스탠딩 아래쪽 처리 — 그림이 허벅지에서 끊겨(카우보이 숏) 잘린 선이 대화창 위로 드러나던 것(docs/70 M-16).
 *   line         아래를 흐리게 지우고, 그림 끝을 입력창 줄에 맞춰 내린다
 *   fade  (기본) 아래를 흐리게 지우기만 한다(자리는 종전)
 *   sink         흐림 없이 화면 아래 끝까지 내린다(화면 끝에서 잘린다)
 *   plain        종전 그대로
 * 비교용: 주소에 ?foot=fade 처럼 한 번 붙이면 이 탭에서 그 안으로 본다. 확정되면 이 스위치는 걷는다.
 */
const FOOT_KEY = "lc.stage.foot";
const FOOT_DEFAULT = "fade"; // 2026-12-14 종원 확정(운영에서 네 안 비교)
export const STAGE_FOOT_VARIANTS = Object.freeze(["line", "fade", "sink", "plain"]);

export function stageFootVariant() {
  let q = null;
  try {
    q = new URLSearchParams(window.location.search).get("foot");
    if (!STAGE_FOOT_VARIANTS.includes(q)) q = null;
    if (q) window.sessionStorage.setItem(FOOT_KEY, q);
    const saved = window.sessionStorage.getItem(FOOT_KEY);
    return STAGE_FOOT_VARIANTS.includes(saved) ? saved : FOOT_DEFAULT;
  } catch {
    return q || FOOT_DEFAULT;
  }
}
