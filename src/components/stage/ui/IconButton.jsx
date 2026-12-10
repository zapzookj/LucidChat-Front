import { forwardRef } from "react";
import { motion } from "framer-motion";
import { pressable } from "../motion";

/**
 * [채팅 무대 0단계] 아이콘 버튼 — 44px 원형. label은 필수(화면 읽기용 이름).
 * 그림 위에 뜨므로 반투명 먹색 바탕을 깐다.
 */
const TONE = {
  glass: "bg-stage-ink/55 text-stage-tx0 border-stage-line hover:bg-stage-ink/75",
  solid: "bg-stage-surface text-stage-tx0 border-stage-line-strong hover:bg-stage-surface2",
  accent: "bg-stage-accent text-stage-accent-ink border-transparent hover:bg-white",
};

const IconButton = forwardRef(function IconButton(
  { icon: Icon, label, tone = "glass", size = 44, className = "", type = "button", style, children, ...rest },
  ref,
) {
  if (import.meta.env.DEV && !label) console.warn("[stage/IconButton] label이 없습니다");
  return (
    <motion.button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      {...pressable(rest.disabled)}
      style={{ ...style, width: size, height: size }}
      className={
        "relative inline-grid place-items-center flex-none rounded-full border transition-colors duration-150 " +
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent " +
        "disabled:opacity-40 disabled:cursor-not-allowed " +
        `${TONE[tone] || TONE.glass} ${className}`
      }
      {...rest}
    >
      {Icon ? <Icon size={19} strokeWidth={1.9} aria-hidden="true" /> : null}
      {children}
    </motion.button>
  );
});

export default IconButton;
