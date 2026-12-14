import { useState } from "react";
import { motion } from "framer-motion";
import { ChevronDown, Flag } from "lucide-react";
import { ACTS, actFill, premiseBody } from "./copy";
import { DUR, EASE, useStageMotion } from "./motion";
import { FOCUS } from "./parts";

/**
 * [스토리 시뮬레이터] 가정 속임을 무대가 보여 주는 것 — 겹쳐서 쓴다(하나만으로는 놓친다, docs/73 B-6).
 *   SimBackdrop : 무인도 그림 / 상상 배경(본편 배경을 흐리게 + 청록 톤) + 가장자리 청록 그늘
 *   SimFrame    : 무대 가장자리 청록 모서리 괄호 + 점선
 *   SimBand     : 상단 바 아래 "만약에, …" 한 줄(누르면 전문) + 3막 진행도 + n / 최대 8턴 + 여기까지
 */

const ISLAND = { dusk: "/sim/sim_island_dusk.jpg", night: "/sim/sim_island_night.jpg" };

/** 무인도 그림은 저녁·밤 두 장뿐이다(§H-2 — 1차는 무인도 2장만 실제 그림). */
const islandFor = (dayPart) => (dayPart === "NIGHT" ? ISLAND.night : ISLAND.dusk);

export function SimBackdrop({ view, dayPart }) {
  if (!view) return null;
  const island = String(view.specialId || "").toLowerCase() === "island";
  return (
    <div data-sim="backdrop" aria-hidden="true" className="absolute inset-0 z-0 pointer-events-none">
      {island ? (
        <img src={islandFor(dayPart)} alt="" className="absolute inset-0 w-full h-full object-cover" />
      ) : view.imagined ? (
        // 상상 배경 — 직접 쓴 장소마다 그림을 만드는 경로는 미확인이라 지금 배경을 흐리게 깐다(§H-1 "배경" 행)
        <div className="absolute inset-0 backdrop-blur-[14px] bg-[linear-gradient(180deg,rgba(156,206,212,0.22),rgba(16,38,43,0.35)_55%,rgba(12,15,26,0.5))]" />
      ) : null}
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_40%,transparent_45%,rgba(8,22,28,0.6)_100%),linear-gradient(180deg,rgba(156,206,212,0.10),transparent_30%)]" />
    </div>
  );
}

export function SimFrame() {
  const { reduce } = useStageMotion();
  const corners = [
    "left-0 top-0 border-r-0 border-b-0 rounded-tl-[14px]",
    "right-0 top-0 border-l-0 border-b-0 rounded-tr-[14px]",
    "left-0 bottom-0 border-r-0 border-t-0 rounded-bl-[14px]",
    "right-0 bottom-0 border-l-0 border-t-0 rounded-br-[14px]",
  ];
  const from = [[14, 14], [-14, 14], [14, -14], [-14, -14]];
  return (
    <div data-sim="frame" aria-hidden="true" className="absolute inset-[7px] z-30 pointer-events-none">
      <motion.div
        className="absolute inset-0 rounded-[20px] border border-dashed border-lc-teal/30"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: DUR.sheet, ease: EASE.standard }}
      />
      {corners.map((c, i) => (
        <motion.i
          key={c}
          className={`absolute w-[26px] h-[26px] border-2 border-lc-teal/90 ${c}`}
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: from[i][0], y: from[i][1] }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{ duration: DUR.enter, ease: EASE.out }}
        />
      ))}
    </div>
  );
}

export function SimBand({ view, onEnd, endDisabled = false, replay = false, closing = false }) {
  const { reduce } = useStageMotion();
  const [open, setOpen] = useState(false);
  if (!view) return null;
  const turn = view.turn ?? 0;
  const max = view.maxTurns ?? 8;
  const act = Math.min(3, Math.max(1, view.act ?? 1));
  const fill = actFill(act, turn, max);
  return (
    <div data-sim="band" className="absolute z-30 inset-x-3 flex justify-center pointer-events-none" style={{ top: "calc(max(env(safe-area-inset-top), 12px) + 54px)" }}>
    <motion.div
      className="w-full md:w-[min(640px,80vw)] flex flex-col gap-1.5"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DUR.cross, ease: EASE.out, delay: reduce ? 0 : DUR.quick }}
    >
      <div className="flex items-stretch gap-2 pointer-events-auto">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={`flex-1 min-w-0 flex items-center gap-2 min-h-lc-tap px-3 py-2 rounded-[14px] border border-lc-teal/40 bg-[rgba(10,24,30,0.72)] backdrop-blur-md text-left ${FOCUS}`}
        >
          <span className="flex-none font-lc-serif italic font-bold text-[14.5px] text-lc-teal">만약에,</span>
          <span className={`flex-1 min-w-0 text-[13.5px] leading-snug text-lc-tx0 ${open ? "" : "truncate"}`}>{premiseBody(view.premiseText)}</span>
          <ChevronDown size={15} aria-hidden="true" className={`flex-none text-lc-tx2 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {!replay && onEnd ? (
          <button
            type="button"
            onClick={onEnd}
            disabled={endDisabled}
            title={endDisabled ? "답을 받는 중이에요" : "이 이야기를 여기서 끝내요"}
            className={`flex-none flex items-center gap-1.5 min-h-lc-tap px-3.5 rounded-full border border-lc-teal/50 bg-[rgba(12,15,26,0.6)] backdrop-blur-md text-[13.5px] font-bold text-lc-teal whitespace-nowrap disabled:opacity-40 ${FOCUS}`}
          >
            <Flag size={14} aria-hidden="true" />여기까지
          </button>
        ) : null}
      </div>
      <div
        role="group"
        aria-label={replay ? "다시 읽는 중" : `진행도 ${ACTS[act - 1].label}, ${turn} / 최대 ${max}턴`}
        className="self-start flex items-center gap-2 w-full max-w-[420px] px-2.5 py-1 rounded-full bg-[rgba(10,24,30,0.6)] backdrop-blur-md text-lc-meta text-lc-tx1"
      >
        <span className="min-w-[34px] font-bold text-lc-teal whitespace-nowrap">{replay ? "외전" : ACTS[act - 1].label}</span>
        {fill.map((f, i) => (
          <span key={ACTS[i].n} aria-hidden="true" className="flex-1 h-1 rounded-sm bg-white/15 overflow-hidden">
            <motion.b
              className="block h-full rounded-sm bg-lc-teal"
              initial={false}
              animate={{ width: `${Math.round((replay ? 1 : f) * 100)}%` }}
              transition={{ duration: DUR.cross, ease: EASE.out }}
            />
          </span>
        ))}
        <span className="whitespace-nowrap tabular-nums">{replay ? "다시 읽는 중" : `${turn} / 최대 ${max}턴`}</span>
      </div>
      {view.imagined && String(view.specialId || "").toLowerCase() !== "island" && view.placeName ? (
        <span className="self-start px-2.5 py-0.5 rounded-full bg-[rgba(10,24,30,0.6)] text-lc-meta text-lc-tx1">상상 배경 · {view.placeName}</span>
      ) : null}
      {closing && !replay ? (
        <p role="status" className="self-start px-2.5 py-0.5 rounded-full bg-[rgba(10,24,30,0.72)] border border-lc-teal/40 text-lc-meta font-bold text-lc-teal">답이 보이기 시작했어요 · 다음 장면에서 매듭지어져요</p>
      ) : null}
    </motion.div>
    </div>
  );
}
