import { useEffect, useRef, useState } from "react";
import { motion as Motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ArrowUp, Flag, LifeBuoy, RotateCcw, X } from "lucide-react";
import BottomSheet from "../mobile/BottomSheet";
import HelperLoop from "./HelperLoop";
import { HelperBlock, QuickReplyBar, RichText } from "./HelperBlocks";
import {
  COPY, GREETING_CHIPS, GREETING_LINES, HELPER_INPUT_MAX, HELPER_NAME, HELPER_ROLE, HELPER_ROLE_LINE,
} from "./helperConfig";

/**
 * 도우미 패널 (aichat docs/69 §6·§9-2 · 목업 데스크톱/모바일 패널).
 *
 * 데스크톱(≥768): **비모달** 사이드 패널 — 로비를 덮지 않고 오른쪽 아래에 붙는다. 열리면 입력창에
 *   포커스, Esc·닫기 버튼으로 도크로 접힌다(포커스는 도크로 복귀 — HelperRoot).
 * 모바일(<768): 공용 BottomSheet(maxHeight 92vh — 기본 85vh 아님). 포커스 트랩·Esc·드래그 닫기는 시트 몫.
 *
 * S1 첫 인사는 **정적**(LLM 미호출·차감 없음) — 항상 대화 맨 위에 있고, 대화가 없을 때만 인사 칩 4개.
 * 빠른 답 칩은 **가장 최근 도우미 메시지의 것만** 입력창 위 바에 그린다.
 */

const quotaLeft = (q) => (q ? Math.max(0, q.limit - q.used) : null);

function Bubble({ who, children }) {
  return who === "user" ? (
    <div className="max-w-[88%] self-end whitespace-pre-wrap break-words rounded-2xl rounded-tr-[5px] border border-lobby-accent/25 bg-lobby-accent/[0.16] px-[13px] py-[9px] text-sm leading-relaxed text-lobby-tx0">
      {children}
    </div>
  ) : (
    <div className="max-w-[88%] self-start break-words rounded-2xl rounded-tl-[5px] border border-white/[0.09] bg-lobby-surface2 px-[13px] py-[9px] text-sm leading-relaxed text-lobby-tx0">
      {children}
    </div>
  );
}

function Typing({ text }) {
  return (
    <div className="flex items-center gap-2 self-start rounded-[14px] border border-dashed border-white/[0.12] bg-white/[0.03] px-3 py-2 text-[12.5px] text-lobby-tx1">
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-1.5 w-1.5 animate-pulse rounded-full bg-lobby-accent" style={{ animationDelay: `${i * 0.2}s` }} />
        ))}
      </span>
      {text}
    </div>
  );
}

