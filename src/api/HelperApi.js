import api from "./axios";
import { API_BASE_URL, refreshAccessToken } from "./refreshLock";
import { reportChat } from "./SupportApi";

/**
 * 로비 도우미 '노아' API (aichat docs/69 §3-3 · BE HelperController `/api/v1/helper`).
 *
 * 전부 인증 필요 — 게스트는 부르지 않는다(§6-5).
 * 스트림은 POST라 EventSource를 못 쓴다 → fetch + ReadableStream으로 SSE를 직접 푼다.
 */

export const fetchHelperSession = () => api.get("/helper/session").then((r) => r.data);
export const resetHelperSession = () => api.post("/helper/session/reset").then((r) => r.data);

/** D-17 답변 신고 — 기존 채팅 신고 API 재사용(roomId 없음, logId=도우미 메시지 id, role=HELPER). */
export const reportHelperAnswer = ({ messageId, text, reason, speaker }) =>
  reportChat({
    roomId: null,
    logId: messageId,
    role: "HELPER",
    speaker,
    message: (text || "").slice(0, 2000),
    reason: reason?.trim() || undefined,
  });

// ── FE 이벤트(§8-2) — 이름만, 배치·best-effort ──
const EVENT_RE = /^helper_[a-z_]{2,40}$/;
let queue = [];
let flushTimer = null;

function flushEvents(keepalive = false) {
  clearTimeout(flushTimer);
  flushTimer = null;
  if (queue.length === 0) return;
  const events = queue.slice(0, 50);
  queue = queue.slice(50);
  const token = localStorage.getItem("accessToken");
  if (!token) { queue = []; return; }
  // keepalive fetch — 페이지 이탈 중에도 전송(sendBeacon은 Authorization 헤더를 못 단다)
  fetch(`${API_BASE_URL}/helper/events`, {
    method: "POST",
    keepalive,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "true",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ events }),
  }).catch(() => { /* 계측은 best-effort */ });
  if (queue.length > 0) flushTimer = setTimeout(() => flushEvents(), 500);
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => flushEvents(true));
}

/** @param {...string} names helper_[a-z_]+ */
export function trackHelperEvent(...names) {
  for (const n of names) if (EVENT_RE.test(n)) queue.push(n);
  if (queue.length >= 20) { flushEvents(); return; }
  if (!flushTimer) flushTimer = setTimeout(() => flushEvents(), 3000);
}

// ── SSE ──

/** 401이면 단일 뮤텍스로 1회 갱신 후 재시도(UseChatStream._authedFetch와 같은 규칙). */
async function authedPost(url, body, signal) {
  const call = (token) => fetch(url, {
    method: "POST",
    signal,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "ngrok-skip-browser-warning": "true",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  let res = await call(localStorage.getItem("accessToken"));
  if (res.status !== 401) return res;
  const fresh = await refreshAccessToken();
  if (!fresh) return res;
  res = await call(fresh);
  return res;
}

/**
 * 한 덩어리의 SSE 텍스트를 이벤트로 푼다. `event:`·`data:` 뒤 공백 1칸은 선택(Spring은 붙이지 않음).
 * @returns {{event:string, data:any}|null}
 */
export function parseSseBlock(block) {
  let event = "message";
  const data = [];
  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(":")) continue;
    const i = line.indexOf(":");
    const field = i === -1 ? line : line.slice(0, i);
    let value = i === -1 ? "" : line.slice(i + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
  }
  if (data.length === 0) return null;
  const raw = data.join("\n");
  try {
    return { event, data: JSON.parse(raw) };
  } catch {
    return { event, data: raw };
  }
}

/**
 * POST /helper/messages/stream.
 *
 * @param {{message:string, intent?:string|null, context?:string}} body
 * @param {(evt:{event:string,data:any}) => void} onEvent
 * @param {AbortSignal} signal
 * @returns {Promise<{status:number, ok:boolean}>} HTTP 상태(429·401 등은 스트림 없이 반환)
 */
export async function streamHelperMessage(body, onEvent, signal) {
  const res = await authedPost(`${API_BASE_URL}/helper/messages/stream`, body, signal);
  if (!res.ok || !res.body) return { status: res.status, ok: false };

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    // 이벤트 경계 = 빈 줄. CRLF·LF 모두 허용.
    let m;
    while ((m = /\r?\n\r?\n/.exec(buf))) {
      const block = buf.slice(0, m.index);
      buf = buf.slice(m.index + m[0].length);
      const evt = parseSseBlock(block);
      if (evt) onEvent(evt);
    }
  }
  buf += decoder.decode();
  if (buf.trim()) {
    const evt = parseSseBlock(buf);
    if (evt) onEvent(evt);
  }
  return { status: res.status, ok: true };
}
