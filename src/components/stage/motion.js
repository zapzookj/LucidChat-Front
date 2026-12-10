/**
 * [채팅 무대 0단계] 무대 모션 값의 단일 출처.
 *
 * 정본: aichat docs/70 (M절) · 전이 매트릭스 docs/70_assets/transition_matrix.md
 * 무대 컴포넌트는 길이·이징·스프링 숫자를 직접 쓰지 않고 여기 것을 가져다 쓴다.
 * (운영 실측: 옆 패널 슬라이드만 네 가지 값이 섞여 있었다 — docs/70 L-2)
 *
 * 모션 줄이기: App의 <MotionConfig reducedMotion="user">가 transform 계열을 끈다.
 * 그걸로 안 꺼지는 것(무한 반복·WAAPI·CSS 애니메이션)은 useStageMotion().reduce로 직접 가른다.
 */
import { useReducedMotion } from "framer-motion";

/** 길이(초). 매 턴 반복되는 것은 짧게, 보상 순간은 길게. */
export const DUR = Object.freeze({
  press: 0.15, // 버튼 눌림
  quick: 0.26, // 칩·알림 같은 작은 것의 등장·퇴장
  line: 0.36, // 대사·이름표 교체
  sheet: 0.46, // 패널 닫힘
  cross: 0.52, // 배경·스프라이트 교차 (그림 스탠딩의 감정 교체는 emoCross)
  emoCross: 0.17, // 감정 연출이 붙는 표정 교체
  enter: 0.7, // 방 입장 때 캐릭터
  hold: 1.25, // 관계 변화 칩이 머무는 시간
  crack: 0.42, // 속마음 말풍선이 깨지기 전 흔들림
  waitSwap: 1.15, // 대기 문구가 바뀌는 간격
});

/** 끝없이 도는 것의 한 바퀴 길이(초). 모션 줄이기에서는 돌리지 않는다. */
export const LOOP = Object.freeze({ breath: 5.2, float: 3.2, dot: 1.1 });

/** 글자가 하나씩 찍히는 간격(ms). 운영 대사창 값 그대로. */
export const TYPE_MS = Object.freeze({ line: 30, event: 50, thought: 35 });

/** 이징 (cubic-bezier 배열 — framer-motion transition.ease에 그대로 넣는다). */
export const EASE = Object.freeze({
  standard: [0.2, 0.7, 0.2, 1],
  out: [0.16, 1, 0.3, 1],
  overshoot: [0.34, 1.56, 0.64, 1],
  inOut: [0.5, 0, 0.2, 1],
});

/** CSS에서 같은 값을 써야 할 때 (인라인 style · WAAPI). */
export const EASE_CSS = Object.freeze(
  Object.fromEntries(Object.entries(EASE).map(([k, v]) => [k, `cubic-bezier(${v.join(",")})`])),
);

/** 스프링. 패널·알약·보상 연출 세 가지만 쓴다. */
export const SPRING = Object.freeze({
  sheet: { type: "spring", stiffness: 320, damping: 34 }, // 시트·패널 열림 (운영 BottomSheet 값으로 통일)
  pop: { type: "spring", stiffness: 420, damping: 24 }, // 칩·알약·작업 카드가 튀어나옴
  reward: { type: "spring", stiffness: 220, damping: 16 }, // 승급·해금처럼 크게 튀는 것
});

/** 차례로 등장하는 간격(초). */
export const STAGGER = Object.freeze({ list: 0.055, choice: 0.07, reward: 0.22, gain: 0.3 });

/** 승급 연출의 차례(초). 메달 → 머리말 → 단계 이름(글자마다) → 설명 → 새로 열린 것 → 버튼. */
export const PROMO = Object.freeze({ medal: 0.2, kicker: 0.5, name: 0.62, letter: 0.07, desc: 0.95, unlocks: 1.15, button: 0.15, confetti: 0.55 });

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
export function useStageMotion() {
  const reduce = !!useReducedMotion();
  return { reduce, pick: (normal, reduced) => (reduce ? reduced : normal) };
}
