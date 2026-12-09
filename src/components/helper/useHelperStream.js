import { useCallback, useEffect, useRef, useState } from "react";
import { streamHelperMessage } from "../../api/HelperApi";
import { COPY, DEFAULT_EMOTION, HELPER_EMOTIONS, HELPER_INPUT_MAX, HELPER_SEND_GAP_MS } from "./helperConfig";

/**
 * 도우미 대화 상태 + SSE 스트림 (aichat docs/69 §3-3 이벤트 계약).
 *
 * 메시지 형태: { key, id(서버 messageId|null), role:"user"|"assistant", text, blocks[], status, pending }
 *  - status: "OK" | "UNAVAILABLE" | "QUOTA"
 *  - pending: 스트리밍 중인 도우미 메시지
 *
 * 규칙
 *  - quick_replies: 한 메시지 안에서 뒤 블록이 앞 블록을 **대체**한다(서버가 병합본을 재전송할 수 있음).
 *  - 일일 제한: 20번째 답이 끝난 뒤 잠근다(quota.used ≥ limit) · QUOTA_EXCEEDED면 즉시 잠근다.
 *  - HELPER_UNAVAILABLE: 그 전에 온 정적 문구·버튼은 그대로 보이고 입력은 열어 둔다.
 *  - 429(3초 1회)·BUSY·INVALID_INPUT: 보낸 말을 거둬 입력창에 돌려주고 짧은 안내만 띄운다.
 */

let keySeq = 0;
const nextKey = () => `h${Date.now().toString(36)}_${(keySeq += 1)}`;

/** 서버 형태 → 렌더 형태. 문자열 칩(문서 초안 형식)도 객체로 승격. */
function normalizeBlock(block) {
  if (block?.type !== "quick_replies") return block;
  const items = (block.items || [])
    .map((it) => (typeof it === "string" ? { text: it, intent: null } : it))
    .filter((it) => it && typeof it.text === "string" && it.text.trim());
  return { ...block, items };
}

/** quick_replies는 메시지당 하나 — 새 것이 오면 이전 것을 지운다. */
export function mergeBlock(blocks, raw) {
  const block = normalizeBlock(raw);
  if (!block || !block.type) return blocks;
  if (block.type === "quick_replies") {
    return [...blocks.filter((b) => b.type !== "quick_replies"), block];
  }
  return [...blocks, block];
}

function normalizeBlocks(list) {
  return (Array.isArray(list) ? list : []).reduce(mergeBlock, []);
}

const validEmotion = (s) => (HELPER_EMOTIONS.includes(s) ? s : null);

