import { useEffect, useId, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { LIMIT, dialStartValue, freeExamples } from "./copy";
import { TRANSITION, useStageMotion } from "./motion";
import { FOCUS, IfHead, SimSegment } from "./parts";
import DialControl from "./DialControl";
import StoryKind from "./StoryKind";

/**
 * [스토리 시뮬레이터] 직접 쓰기 — 상황 한 칸(300자) + 시작 자리 두 갈래 + 궁금한 것(선택 80자)
 * + (다른 상황일 때만) 마음 다이얼 접이. 정본 aichat docs/73 §H-1.
 *
 * 시작 자리를 유저가 고르게 하는 이유(§H-1 원문): "있었던 일로"가 되는지를 LLM이 판정하지 않게 한다.
 */
const ANCHORS = [
  { id: "HERE", label: "지금 이 장면에서 이어서" },
  { id: "ELSEWHERE", label: "전혀 다른 상황으로" },
];
const ROTATE_MS = 3600;

export default function ComposeFree({ value, onChange, name, dials, error }) {
  const { reduce } = useStageMotion();
  const textId = useId();
  const qId = useId();
  const examples = useMemo(() => freeExamples(name), [name]);
  const [exIdx, setExIdx] = useState(0);
  const typing = value.text.length > 0;
  useEffect(() => {
    if (typing) return undefined;
    const t = setInterval(() => setExIdx((i) => (i + 1) % examples.length), ROTATE_MS);
    return () => clearInterval(t);
  }, [typing, examples.length]);

  const set = (patch) => onChange({ ...value, ...patch });
  const elsewhere = value.anchor === "ELSEWHERE";
  const canDial = elsewhere && dials.length > 0;
  const textLen = value.text.length;
  const qLen = value.question.length;

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={textId} className="block">
          <IfHead className="text-[24px] leading-tight" />
          <span className="sr-only">다음에 이어질 상황을 써 주세요</span>
        </label>
        <div className="relative mt-2">
          <textarea
            id={textId}
            value={value.text}
            maxLength={LIMIT.free}
            rows={4}
            onChange={(e) => set({ text: e.target.value.slice(0, LIMIT.free) })}
            placeholder={examples[exIdx]}
            aria-describedby={`${textId}-count`}
            aria-invalid={error ? true : undefined}
            className={
              "w-full resize-none p-3.5 pb-7 rounded-lc-2 border bg-lc-ink/50 font-lc-serif text-[16.5px] leading-relaxed text-lc-tx0 placeholder:text-lc-tx2 outline-none transition-colors duration-150 " +
              (error ? "border-lc-danger/70" : "border-lc-teal/30 focus:border-lc-teal")
            }
          />
          <span
            id={`${textId}-count`}
            className={`absolute right-3 bottom-2 text-[12.5px] tabular-nums ${textLen >= LIMIT.free ? "text-lc-danger" : "text-lc-tx2"}`}
          >
            {textLen}/{LIMIT.free}
          </span>
        </div>
        {error ? <p role="alert" className="mt-1.5 text-lc-meta font-bold text-lc-danger">{error}</p> : null}
      </div>

      <div>
        <p className="mb-1.5 text-lc-meta font-bold text-lc-tx2">어디서 시작할까요</p>
        <SimSegment items={ANCHORS} value={value.anchor} onChange={(id) => set({ anchor: id })} label="시작 자리" />
        <div className="mt-2">
          <StoryKind canon={!elsewhere} />
        </div>
      </div>

      <div>
        <label htmlFor={qId} className="block mb-1.5 text-lc-meta font-bold text-lc-tx2">궁금한 것 (선택)</label>
        <div className="relative">
          <input
            id={qId}
            type="text"
            value={value.question}
            maxLength={LIMIT.freeQuestion}
            onChange={(e) => set({ question: e.target.value.slice(0, LIMIT.freeQuestion) })}
            placeholder="예: 먼저 약한 소리를 하는 건 누구일까?"
            className="w-full h-[48px] pl-3.5 pr-16 rounded-lc-1 border border-lc-line-strong bg-lc-ink/50 text-[16px] text-lc-tx0 placeholder:text-lc-tx2 outline-none focus:border-lc-teal"
          />
          <span aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 text-[12.5px] tabular-nums text-lc-tx2">{qLen}/{LIMIT.freeQuestion}</span>
        </div>
        <p className="mt-1.5 text-lc-meta text-lc-tx2">적어 두면 그 답이 나왔을 때 이야기가 끝나요. 비워 두면 최대 8턴까지 흘러가요.</p>
      </div>

      {canDial ? (
        <div className="rounded-lc-2 border border-lc-line">
          <button
            type="button"
            aria-expanded={value.dialOn}
            onClick={() => set({ dialOn: !value.dialOn })}
            className={`w-full flex items-center gap-2 min-h-lc-tap px-3.5 rounded-lc-2 text-left text-lc-ui font-bold text-lc-tx0 ${FOCUS}`}
          >
            <span className="flex-1">마음도 돌려 놓기 <span className="font-normal text-lc-tx2">(선택)</span></span>
            <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${value.dialOn ? "rotate-180" : ""}`} />
          </button>
          <AnimatePresence initial={false}>
            {value.dialOn ? (
              <motion.div
                key="dial"
                initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                animate={reduce ? { opacity: 1 } : { height: "auto", opacity: 1 }}
                exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={TRANSITION.quick}
                className="overflow-hidden"
              >
                <div className="px-2 pb-2">
                  <DialControl
                    dials={dials}
                    axisIdx={value.axisIdx}
                    value={value.dialValue}
                    onAxis={(i) => set({ axisIdx: i, dialValue: value.axisIdx === i ? value.dialValue : dialStartValue(dials[i].current) })}
                    onValue={(v) => set({ dialValue: v })}
                    name={name}
                  />
                  <p className="mt-2 px-1 text-lc-meta text-lc-tx2">서버가 글에서 마음을 짐작하지 않아요. 돌려 놓은 값만 가정에 들어가요.</p>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}
    </div>
  );
}
