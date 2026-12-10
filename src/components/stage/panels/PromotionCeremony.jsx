import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Heart, MapPin, Shirt } from "lucide-react";
import { Button } from "../ui";
import useOverlayFocus from "../../mobile/useOverlayFocus";
import { DUR, EASE, PROMO, SPRING, STAGGER, useStageMotion } from "../motion";
import { josa, relationTheme } from "./relationTheme";

/**
 * [채팅 무대 5단계] 관계 승급 연출.
 *
 * 정본: aichat docs/70 (M-12), 목업 chat_stage_mockup_r2.html promo
 * 운영 것과 달라진 점
 *  - 영어 문구("Relationship Up" · "New Unlocks")를 한국어로.
 *  - "화면을 터치하여 계속"(투명도 40%) 대신 버튼 하나("계속하기"). 열리면 초점이 버튼에 가고 Esc로도 닫힌다.
 *  - 색종이는 한 번만 떨어진다(운영은 닫을 때까지 40개가 끝없이 돌았다). 모션 줄이기에서는 없다.
 *  - 순서: 메달 → 단계 이름(글자 하나씩) → 한 줄 설명 → 새로 열린 것 → 버튼.
 *
 * result: { targetRelation, targetDisplayName, unlocks: [{ type: "LOCATION" | "OUTFIT"…, displayName }] }
 */
const CONFETTI = 34;
// 렌더 중 Math.random을 쓰지 않으려고 순번에서 값을 만든다(매번 같은 모양).
const rnd = (i, salt) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export default function PromotionCeremony({ result: live, characterName = "캐릭터", onClose }) {
  const open = !!live;
  // 닫히며 사라지는 동안에도 같은 내용을 보인다(페이지는 닫는 순간 값을 비운다).
  const [kept, setKept] = useState(live);
  if (live && live !== kept) setKept(live);
  const result = live || kept;
  const ref = useRef(null);
  const { reduce } = useStageMotion();
  useOverlayFocus(open, ref, onClose);
  const btnRef = useRef(null);

  const theme = relationTheme(result?.targetRelation);
  const name = result?.targetDisplayName || theme.ko;
  const unlocks = result?.unlocks || [];
  const colors = ["#ffffff", theme.accent, "#e6c48d", "#d2c3fa", "#9cced4"];
  const tUnl = PROMO.unlocks;
  const tBtn = tUnl + unlocks.length * STAGGER.reward + PROMO.button;
  // 버튼이 보이기 전에 초점을 주면 무심코 누른 Enter가 연출을 건너뛴다 — 보일 때 옮긴다. 그 전에도 Esc는 듣는다.
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => btnRef.current?.focus({ preventScroll: true }), reduce ? 0 : tBtn * 1000);
    return () => clearTimeout(t);
  }, [open, reduce, tBtn]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="promotion"
          ref={ref}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`관계가 깊어졌어요 — ${name}`}
          data-stage="promotion"
          className="fixed inset-0 z-[200] grid place-items-center overflow-hidden outline-none bg-[rgba(8,9,16,0.88)] backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: DUR.quick } }}
          transition={{ duration: DUR.line }}
        >
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(60% 45% at 50% 38%, ${theme.accent}33, transparent 70%)` }} />

          {!reduce ? (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
              {Array.from({ length: CONFETTI }, (_, i) => (
                <motion.i
                  key={i}
                  className="absolute top-[34%] block w-[7px] h-[11px] rounded-[2px]"
                  style={{ left: `${8 + rnd(i, 1) * 84}%`, background: colors[i % colors.length] }}
                  initial={{ opacity: 0, y: -40, rotate: 0 }}
                  animate={{ opacity: [0, 1, 1, 0], y: 320 + rnd(i, 2) * 300, x: (rnd(i, 3) - 0.5) * 160, rotate: (rnd(i, 4) > 0.5 ? 1 : -1) * 540 }}
                  transition={{ duration: 1.8 + rnd(i, 5) * 1.4, delay: PROMO.confetti + rnd(i, 6) * 0.5, ease: EASE.standard, times: [0, 0.12, 0.7, 1] }}
                />
              ))}
            </div>
          ) : null}

          <div className="relative w-full max-w-sm px-6 py-8 text-center max-h-full overflow-y-auto">
            <motion.div
              className="mx-auto mb-5 grid place-items-center w-24 h-24 rounded-full border-2 border-white/30"
              style={{ background: `radial-gradient(circle at 35% 30%, #fff8, ${theme.accent} 55%)`, boxShadow: `0 0 0 10px ${theme.accent}22, 0 18px 50px ${theme.accent}55` }}
              initial={reduce ? { opacity: 0 } : { scale: 0, rotate: -90 }}
              animate={reduce ? { opacity: 1 } : { scale: 1, rotate: 0 }}
              transition={reduce ? { duration: DUR.quick } : { ...SPRING.reward, delay: PROMO.medal }}
            >
              <Heart size={40} aria-hidden="true" fill="#fff" stroke="none" />
            </motion.div>

            <motion.p className="text-st-chip text-stage-warn" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: PROMO.kicker, duration: DUR.line, ease: EASE.out }}>
              관계가 깊어졌어요
            </motion.p>

            <h2 className="mt-1 text-[34px] leading-tight font-extrabold text-stage-tx0" aria-label={name}>
              {[...name].map((ch, i) => (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  className="inline-block"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: PROMO.name + i * PROMO.letter, duration: DUR.line, ease: EASE.overshoot }}
                >
                  {ch === " " ? " " : ch}
                </motion.span>
              ))}
            </h2>

            <motion.p className="mt-2 text-st-ui text-stage-tx1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: PROMO.desc, duration: DUR.line }}>
              {josa(characterName, "와", "과")} 이제 {josa(name, "예요", "이에요")}.
            </motion.p>

            {unlocks.length > 0 ? (
              <div className="mt-6 text-left">
                <motion.p className="mb-2 text-center text-st-meta font-bold text-stage-tx1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: tUnl - 0.1 }}>
                  새로 열렸어요
                </motion.p>
                <ul className="space-y-2">
                  {unlocks.map((u, i) => {
                    const Icon = u.type === "LOCATION" ? MapPin : Shirt;
                    return (
                      <motion.li
                        key={`${u.type}-${u.displayName}-${i}`}
                        className="flex items-center gap-3 rounded-st-2 border bg-white/[0.06] px-3.5 py-3"
                        style={{ borderColor: `${theme.accent}66` }}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: tUnl + i * STAGGER.reward, duration: DUR.line, ease: EASE.out }}
                      >
                        <span className="flex-none grid place-items-center w-10 h-10 rounded-st-1 text-white" style={{ background: `${theme.accent}55` }}>
                          <Icon size={20} aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <small className="block text-st-meta text-stage-tx1">{u.type === "LOCATION" ? "새 장소" : "새 복장"}</small>
                          <b className="block truncate text-st-ui font-bold text-stage-tx0">{u.displayName}</b>
                        </span>
                      </motion.li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <motion.div className="mt-7" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : tBtn, duration: DUR.line, ease: EASE.out }}>
              <Button ref={btnRef} variant="primary" block onClick={onClose}>
                계속하기
              </Button>
            </motion.div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
