import { useState } from "react";
import { ArrowRight, Link2, Loader2, Moon, RotateCcw } from "lucide-react";
import { Notice, Overlay } from "../../design/ui";
import { nameSubject, nameTopic, premiseBody } from "./copy";
import { FOCUS, SimButton } from "./parts";

/**
 * [스토리 시뮬레이터] 끝 카드 → 남기는 방법 세 갈래. 정본 aichat docs/73 B-5 · 목업 ⑤⑥.
 *
 * 끝 카드: 외전 제목 · 궁금했던 것 → 답 한 줄 + 근거 대사 · (걸었으면) 예상 적중 · 가정 속에서 움직인 마음(참고).
 *          물음이 없던 가정(직접 쓰기에서 비워 둔 것)은 "이 가정에서 드러난 것" 한 줄(§H-1).
 * 세 갈래: 있었던 일로(흰색 — 청록은 만약에 전용) / 꿈으로 남기기(보라) / 없던 일로(회색).
 *          "있었던 일로"를 못 고르면 그 이유를 흐리게 하지 않고 적는다(D-1 "접근성" 행 — 3.8:1이었다).
 */
const FATES = {
  CANON: { color: "#f5f3fc", icon: Link2, title: "있었던 일로", go: "있었던 일로 하고 본편으로" },
  DREAM: { color: "#c9a6ff", icon: Moon, title: "꿈으로 남기기", go: "꿈으로 남기고 본편으로" },
  DISCARD: { color: "#c3c6d6", icon: RotateCcw, title: "없던 일로", go: "없던 일로 하고 본편으로" },
};

