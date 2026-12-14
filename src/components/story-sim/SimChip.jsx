import { motion } from "framer-motion";
import { pressable } from "./motion";
import { FOCUS } from "./parts";

/**
 * [스토리 시뮬레이터] 본편의 행동 칩 줄 맨 앞에 놓이는 「만약에…」 칩(docs/73 B-6).
 * 장면이 한 매듭 지어졌을 때만 그 줄이 뜬다 — 평소에는 조용히 있다.
 */
export function IfChip({ onClick }) {
  return (
    <motion.button
      type="button"
      data-sim="if-chip"
      onClick={onClick}
      {...pressable(false)}
      aria-label="만약에 — 지금까지의 이야기에서 갈라져 상황을 시뮬레이션해요"
      className={`min-h-lc-tap inline-flex items-center px-4 rounded-full border border-lc-teal/60 bg-lc-glass backdrop-blur-md font-lc-serif italic font-bold text-[14.5px] text-lc-teal transition-colors hover:bg-lc-teal/10 ${FOCUS}`}
    >
      만약에…
    </motion.button>
  );
}

/** 이름 줄의 "가정 속" 표지. */
export function SimTag() {
  return (
    <span className="flex-none px-2 py-0.5 rounded-full border border-lc-teal/45 bg-[rgba(10,24,30,0.6)] text-lc-meta font-bold text-lc-teal whitespace-nowrap">
      가정 속
    </span>
  );
}
