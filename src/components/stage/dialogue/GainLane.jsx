import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DUR, SPRING, STAGGER, TRANSITION } from "../motion";
import { DOWN_COLOR, statMeta } from "./statMeta";

/**
 * [채팅 무대 4단계] 관계 변화 칩 — 대사 이름 줄 위 오른쪽에 차례로 떴다가 사라진다.
 * 다 뜨고 나면 onSettled를 한 번 부른다(심박 알약이 한 번 튄다).
 * changes: [{ key, value, name? }] — 0은 버린다. name은 여러 인물의 사이가 함께 움직이는 이야기에서만 온다. 같은 배열 참조가 다시 오면 다시 띄우지 않는다.
 */
export default function GainLane({ changes, onSettled }) {
  const [chips, setChips] = useState([]);
  const settled = useRef(onSettled);
  useEffect(() => { settled.current = onSettled; }, [onSettled]);

  useEffect(() => {
    const list = (changes || []).filter((c) => c && Number(c.value) !== 0);
    if (!list.length) return undefined;
    const timers = [];
    const stamp = Date.now();
    list.forEach((c, i) => {
      const id = `${stamp}-${i}`;
      timers.push(setTimeout(() => setChips((p) => [...p, { ...c, id }]), i * STAGGER.gain * 1000));
      timers.push(setTimeout(() => setChips((p) => p.filter((x) => x.id !== id)), (i * STAGGER.gain + DUR.hold + DUR.quick) * 1000));
    });
    timers.push(setTimeout(() => settled.current?.(), (list.length * STAGGER.gain + 0.2) * 1000));
    return () => { timers.forEach(clearTimeout); setChips([]); };
  }, [changes]);

  return (
    <div className="relative h-0" aria-live="polite">
      <div className="absolute bottom-1.5 right-0 flex flex-col items-end gap-1.5 pointer-events-none">
        <AnimatePresence>
          {chips.map((c) => {
            const m = statMeta(c.key);
            const up = Number(c.value) > 0;
            const color = up ? m.color : DOWN_COLOR;
            return (
              <motion.div
                key={c.id}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.7 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.85, transition: TRANSITION.quick }}
                transition={SPRING.pop}
                className="flex items-center gap-1.5 h-[34px] pl-1.5 pr-3 rounded-full whitespace-nowrap text-st-chip font-extrabold border"
                style={{
                  background: `color-mix(in srgb, ${color} 22%, rgba(12,15,26,.9))`,
                  borderColor: `color-mix(in srgb, ${color} 55%, transparent)`,
                  boxShadow: `0 6px 20px color-mix(in srgb, ${color} 30%, transparent)`,
                }}
              >
                <i aria-hidden="true" className="grid place-items-center w-[22px] h-[22px] rounded-full not-italic text-[12px] text-stage-ink" style={{ background: color }}>{up ? "▲" : "▼"}</i>
                {c.name ? <span className="text-white/80 font-bold">{c.name}</span> : null}
                <b className="text-white">{m.label}</b>
                <em className="not-italic" style={{ color: `color-mix(in srgb, ${color} 60%, #fff)` }}>{up ? "+" : ""}{c.value}</em>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
