import { STAGGER, EASE, DUR } from "../../design/motion";

/** [로비 개편 R3] 새 로비 공용 값·헬퍼 (부품은 lobby2Ui.jsx). */

export const RATE_LIMIT_MSG = "지금은 찾는 분이 많아요, 잠시 후 다시 만나요";

/** 차례로 올라오는 등장 — 구획·카드 공용. i는 순번. */
export const rise = (i = 0, step = STAGGER.list) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: DUR.line, ease: EASE.out, delay: Math.min(i, 10) * step },
});

/** 캐릭터 색으로 만든 바탕 — 그림이 오기 전에도, 그림이 없어도 성립한다. */
export const castBackdrop = (art) => ({
  "--cast": art.accent,
  "--cast-glow": art.glow,
  backgroundImage: `radial-gradient(120% 90% at 50% 0%, ${art.glow}cc 0%, ${art.glow}55 38%, transparent 72%), linear-gradient(160deg, #262d45, #141827 78%)`,
});