export default function useHelperStream() {
  const [messages, setMessages] = useState([]);
  const [streaming, setStreaming] = useState(false);
  const [emotion, setEmotion] = useState(DEFAULT_EMOTION);
  const [statusText, setStatusText] = useState("");
  const [quota, setQuota] = useState(null); // { used, limit, resetAt }
  const [locked, setLocked] = useState(false); // 일일 제한
  const [disabled, setDisabled] = useState(false); // 킬 스위치·권한(스트림 중 DISABLED/NOT_ALLOWED)
  const [notice, setNotice] = useState(null);
  const [announce, setAnnounce] = useState("");
  const [draft, setDraft] = useState(""); // 입력창 — 패널이 닫혀도 유지

  const abortRef = useRef(null);
  const streamingRef = useRef(false);
  const lastSendRef = useRef(0);
  const quotaRef = useRef(null);
  const noticeTimer = useRef(null);

  useEffect(() => () => {
    abortRef.current?.abort();
    clearTimeout(noticeTimer.current);
  }, []);

  const flashNotice = useCallback((text) => {
    clearTimeout(noticeTimer.current);
    setNotice(text);
    noticeTimer.current = setTimeout(() => setNotice(null), 4000);
  }, []);

  const applyQuota = useCallback((q) => {
    if (!q || typeof q.limit !== "number") return;
    quotaRef.current = q;
    setQuota(q);
  }, []);

  /** GET /helper/session · POST /helper/session/reset 응답으로 패널 복원 */
  const hydrate = useCallback((session) => {
    abortRef.current?.abort();
    streamingRef.current = false;
    setStreaming(false);
    setStatusText("");
    setDisabled(false);
    const list = (session?.messages || []).map((m) => ({
      key: m.id || nextKey(),
      id: m.role === "assistant" ? (m.id ?? null) : null,
      role: m.role === "user" ? "user" : "assistant",
      text: m.text || "",
      blocks: normalizeBlocks(m.blocks),
      status: m.status || "OK",
      pending: false,
    }));
    setMessages(list);
    const q = session?.quota || null;
    quotaRef.current = q;
    setQuota(q);
    setLocked(Boolean(q && q.used >= q.limit));
    // 재진입은 늘 기본 표정으로 — 지난 턴의 '난처함'이 남아 있으면 맞이가 어색하다
    setEmotion(DEFAULT_EMOTION);
  }, []);

  /**
   * @returns {Promise<{sent:boolean, restore?:string}>} restore = 입력창에 되돌릴 원문
   */
  const send = useCallback(async (raw, { intent = null, context } = {}) => {
    const text = (raw || "").trim();
    if (!text || streamingRef.current || disabled) return { sent: false };
    if (locked) return { sent: false };
    if (text.length > HELPER_INPUT_MAX) { flashNotice(COPY.invalid); return { sent: false, restore: raw }; }
    const now = Date.now();
    if (now - lastSendRef.current < HELPER_SEND_GAP_MS) { flashNotice(COPY.slowDown); return { sent: false, restore: raw }; }
    lastSendRef.current = now;

    const userKey = nextKey();
    const asstKey = nextKey();
    setMessages((ms) => [
      ...ms,
      { key: userKey, id: null, role: "user", text, blocks: [], status: "OK", pending: false },
      { key: asstKey, id: null, role: "assistant", text: "", blocks: [], status: "OK", pending: true },
    ]);
    streamingRef.current = true;
    setStreaming(true);
    setStatusText("");
    setNotice(null);
    setEmotion("THINKING");

    const patch = (fn) => setMessages((ms) => ms.map((m) => (m.key === asstKey ? fn(m) : m)));
    const drop = () => setMessages((ms) => ms.filter((m) => m.key !== userKey && m.key !== asstKey));

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let errCode = null;
    let doneId = null;
    let finalText = "";
    let httpStatus = 200;

    try {
      const res = await streamHelperMessage(
        { message: text, intent: intent || null, context: context || null },
        ({ event, data }) => {
          switch (event) {
            case "quota": applyQuota(data); break;
            case "emotion": { const s = validEmotion(data?.state); if (s) setEmotion(s); break; }
            case "status": setStatusText(typeof data?.text === "string" ? data.text : ""); break;
            case "text":
              if (typeof data?.delta === "string") {
                finalText += data.delta;
                patch((m) => ({ ...m, text: m.text + data.delta }));
                setStatusText("");
              }
              break;
            case "block":
              patch((m) => ({ ...m, blocks: mergeBlock(m.blocks, data) }));
              setStatusText("");
              break;
            case "error": errCode = data?.code || "HELPER_UNAVAILABLE"; break;
            case "done": doneId = data?.messageId ?? null; break;
            default: break;
          }
        },
        ctrl.signal,
      );
      if (!res.ok) httpStatus = res.status;
    } catch (e) {
      if (e?.name === "AbortError") {
        if (abortRef.current === ctrl) streamingRef.current = false; // 더 새 스트림의 플래그는 건드리지 않는다
        return { sent: false };
      }
      errCode = errCode || "HELPER_UNAVAILABLE";
    }

    streamingRef.current = false;
    setStreaming(false);
    setStatusText("");
    if (abortRef.current === ctrl) abortRef.current = null;

    // ── HTTP 단계 거절 ──
    if (httpStatus === 429) {
      drop();
      setEmotion(DEFAULT_EMOTION);
      flashNotice(COPY.slowDown);
      return { sent: false, restore: text };
    }
    if (httpStatus !== 200 && !errCode) errCode = "HELPER_UNAVAILABLE";

    // ── 스트림 안 오류 ──
    if (errCode === "BUSY" || errCode === "INVALID_INPUT") {
      drop();
      setEmotion(DEFAULT_EMOTION);
      flashNotice(errCode === "BUSY" ? COPY.busy : COPY.invalid);
      return { sent: false, restore: text };
    }
    if (errCode === "QUOTA_EXCEEDED") {
      patch((m) => ({ ...m, pending: false, status: "QUOTA", text: m.text || COPY.limitTitle }));
      const q = quotaRef.current;
      if (q) applyQuota({ ...q, used: Math.max(q.used, q.limit) });
      setLocked(true);
      setEmotion("TROUBLED");
      setAnnounce(finalText || COPY.limitTitle);
      return { sent: true };
    }
    if (errCode === "DISABLED" || errCode === "NOT_ALLOWED") {
      patch((m) => ({ ...m, pending: false, status: "UNAVAILABLE", text: m.text || COPY.disabled }));
      setDisabled(true);
      setEmotion("TROUBLED");
      setAnnounce(COPY.disabled);
      return { sent: true };
    }
    if (errCode || !doneId) {
      // HELPER_UNAVAILABLE 또는 done 없이 끊김 — 이미 온 정적 문구·버튼은 남긴다
      patch((m) => ({ ...m, pending: false, status: "UNAVAILABLE", text: m.text || COPY.unavailable }));
      setEmotion("TROUBLED");
      setAnnounce(finalText || COPY.unavailable);
      return { sent: true };
    }

    patch((m) => ({ ...m, id: doneId, pending: false }));
    setAnnounce(finalText);
    const q = quotaRef.current;
    if (q && q.used >= q.limit) setLocked(true);
    return { sent: true };
  }, [applyQuota, disabled, flashNotice, locked]);

  const abort = useCallback(() => { abortRef.current?.abort(); }, []);

  return {
    messages, streaming, emotion, statusText, quota, locked, disabled, notice, announce,
    hydrate, send, abort, flashNotice, draft, setDraft,
  };
}
