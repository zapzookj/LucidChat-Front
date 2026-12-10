import { forwardRef } from "react";
import { motion } from "framer-motion";
import { pressable } from "../motion";

/**
 * [채팅 무대 0단계] 칩 — 빠른 행동(이 장면 그리기 · 목소리로 듣기)과 상태 알약.
 * cost를 주면 오른쪽에 비용이 붙는다("에너지 5"). onClick이 없으면 눌리지 않는 표시용.
 */
const BASE =
  "inline-flex items-center gap-1.5 flex-none min-h-st-tap px-3.5 rounded-full text-st-chip " +
  "border select-none";
const IDLE = "border-stage-line bg-stage-surface/70 text-stage-tx0";
const SELECTED = "border-transparent bg-stage-accent text-stage-accent-ink";
const INTERACTIVE =
  "transition-colors duration-150 " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent " +
  "disabled:opacity-40 disabled:cursor-not-allowed";

const Chip = forwardRef(function Chip(
  { icon: Icon, cost, selected = false, className = "", children, onClick, type = "button", ...rest },
  ref,
) {
  const body = (
    <>
      {Icon ? <Icon size={15} strokeWidth={1.9} aria-hidden="true" className="flex-none" /> : null}
      <span>{children}</span>
      {cost != null ? <small className={`text-st-meta font-bold ${selected ? "" : "text-stage-warn"}`}>{cost}</small> : null}
    </>
  );
  const tone = selected ? SELECTED : IDLE;
  const hover = selected ? "" : "hover:bg-stage-surface2 hover:border-stage-line-strong";
  if (!onClick) {
    return (
      <span ref={ref} className={`${BASE} ${tone} ${className}`} {...rest}>
        {body}
      </span>
    );
  }
  return (
    <motion.button
      ref={ref}
      type={type}
      onClick={onClick}
      aria-pressed={selected || undefined}
      {...pressable(rest.disabled)}
      className={`${BASE} ${INTERACTIVE} ${tone} ${hover} ${className}`}
      {...rest}
    >
      {body}
    </motion.button>
  );
});

export default Chip;