export default function EndSheet({ open, onClose, view, heroineName, onResolve }) {
  const [step, setStep] = useState("end");
  const [pick, setPick] = useState("DREAM");
  const [st, setSt] = useState({ busy: false, error: null });
  const r = view?.result || {};
  const name = heroineName || "그 애";
  const subj = nameSubject(heroineName);
  const canon = !!view?.canonEligible;
  const hasQ = !!view?.question;
  const moves = (r.statMoves || []).filter((m) => m && m.from !== m.to);

  const go = async () => {
    if (st.busy) return;
    setSt({ busy: true, error: null });
    const res = await onResolve?.(pick);
    if (res && res.error) setSt({ busy: false, error: res.error });
  };

  const footer = step === "end" ? (
    <SimButton block onClick={() => setStep("fate")}>남기는 방법 고르기<ArrowRight size={17} aria-hidden="true" /></SimButton>
  ) : (
    <div className="space-y-2">
      {st.error ? <Notice tone="error" title="남기지 못했어요">{st.error}</Notice> : null}
      <div className="flex gap-2">
        <SimButton variant="secondary" onClick={() => setStep("end")} disabled={st.busy}>끝 카드</SimButton>
        <SimButton block onClick={go} disabled={st.busy} aria-busy={st.busy || undefined} className="flex-1">
          {st.busy ? <Loader2 size={17} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : null}
          {st.busy ? "남기는 중…" : FATES[pick].go}
        </SimButton>
      </div>
    </div>
  );

  return (
    <Overlay
      open={open}
      onClose={st.busy ? () => {} : onClose}
      title={step === "end" ? "이야기가 끝났어요" : "이 이야기를 어떻게 할까요"}
      footer={footer}
      widthClass="w-[min(520px,94vw)]"
    >
      {step === "end" ? (
        <div className="pt-1 text-center">
          <p className="text-lc-meta font-bold tracking-wide text-lc-teal">만약에 · 끝</p>
          <h3 className="mt-2 font-lc-serif text-[23px] leading-snug font-bold text-lc-tx0">{r.title || "이름 없는 외전"}</h3>
          <p className="mt-1 text-lc-meta text-lc-tx2">{[view?.placeName, view?.turn != null ? `${view.turn}턴` : null].filter(Boolean).join(" · ")}</p>
          <p className="mt-3 font-lc-serif text-lc-chip font-normal text-lc-tx1">만약에, {premiseBody(view?.premiseText)}</p>

          <div className="mt-4 p-3.5 rounded-lc-2 border border-lc-teal/30 bg-lc-teal/5 text-left">
            {hasQ ? (
              <p className="text-lc-chip font-normal text-lc-tx1"><b className="mr-1.5 font-bold text-lc-teal">궁금했던 것</b>{view.question}</p>
            ) : (
              <p className="text-lc-chip font-bold text-lc-teal">이 가정에서 드러난 것</p>
            )}
            {r.answer ? (
              <div className="mt-2 font-lc-serif text-[16px] leading-relaxed text-lc-tx0">
                <p>{r.answer}</p>
                {r.evidence ? <p className="mt-1 italic text-[#dcc1e9]">{r.evidence}</p> : null}
              </div>
            ) : (
              <div className="mt-2">
                <p className="font-lc-serif text-[16px] text-lc-tx0">{hasQ ? "답이 나오기 전에 이야기를 멈췄어요." : "이번에는 한 줄로 정리하지 못했어요."}</p>
                <p className="mt-1 text-lc-chip font-normal text-lc-tx1">멈춘 데까지 꿈으로 남기거나 없던 일로 돌릴 수 있어요.</p>
              </div>
            )}
            {r.betHit != null && view?.bet ? (
              r.betHit ? (
                <span className="inline-flex items-center mt-2.5 min-h-[30px] px-3 rounded-full bg-lc-teal text-lc-meta font-extrabold text-lc-ink">예상 적중 · {view.bet}</span>
              ) : (
                <span className="inline-flex items-center mt-2.5 min-h-[30px] px-3 rounded-full border border-lc-line-strong text-lc-meta font-bold text-lc-tx1">내 예상은 ‘{view.bet}’ · 빗나갔어요</span>
              )
            ) : null}
            {moves.length ? (
              <div className="flex flex-wrap items-center gap-1.5 mt-3 text-lc-meta text-lc-tx2">
                <span>가정 속에서 움직인 마음</span>
                {moves.map((m) => (
                  <span key={m.label} className="inline-flex items-center min-h-[28px] px-2.5 rounded-full border border-lc-line font-semibold text-lc-tx1 tabular-nums">
                    {m.label} {m.from} → {m.to}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="pt-1 space-y-2">
          <p className="text-lc-chip font-normal text-lc-tx1">어느 쪽을 골라도 외전은 보관함에 남아 다시 읽을 수 있어요.</p>
          <div role="group" aria-label="남기는 방법" className="flex flex-col gap-2">
            <Fate id="CANON" pick={pick} setPick={setPick} disabled={!canon}>
              {canon ? (
                <>
                  <p>본편에서 실제로 일어난 일이 돼요.</p>
                  <ul className="mt-1.5 text-lc-meta text-lc-tx1 list-none">
                    <li>· 대화가 본편 기록에 이어 붙어요</li>
                    <li>· {name}의 기억에 남아요</li>
                    <li>· 움직인 마음이 반영돼요 (마음마다 최대 ±5)</li>
                  </ul>
                </>
              ) : (
                <p className="text-lc-tx0">{String(view?.canonBlockedReason || "이 이야기는 본편에 이어 붙일 수 없어요").replace(/[.\s]+$/, "")}. 꿈으로는 남길 수 있어요.</p>
              )}
            </Fate>
            <Fate id="DREAM" pick={pick} setPick={setPick}>
              <p>{subj} 이 이야기를 꿈으로 기억해요. 언젠가 본편에서 먼저 꺼낼지도 몰라요.</p>
              <ul className="mt-1.5 text-lc-meta text-lc-tx1 list-none">
                <li>· {name}의 기억에 한 줄</li>
                <li>· 관계 수치·장소·시간은 그대로</li>
              </ul>
              {pick === "DREAM" && r.dreamLine ? (
                <p className="mt-2 px-2.5 py-2 rounded-[10px] border-l-2 border-lc-thought bg-lc-ink/50 font-lc-serif text-lc-chip font-normal leading-relaxed text-lc-tx0">{r.dreamLine}</p>
              ) : null}
            </Fate>
            <Fate id="DISCARD" pick={pick} setPick={setPick}>
              <p>본편에는 아무것도 남지 않아요. {nameTopic(heroineName)} 이 일을 몰라요.</p>
            </Fate>
          </div>
        </div>
      )}
    </Overlay>
  );
}

function Fate({ id, pick, setPick, disabled = false, children }) {
  const f = FATES[id];
  const Icon = f.icon;
  const on = pick === id && !disabled;
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={() => setPick(id)}
      className={
        `flex items-start gap-3 w-full p-3 rounded-lc-2 border text-left transition-colors duration-150 ${FOCUS} ` +
        (disabled ? "border-dashed border-lc-line bg-lc-surface/35 cursor-not-allowed" : on ? "" : "border-lc-line bg-lc-surface/70 hover:bg-lc-surface2")
      }
      style={on ? { borderColor: f.color, background: `color-mix(in srgb, ${f.color} 12%, rgba(27,33,52,0.7))` } : undefined}
    >
      <span
        className={`flex-none grid place-items-center w-10 h-10 rounded-lc-1 ${disabled ? "opacity-55 bg-white/5" : on ? "" : "bg-white/5"}`}
        style={on ? { background: f.color, color: "#16122a" } : undefined}
      >
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0 text-lc-chip font-normal leading-relaxed text-lc-tx1">
        <b className={`block text-[15.5px] font-extrabold text-lc-tx0 ${disabled ? "opacity-55" : ""}`}>{f.title}</b>
        {children}
      </span>
    </button>
  );
}