/** D-17 답변 신고 — 작고 조용하게(마스코트 발화라 경로는 필요하지만 소음이면 안 된다). */
function ReportControl({ message, onReport }) {
  const [stage, setStage] = useState("idle"); // idle | form | sending | done | error
  const [reason, setReason] = useState("");
  if (stage === "done") return <p className="self-start pl-1 text-[12.5px] text-lobby-tx2">신고가 접수됐어요. 확인 후 조치할게요.</p>;
  if (stage === "idle") {
    return (
      <button
        type="button"
        onClick={() => setStage("form")}
        className="-mt-1 inline-flex min-h-8 items-center gap-1 self-start rounded-full px-1.5 text-[12.5px] text-lobby-tx2 opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100"
        aria-label="이 답변 신고하기"
      >
        <Flag size={11} aria-hidden="true" />신고
      </button>
    );
  }
  const submit = async () => {
    setStage("sending");
    try { await onReport(message, reason); setStage("done"); } catch { setStage("error"); }
  };
  return (
    <div className="max-w-[88%] self-start rounded-xl border border-white/[0.09] bg-lobby-bg/60 p-2.5 text-[12.5px] text-lobby-tx1">
      <p>이 답변을 운영팀에 신고할까요?</p>
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={300}
        placeholder="이유(선택)"
        className="mt-1.5 w-full rounded-lg border border-white/[0.12] bg-white/[0.03] px-2.5 py-1.5 text-[12.5px] text-lobby-tx0 outline-none placeholder:text-lobby-tx2 focus:border-lobby-accent/50"
      />
      {stage === "error" && <p className="mt-1 text-rose-300">신고를 보내지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
      <div className="mt-2 flex gap-1.5">
        <button type="button" onClick={submit} disabled={stage === "sending"} className="min-h-8 rounded-full bg-white/10 px-3 font-medium text-lobby-tx0 hover:bg-white/15 disabled:opacity-50">
          {stage === "sending" ? "보내는 중…" : "신고하기"}
        </button>
        <button type="button" onClick={() => { setStage("idle"); setReason(""); }} className="min-h-8 rounded-full px-3 text-lobby-tx1 hover:text-lobby-tx0">
          취소
        </button>
      </div>
    </div>
  );
}

function PanelBody({
  mobile, helper, onClose, onReset, onSend, onPickChip, onAction, onReport, onOpenSupport, onBrowse, inputRef,
}) {
  // draft는 훅 소유 — 패널을 닫았다 열어도 쓰던 말이 남는다
  const { messages, streaming, emotion, statusText, quota, locked, disabled, notice, announce, draft, setDraft } = helper;
  const listRef = useRef(null);
  const stickRef = useRef(true);
  const left = quotaLeft(quota);

  // 새 내용이 오면 바닥에 붙어 있을 때만 따라 내려간다(위로 올려 읽는 중이면 끌어내리지 않음)
  useEffect(() => {
    const el = listRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, statusText, notice, locked]);
  const onListScroll = () => {
    const el = listRef.current;
    if (el) stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const chips = messages.length === 0
    ? GREETING_CHIPS.map((c) => ({ text: c.text, intent: null, featured: c.featured, kind: c.kind }))
    : (lastAssistant && !lastAssistant.pending
      ? (lastAssistant.blocks.find((b) => b.type === "quick_replies")?.items || [])
      : []);

  const submit = async (e) => {
    e?.preventDefault();
    if (!draft.trim()) return;
    const text = draft;
    setDraft("");
    stickRef.current = true;
    const r = await onSend(text);
    if (r?.restore) setDraft((cur) => (cur.trim() ? cur : r.restore)); // 그 사이 새로 쓴 말은 덮지 않는다
  };
  const pick = (chip) => { stickRef.current = true; onPickChip(chip); };

  const inputOff = locked || disabled;
  const placeholder = locked ? COPY.placeholderLocked : disabled ? COPY.placeholderDisabled : COPY.placeholder;

  return (
    <>
      {/* ── 상단 배너: 감정 루프 + 이름·역할 + 남은 횟수 ── */}
      <div className={`relative flex-none ${mobile ? "h-[200px]" : "h-[240px]"}`}>
        <HelperLoop emotion={emotion} variant="banner" className="absolute inset-0" />
        <div className="absolute right-2.5 top-2.5 z-[3] flex gap-1.5">
          <button
            type="button"
            onClick={onReset}
            disabled={streaming}
            title="새 대화"
            aria-label="새 대화 시작"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.14] bg-lobby-bg/60 text-lobby-tx1 backdrop-blur-md transition-colors hover:text-white disabled:opacity-40"
          >
            <RotateCcw size={15} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.14] bg-lobby-bg/60 text-lobby-tx1 backdrop-blur-md transition-colors hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
        <div className="absolute bottom-2.5 left-4 right-3 z-[2] flex items-end justify-between gap-2.5">
          <div className="min-w-0">
            <h2 id="helper-panel-title" className="text-[17px] font-bold tracking-tight text-lobby-tx0">{HELPER_NAME}</h2>
            <p className="truncate text-xs text-lobby-tx1">{HELPER_ROLE_LINE}</p>
          </div>
          {quota && (
            <span className="flex-none whitespace-nowrap rounded-full border border-white/[0.12] bg-lobby-bg/70 px-[9px] py-[3px] text-xs text-lobby-tx1" title={`하루 ${quota.limit}번까지, 매일 0시에 다시 채워져요`}>
              오늘 <b className={left <= 3 ? "text-orange-400" : "text-lobby-tx0"}>{left}</b>/{quota.limit}
            </span>
          )}
        </div>
      </div>

      {/* ── 대화 ── */}
      <div
        ref={listRef}
        onScroll={onListScroll}
        role="log"
        aria-label={`${HELPER_NAME}와의 대화`}
        aria-live="off"
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 pb-2 pt-3.5 custom-scrollbar [&>*]:flex-shrink-0"
      >
        {GREETING_LINES.map((line) => <Bubble key={line} who="helper">{line}</Bubble>)}

        {messages.map((m) => {
          if (m.role === "user") return <Bubble key={m.key} who="user">{m.text}</Bubble>;
          const blocks = m.blocks.filter((b) => b.type !== "quick_replies");
          const empty = !m.text && blocks.length === 0;
          return (
            <div key={m.key} className="flex flex-col gap-2.5">
              {m.text && <Bubble who="helper"><RichText text={m.text} /></Bubble>}
              {blocks.map((b, i) => <HelperBlock key={`${m.key}-b${i}`} block={b} onAction={onAction} />)}
              {m.pending && (empty || statusText) && <Typing text={statusText || COPY.thinking} />}
              {m.status === "QUOTA" && quota && (
                <p className="self-center px-2 text-[12.5px] text-lobby-tx2">— {COPY.limitSys(quota.limit)} —</p>
              )}
              {!m.pending && m.id && m.status === "OK" && <ReportControl message={m} onReport={onReport} />}
            </div>
          );
        })}

        {notice && <p className="self-center px-2 text-center text-[12.5px] text-lobby-tx1" role="status">{notice}</p>}
      </div>

      {/* ── 일일 제한(S8) — 여전히 되는 것을 같이 알린다 ── */}
      {locked && (
        <div className="mx-3 mb-2.5 flex-none rounded-2xl border border-white/[0.12] bg-lobby-bg/55 px-3.5 py-3 text-[13px]">
          <p className="font-semibold text-lobby-tx0">{COPY.limitTitle}</p>
          <p className="mt-0.5 text-[12.5px] text-lobby-tx1">{COPY.limitBody}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={onBrowse} className="inline-flex min-h-9 items-center rounded-full border border-white/[0.16] bg-white/[0.04] px-3 text-[12.5px] font-medium text-lobby-tx0 hover:bg-white/[0.08]">
              캐릭터 둘러보기
            </button>
            <button type="button" onClick={onOpenSupport} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-white/[0.16] bg-white/[0.04] px-3 text-[12.5px] font-medium text-lobby-tx0 hover:bg-white/[0.08]">
              <LifeBuoy size={13} aria-hidden="true" />도움말·문의 열기
            </button>
          </div>
        </div>
      )}

      {!inputOff && !streaming && <QuickReplyBar items={chips} onPick={pick} />}

      {/* ── 입력 ── */}
      <form onSubmit={submit} className={`flex flex-none items-center gap-2 border-t border-white/[0.07] px-3 pt-2.5 ${mobile ? "pb-3" : "pb-2"}`}>
        <label htmlFor="helper-input" className="sr-only">{`${HELPER_NAME}에게 보낼 말`}</label>
        <input
          id="helper-input"
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault(); }}
          maxLength={HELPER_INPUT_MAX}
          disabled={inputOff}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="send"
          className={`min-h-11 min-w-0 flex-1 rounded-[22px] border px-4 text-sm text-lobby-tx0 outline-none placeholder:text-lobby-tx2 focus:border-lobby-accent/50 ${
            inputOff ? "border-dashed border-white/[0.16] bg-white/[0.02]" : "border-white/[0.16] bg-lobby-bg/60"
          }`}
        />
        <button
          type="submit"
          disabled={inputOff || streaming || !draft.trim()}
          aria-label="보내기"
          className="flex h-11 w-11 flex-none items-center justify-center rounded-full text-[#252237] transition-opacity disabled:opacity-40"
          style={{ background: inputOff ? "rgba(255,255,255,.08)" : "linear-gradient(115deg,#d8c9fb,#b9d9e9)" }}
        >
          <ArrowUp size={18} strokeWidth={2.4} />
        </button>
      </form>
      {draft.length > HELPER_INPUT_MAX - 40 && !inputOff && (
        <p className="-mt-1 flex-none px-4 text-right text-xs text-lobby-tx2" aria-live="polite">{draft.length}/{HELPER_INPUT_MAX}</p>
      )}
      {!inputOff && <p className="flex-none px-3.5 pb-2 text-center text-[11.5px] text-lobby-tx2">{COPY.disclaimer}</p>}

      {/* 스크린리더 — 진행 상태와 완성된 답만 읽는다(스트리밍 조각마다 읽지 않게) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">{statusText}</div>
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announce}</div>
    </>
  );
}

export default function HelperPanel({ open, mobile, onClose, ...rest }) {
  const reduceMotion = useReducedMotion();
  const inputRef = useRef(null);
  const sectionRef = useRef(null);

  // 데스크톱: 열리면 입력창으로(모바일은 시트 자체에 포커스 — 키보드가 바로 튀어나오지 않게)
  useEffect(() => {
    if (open && !mobile) {
      // 입력이 잠겨(일일 제한·중단) disabled면 패널 자체로 — 포커스가 body로 떨어지지 않게
      const t = setTimeout(() => {
        const input = inputRef.current;
        if (input && !input.disabled) input.focus({ preventScroll: true });
        else sectionRef.current?.focus({ preventScroll: true });
      }, 60);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [open, mobile]);

  if (mobile) {
    return (
      <BottomSheet
        open={open}
        onClose={onClose}
        ariaLabel={`${HELPER_ROLE} ${HELPER_NAME}`}
        maxHeight="92vh"
        zIndex={45}
        className="h-[92vh] overflow-hidden"
        contentClassName="!overflow-hidden !p-0 flex flex-col"
      >
        <PanelBody mobile onClose={onClose} inputRef={inputRef} {...rest} />
      </BottomSheet>
    );
  }

  return (
    <AnimatePresence>
      {open && (
        <Motion.section
          ref={sectionRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="false"
          aria-labelledby="helper-panel-title"
          className="fixed bottom-6 right-6 z-[45] flex h-[min(700px,calc(100dvh-78px-48px))] w-[400px] max-w-[calc(100vw-48px)] flex-col overflow-hidden rounded-3xl outline-none border border-white/[0.14] bg-lobby-surface shadow-[0_24px_70px_rgba(4,8,20,.6)]"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.22 }}
          style={{ transformOrigin: "bottom right" }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !e.defaultPrevented) { e.stopPropagation(); onClose(); }
          }}
        >
          <PanelBody mobile={false} onClose={onClose} inputRef={inputRef} {...rest} />
        </Motion.section>
      )}
    </AnimatePresence>
  );
}
