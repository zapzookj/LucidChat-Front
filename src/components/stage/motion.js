/**
 * [채팅 무대] 무대 모션 값.
 *
 * 공용 값(길이·이징·스프링·전이 묶음·등장 헬퍼)은 src/design/motion.js 가 단일 출처다
 * (숫자 원본은 src/design/tokens.js). 이 파일은 그것을 그대로 다시 내보내고,
 * 무대에서만 쓰는 값(글자 찍는 간격·승급 연출 차례)을 더한다.
 *
 * 정본: aichat docs/70 (M절) · 전이 매트릭스 docs/70_assets/transition_matrix.md · 공용 토큰 docs/71
 * 무대 컴포넌트는 길이·이징·스프링 숫자를 직접 쓰지 않고 여기 것을 가져다 쓴다.
 */
export {
  DUR, LOOP, EASE, EASE_CSS, SPRING, STAGGER, TRANSITION, riseIn, pressable,
  useLcMotion as useStageMotion,
} from "../../design/motion";

/** 글자가 하나씩 찍히는 간격(ms). 운영 대사창 값 그대로. */
export const TYPE_MS = Object.freeze({ line: 30, event: 50, thought: 35 });

/** 승급 연출의 차례(초). 메달 → 머리말 → 단계 이름(글자마다) → 설명 → 새로 열린 것 → 버튼. */
export const PROMO = Object.freeze({ medal: 0.2, kicker: 0.5, name: 0.62, letter: 0.07, desc: 0.95, unlocks: 1.15, button: 0.15, confetti: 0.55 });
