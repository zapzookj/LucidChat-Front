import { forwardRef } from "react";
import { motion } from "framer-motion";
import { pressable } from "../motion";

/**
 * [채팅 무대 0단계] 버튼 — 주 / 보조 / 고스트.
 * 한 화면(시트·안내 카드 하나)에 주 버튼은 하나만 쓴다. 높이 44px 이상.
 */
const BASE =
  "inline-flex items-center justify-center gap-2 min-h-st-tap px-4 rounded-st-1 text-st-ui font-bold " +
  "border transition-colors duration-150 select-none " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent " +
  "disabled:opacity-40 disabled:cursor-not-allowed";

const VARIANT = {
  primary: "bg-stage-accent text-stage-accent-ink border-transparent hover:bg-white",
  secondary: "bg-stage-surface/70 text-stage-tx0 border-stage-line-strong hover:bg-stage-surface2",
  ghost: "bg-transparent text-stage-tx1 border-transparent hover:text-stage-tx0 hover:bg-white/5",
  danger: "bg-stage-danger/15 text-stage-danger border-stage-danger/50 hover:bg-stage-danger/25",
};

const Button = forwardRef(function Button(
  { variant = "secondary", icon: Icon, block = false, className = "", children, type = "button", ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      {...pressable(rest.disabled)}
      className={`${BASE} ${VARIANT[variant] || VARIANT.secondary} ${block ? "w-full" : ""} ${className}`}
      {...rest}
    >
      {Icon ? <Icon size={17} strokeWidth={1.9} aria-hidden="true" className="flex-none" /> : null}
      {children}
    </motion.button>
  );
});

export default Button;
