import { useId } from "react";
import { axisMeta, dialPhrase } from "./copy";
import { FOCUS } from "./parts";

/**
 * [스토리 시뮬레이터] 마음 다이얼 — 히로인의 관계 수치 하나를 돌려 놓는다(docs/73 B-2).
 *
 * 표기는 항상 "지금 값 → 놓은 값"(의존 18 → 90). "+90"은 90만큼 오른 것으로 읽힌다(크리틱 지적).
 * 지금 값에서 15 안쪽이면 "지금과 비슷해요" — 비튼 것으로 치지 않는다.
 * 축은 서버가 준 materials.dials 그대로(친밀·호감·의존·장난기·신뢰). 시크릿 축은 서버가 안 준다(E-6).
 */
export default function DialControl({ dials = [], axisIdx, value, onAxis, onValue, name }) {
  const id = useId();
  const dial = axisIdx != null ? dials[axisIdx] : null;
  const meta = axisMeta(dial);
  const phrase = dial ? dialPhrase(dial, value, name) : null;

  return (
    <div className={`p-3 rounded-lc-1 border ${dial && phrase ? "border-lc-teal/60 bg-lc-teal/5" : "border-lc-line bg-lc-surface/70"}`}>
      <p className="flex items-baseline gap-2 text-lc-ui font-bold text-lc-tx0">
        마음 다이얼 <small className="text-lc-meta font-normal text-lc-tx2">{name ? `${name}의 마음 하나를 돌려 놓아요` : "마음 하나를 돌려 놓아요"}</small>
      </p>
      <div role="group" aria-label="돌릴 마음" className="flex flex-wrap gap-1.5 mt-2.5">
        {dials.map((d, i) => {
          const m = axisMeta(d);
          const on = i === axisIdx;
          return (
            <button
              key={d.axis || d.label}
              type="button"
              aria-pressed={on}
              onClick={() => onAxis(i)}
              className={`min-h-lc-tap px-3.5 rounded-full border text-lc-chip transition-colors duration-150 ${FOCUS} ${on ? "" : "border-lc-line text-lc-tx0 hover:bg-lc-surface2"}`}
              style={on ? { borderColor: m.color, color: m.color, background: `color-mix(in srgb, ${m.color} 14%, transparent)` } : undefined}
            >
              {d.label}
            </button>
          );
        })}
      </div>

      {dial ? (
        <>
          <div className="relative mt-2 pb-6">
            <input
              id={id}
              type="range"
              min={-100}
              max={100}
              step={5}
              value={value}
              onChange={(e) => onValue(Number(e.target.value))}
              aria-label={`${dial.label}을 얼마로 놓을까요`}
              aria-valuetext={`${value}, 지금은 ${dial.current}. ${phrase || "지금과 비슷해요"}`}
              className={`w-full h-11 cursor-pointer ${FOCUS}`}
              style={{ accentColor: meta.color }}
            />
            {/* 지금 값 눈금 — 슬라이더 손잡이 폭(약 16px)만큼 양끝을 비운다 */}
            <span
              aria-hidden="true"
              className="absolute top-10 -translate-x-1/2 text-lc-meta text-lc-tx2 whitespace-nowrap pointer-events-none"
              style={{ left: `calc(8px + (100% - 16px) * ${(dial.current + 100) / 200})` }}
            >
              ▲ 지금 {dial.current}
            </span>
          </div>
          <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 mt-1" aria-live="polite">
            <b className="text-[20px] font-extrabold tabular-nums" style={{ color: meta.color }}>
              {dial.label} {dial.current} → {value}
            </b>
            <span className={`font-lc-serif text-lc-ui ${phrase ? "text-lc-tx0" : "text-lc-tx1"}`}>{phrase || "지금과 비슷해요 — 더 돌려 보세요"}</span>
          </p>
        </>
      ) : (
        <p className="mt-2 text-lc-meta text-lc-tx2">마음을 하나 고르면 돌릴 수 있어요.</p>
      )}
    </div>
  );
}
