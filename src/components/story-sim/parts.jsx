import { forwardRef, useRef } from "react";
import { motion } from "framer-motion";
import { pressable } from "./motion";

/**
 * [스토리 시뮬레이터] 이 기능 안에서만 쓰는 작은 부품.
 * 청록(lc-teal)은 「만약에」 전용 색이다 — 본편 강조색(라벨렌더)과 겹치지 않는다(docs/73 B-6 ②).
 * 공용 Button에 청록 변형이 없어 여기 둔다(className으로 덮으면 CSS 순서에 따라 색이 갈린다).
 */
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-teal";

const SIM_BTN = {
  primary: "bg-lc-teal text-lc-ink border-transparent hover:bg-[#c4e6ea]",
  outline: "bg-lc-ink/60 text-lc-teal border-lc-teal/50 hover:bg-lc-teal/10",
  ghost: "bg-transparent text-lc-tx1 border-transparent hover:text-lc-tx0 hover:bg-white/5",
  secondary: "bg-lc-surface/70 text-lc-tx0 border-lc-line-strong hover:bg-lc-surface2",
};

export const SimButton = forwardRef(function SimButton(
  { variant = "primary", block = false, icon: Icon, className = "", children, type = "button", ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      {...pressable(rest.disabled)}
      className={
        `inline-flex items-center justify-center gap-2 min-h-lc-tap px-4 rounded-lc-1 border text-lc-ui font-bold transition-colors duration-150 select-none disabled:opacity-40 disabled:cursor-not-allowed ${FOCUS} ` +
        `${SIM_BTN[variant] || SIM_BTN.primary} ${block ? "w-full" : ""} ${className}`
      }
      {...rest}
    >
      {Icon ? <Icon size={17} strokeWidth={1.9} aria-hidden="true" className="flex-none" /> : null}
      {children}
    </motion.button>
  );
});

/**
 * 방향키로 움직이는 탭 줄. items: [{ id, label }]. 고른 것만 Tab으로 들어온다.
 */
export function SimTabs({ items, value, onChange, label, idPrefix }) {
  const refs = useRef({});
  const onKey = (e, i) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = items[(i + d + items.length) % items.length];
    onChange(next.id);
    refs.current[next.id]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 p-1 rounded-lc-2 border border-lc-line bg-lc-surface/60">
      {items.map((it, i) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            ref={(el) => { refs.current[it.id] = el; }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${it.id}`}
            aria-controls={`${idPrefix}-panel`}
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(it.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={`flex-1 min-h-lc-tap px-2 rounded-lc-1 text-lc-chip font-bold transition-colors duration-150 ${FOCUS} ${on ? "bg-lc-teal text-lc-ink" : "text-lc-tx1 hover:text-lc-tx0"}`}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

/** 누름 버튼 묶음(aria-pressed). 하나만 고른다. allowNone이면 다시 눌러 풀 수 있다. */
export function SimSegment({ items, value, onChange, label, allowNone = false, className = "" }) {
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap gap-1.5 ${className}`}>
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on && allowNone ? null : it.id)}
            className={
              `flex-1 min-h-lc-tap px-3 rounded-lc-1 border text-lc-chip whitespace-nowrap transition-colors duration-150 ${FOCUS} ` +
              (on ? "border-lc-teal bg-lc-teal/15 text-lc-teal" : "border-lc-line text-lc-tx0 hover:bg-lc-surface2")
            }
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

/** 「만약에,」 머리 — 세리프 기울임. */
export function IfHead({ className = "" }) {
  return <span className={`font-lc-serif italic font-bold text-lc-teal ${className}`}>만약에,</span>;
}

/** 작은 표지(알약). */
export function Tag({ children, className = "" }) {
  return (
    <span className={`inline-flex items-center gap-1 min-h-[24px] px-2 rounded-full border text-lc-meta font-bold whitespace-nowrap ${className}`}>
      {children}
    </span>
  );
}

export { FOCUS };
