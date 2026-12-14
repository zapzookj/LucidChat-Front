/**
 * [스토리 시뮬레이터] 모션 값.
 *
 * 공용 값(길이·이징·스프링·전이 묶음)은 채팅 무대의 모션 모듈을 그대로 다시 내보낸다
 * (단일 출처: src/design/tokens.js → design/motion.js → components/stage/motion.js).
 * 여기에는 「만약에」에서만 쓰는 값만 더한다. 부품은 숫자를 직접 적지 않고 여기 것을 쓴다.
 */
export { DUR, LOOP, EASE, EASE_CSS, SPRING, STAGGER, TRANSITION, riseIn, pressable, useStageMotion, TYPE_MS } from "../stage/motion";

/** 들어가고 나올 때의 막(커튼). ms. aichat docs/73 목업 curtain()과 같은 값. */
export const CURTAIN = Object.freeze({
  fade: 520, // 막이 덮이고 걷히는 길이
  headChar: 70, // "만약에," 한 글자
  gap: 350, // 머리말과 본문 사이
  bodyChar: 34, // 가정 문장 한 글자
  hold: 1500, // 다 찍힌 뒤 머무는 시간
  safety: 12000, // 새 화면이 끝내 걷지 않을 때 스스로 걷히는 시간
});

/**
 * 지켜보기에서 다음으로 넘어가기 전 머무는 시간(ms) = 1.2초 + 글자당 60ms.
 * 움직임 줄이기에서도 줄이지 않는다 — 읽는 시간이지 연출이 아니다(docs/73 D-1 "상태" 행).
 */
export const watchHold = (text) => 1200 + 60 * (text ? String(text).length : 0);

/** 지켜보기를 막 켰을 때(맡기기·이어 보기) 바로 다음으로 가기 전의 짧은 틈. */
export const WATCH_KICK = 600;
