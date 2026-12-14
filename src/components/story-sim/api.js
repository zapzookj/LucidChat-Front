import api from "../../api/axios";

/**
 * [스토리 시뮬레이터] API 클라이언트 — aichat docs/73 §H-3 계약 그대로.
 *
 * 기준 경로 `/api/v1/v2/story` (axios baseURL이 /api/v1 까지라 여기서는 /v2/story 부터 적는다).
 * 서버 스위치가 꺼져 있으면 materials는 {enabled:false}, 나머지는 404.
 *
 * 화면 부품은 이 객체를 props(`api`)로 받는다 — 개발용 미리보기(/__design/sim)가 가짜를 끼워 넣을 수 있게.
 */
const BASE = "/v2/story";

export const simApi = {
  /** GET /rooms/{roomId}/sim/materials → Materials */
  materials: (roomId) => api.get(`${BASE}/rooms/${roomId}/sim/materials`).then((r) => r.data),
  /** POST /rooms/{roomId}/sims (StartRequest) → SimView */
  start: (roomId, body) => api.post(`${BASE}/rooms/${roomId}/sims`, body).then((r) => r.data),
  /** GET /sims/{simId} → SimView */
  get: (simId) => api.get(`${BASE}/sims/${simId}`).then((r) => r.data),
  /** POST /sims/{simId}/stand-in {tone?} → {line} (무과금) */
  standIn: (simId, tone) => api.post(`${BASE}/sims/${simId}/stand-in`, tone ? { tone } : {}).then((r) => r.data),
  /** POST /sims/{simId}/check → SimView (답이 나왔으면 closing=true, 무과금) */
  check: (simId) => api.post(`${BASE}/sims/${simId}/check`).then((r) => r.data),
  /** POST /sims/{simId}/end → SimView(status=ENDED, result 채움) */
  end: (simId) => api.post(`${BASE}/sims/${simId}/end`).then((r) => r.data),
  /** POST /sims/{simId}/resolve {how} → SimView */
  resolve: (simId, how) => api.post(`${BASE}/sims/${simId}/resolve`, { how }).then((r) => r.data),
  /** GET /rooms/{roomId}/sims → SimView[] (최신순) */
  list: (roomId) => api.get(`${BASE}/rooms/${roomId}/sims`).then((r) => r.data),
};

/** 가정 방 첫 장면 SSE 경로 — 본편 messages/stream과 같은 이벤트(first_scene · final_result · error). */
export const simOpeningPath = (simId) => `${BASE}/sims/${simId}/opening/stream`;

/**
 * axios 오류를 화면이 쓰는 모양으로 편다.
 * 서버 표준 오류 본문은 { status, code, message, path } (aichat exception/ApiErrorResponse.java).
 * 코드 이름이 `code`인지 `errorCode`인지 서버마다 갈려 둘 다 본다.
 */
export function simError(err) {
  const res = err?.response;
  const data = res?.data || {};
  return {
    status: res?.status ?? 0,
    code: data.code || data.errorCode || null,
    message: typeof data.message === "string" ? data.message : "",
    network: !res,
  };
}

/** 시작 요청이 "이미 진행 중인 가정"으로 막혔는가. */
export const isAlreadyActive = (e) => e.code === "SIM_ALREADY_ACTIVE" || e.status === 409;

/** 오류 → 화면 문장. 서버가 한국어 문장을 주면 그걸 쓴다. */
export function simErrorText(e, fallback = "잠시 뒤 다시 시도해 주세요.") {
  if (e.network) return "연결이 끊겼어요. 연결을 확인하고 다시 시도해 주세요.";
  if (e.code === "CONTENT_BLOCKED") return "이 내용으로는 시작할 수 없어요. 표현을 바꿔 주세요.";
  if (e.status === 429) return "요청이 너무 빨라요. 잠시 뒤 다시 시도해 주세요.";
  if (e.message && /[가-힣]/.test(e.message)) return e.message;
  return fallback;
}
