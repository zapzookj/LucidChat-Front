import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, Zap } from "lucide-react";
import { DUR, EASE, LOOP, SPRING, useStageMotion } from "../motion";

/**
 * [채팅 무대 4단계] 속마음 말풍선 — 캐릭터 머리 옆에 떠 있다가, 누르면 흔들리고 깨지며 풀린다.
 * 운영 InnerThoughtBubble과 같은 약속(visible · onUnlock · isUnlocking · unlocked)을 받는다.
 * 깨진 뒤의 속마음은 대사창의 "속마음" 탭에서 읽는다. (정본: aichat docs/70 결정 O-3 · 목업 .thought)
 */
export default function ThoughtBubble({ visible = false, onUnlock, isUnlocking = false, unlocked = false, cost = 1, mobile = false }) {
  const { reduce } = useStageMotion();
  // idle → crack → gone. visible이 바뀌면 처음으로 돌아간다(렌더 중 상태 맞추기).
  // busy: 풀기 요청이 실제로 나갔는지. 나갔다가 풀리지 않은 채 끝나면(실패) 말풍선을 되돌려 다시 누를 수 있게 한다.
  const [st, setSt] = useState({ visible, phase: "idle", busy: false });
  if (st.visible !== visible) setSt({ visible, phase: "idle", busy: false });
  else if (isUnlocking && !st.busy) setSt({ ...st, busy: true });
  else if (st.phase === "gone" && st.busy && !isUnlocking && !unlocked) setSt({ visible, phase: "idle", busy: false });
  const phase = st.visible === visible ? st.phase : "idle";
  const setPhase = (p) => setSt((s) => ({ ...s, visible, phase: p }));
  const timer = useRef(0);

  // 장면이 바뀌면(visible) 걸어 둔 풀기 호출을 거둔다 — 다른 턴에 대고 풀지 않는다.
  useEffect(() => () => clearTimeout(timer.current), [visible]);

  const press = () => {
    if (phase !== "idle" || isUnlocking || unlocked) return;
    setPhase("crack");
    timer.current = setTimeout(() => { setPhase("gone"); onUnlock?.(); }, reduce ? 0 : DUR.crack * 1000);
  };

  const show = visible && !unlocked && phase !== "gone";
  const pos = mobile ? { right: 12, top: "19%" } : { left: "calc(50% + 90px)", top: "14%" };

  return (
    <AnimatePresence>
      {show ? (
        <motion.div
          key="thought"
          className="absolute z-30"
          style={pos}
          initial={{ opacity: 0, scale: 0.3, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reduce ? { opacity: 0, transition: { duration: DUR.press } } : { opacity: 0, scale: 1.5, filter: "brightness(2.2) blur(6px)", transition: { duration: DUR.quick, ease: EASE.out } }}
          transition={{ ...SPRING.reward, delay: 0.8 }}
        >
          <motion.button
            type="button"
            onClick={press}
            disabled={isUnlocking}
            aria-label={`속마음 엿보기 · 에너지 ${cost}`}
            animate={
              reduce ? undefined
                : phase === "crack" ? { x: [0, -4, 4, -3, 3, 0], rotate: [0, -3, 3, -2, 1, 0] }
                : { y: [0, -5, 0] }
            }
            transition={
              phase === "crack" ? { duration: DUR.crack, ease: "linear" }
                : { duration: LOOP.float, ease: "easeInOut", repeat: Infinity }
            }
            className={
              "pointer-events-auto flex items-center gap-2 min-h-st-tap pl-2.5 pr-3.5 py-2 whitespace-nowrap " +
              "rounded-[20px] rounded-bl-[6px] border border-[rgba(201,166,255,0.45)] backdrop-blur-md " +
              "bg-gradient-to-br from-[rgba(88,40,150,0.86)] to-[rgba(140,70,220,0.7)] " +
              "text-st-chip font-bold text-stage-tx0 shadow-[0_10px_30px_rgba(80,30,150,0.45)] " +
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent disabled:opacity-60"
            }
          >
            <span aria-hidden="true" className="grid place-items-center w-[26px] h-[26px] rounded-full bg-white/15"><Lock size={14} /></span>
            속마음 엿보기
            <small aria-hidden="true" className="flex items-center gap-0.5 pl-2 border-l border-white/25 text-st-meta font-bold text-stage-warn">
              <Zap size={12} fill="currentColor" strokeWidth={0} />{cost}
            </small>
          </motion.button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
