/**
 * [공용 디자인 토큰] 모션 값과 헬퍼의 단일 출처 (framer-motion 용).
 *
 * 숫자는 design/tokens.js 에 있다(순수 데이터 — CSS 변수로도 나간다). 여기는 그 숫자로 만든
 * 전이 묶음·등장 헬퍼·모션 줄이기 훅이다. 컴포넌트는 길이·이징·스프링 숫자를 직접 적지 않는다.
 *
 * 모션 줄이기: App의 <MotionConfig reducedMotion="user">가 transform 계열을 끈다.
 * 그걸로 안 꺼지는 것(무한 반복·WAAPI·CSS 애니메이션)은 useLcMotion().reduce로 직접 가른다.
 *
 * 채팅 무대는 components/stage/motion.js 를 통해 같은 값을 쓴다(무대 전용 값만 그 파일에 더 있다).
 */
import { useReducedMotion } from "framer-motion";
import { DUR, LOOP, EASE, SPRING, STAGGER } from "./tokens";

export { DUR, LOOP, EASE, SPRING, STAGGER };

/** CSS에서 같은 이징을 써야 할 때 (인라인 style · WAAPI). */
export const EASE_CSS = Object.freeze(
  Object.fromEntries(Object.entries(EASE).map(([k, v]) => [k, `cubic-bezier(${v.join(",")})`])),
);

/** 자주 쓰는 전이 묶음. */
export const TRANSITION = Object.freeze({
  press: { duration: DUR.press, ease: EASE.standard },
  quick: { duration: DUR.quick, ease: EASE.out },
  line: { duration: DUR.line, ease: EASE.out },
  sheetOpen: SPRING.sheet,
  sheetClose: { duration: DUR.sheet, ease: EASE.out },
  cross: { duration: DUR.cross, ease: EASE.standard },
});

/** 아래에서 올라오며 나타나는 등장 (칩·알림·작업 카드·시트 안 항목). */
export const riseIn = (i = 0, step = STAGGER.list) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6, transition: TRANSITION.quick },
  transition: { ...TRANSITION.quick, delay: i * step },
});

/** 눌림 반응. 버튼류 공통. 비활성 버튼은 줄어들지 않는다. */
const PRESS = Object.freeze({ whileTap: { scale: 0.96 }, transition: TRANSITION.press });
const NO_PRESS = Object.freeze({});
export const pressable = (disabled = false) => (disabled ? NO_PRESS : PRESS);

/**
 * 모션 줄이기 여부와, 그에 맞춘 값 고르기.
 * pick(일반, 줄였을 때)로 무한 반복·긴 연출을 가른다.
 */
export function useLcMotion() {
  const reduce = !!useReducedMotion();
  return { reduce, pick: (normal, reduced) => (reduce ? reduced : normal) };
}
