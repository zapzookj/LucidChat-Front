/**
 * [공용 디자인 토큰] Lucid Chat 화면 전체가 쓰는 값의 단일 출처.
 *
 * 정본: aichat docs/71 (토큰 표·사용법). 값의 뿌리는 채팅 무대(docs/70 E-1)다 —
 * 2026-12에 운영에 나간 무대의 색·글자·모서리·그림자·모션을 그대로 옮겼다.
 *
 * 쓰는 법
 *   - Tailwind 클래스: 접두사 lc 를 붙인다 — 색(bg·text·border + lc + 이름), 글자(text + lc + 역할), 모서리(rounded + lc + 1~3),
 *     그림자(shadow + lc + 이름). 예시는 docs/71 에 있다(여기에 클래스 이름을 그대로 적으면 Tailwind가 주워 빌드에 넣는다).
 *     (tailwind.config.js가 이 파일을 읽는다. 채팅 무대의 `stage-*` · `st-*` 는 같은 값의 옛 이름이다.)
 *   - CSS·인라인 style: `var(--lc-surface)` `var(--lc-ease-out)` … (같은 값이 :root 변수로도 나간다)
 *   - 모션(framer-motion): `src/design/motion.js`
 *
 * 이 파일은 순수 데이터다. tailwind.config.js(Node)가 불러오므로 React·브라우저 API를 import하지 않는다.
 */

/** 색. 새 색 계열을 만들지 않는다 — 캐릭터마다 다른 색은 utils/characterColor.js 가 준다. */
export const COLOR = Object.freeze({
  ink: "#0c0f1a", // 가장 어두운 바탕. 그림 위 스크림, 오버레이 뒤
  bg: "#141827", // 페이지 바탕 (그림이 없는 화면)
  surface: "#1b2134", // 카드·시트·패널
  surface2: "#262d45", // 눌림·호버·한 단 올라온 면
  line: "rgba(210,195,250,0.16)", // 테두리
  "line-strong": "rgba(210,195,250,0.34)", // 강조 테두리
  tx0: "#f5f3fc", // 본문
  tx1: "#c3c6d6", // 보조
  tx2: "#9aa0b8", // 메타 — 12.5px 이상에서만
  accent: "#d2c3fa", // 주 버튼, 포커스, 선택
  "accent-ink": "#231d38", // accent 면 위의 글자
  teal: "#9cced4", // 완료·안내·진행 중
  warn: "#e6c48d", // 에너지·비용
  danger: "#f2a3ad", // 오류·삭제
  thought: "#c9a6ff", // 속마음
  "sheet-top": "#20263d", // 시트·패널 바탕 그라데이션 위
  "sheet-bottom": "#171c2e", // 시트·패널 바탕 그라데이션 아래
});

/** 글자 크기. [크기, { lineHeight, fontWeight }] — Tailwind fontSize 형식. 12px 미만은 쓰지 않는다. */
export const TYPE = Object.freeze({
  speech: ["17px", { lineHeight: "1.6", fontWeight: "600" }], // 대사·핵심 문장 (색 이름 line 과 겹치지 않게 speech)
  name: ["15.5px", { lineHeight: "1.3", fontWeight: "700" }], // 이름표
  narr: ["14.5px", { lineHeight: "1.6" }], // 해설·긴 설명
  ui: ["14px", { lineHeight: "1.5" }], // 버튼·입력·본문 UI
  chip: ["13.5px", { lineHeight: "1.3", fontWeight: "600" }], // 칩·작은 버튼
  meta: ["12.5px", { lineHeight: "1.5" }], // 메타. tx2를 쓸 수 있는 최소 크기
  title: ["17px", { lineHeight: "1.35", fontWeight: "800" }], // 시트·패널 제목
  // 로비처럼 넓은 화면의 큰 글자 (2026-12-14 로비 개편에서 추가)
  card: ["18px", { lineHeight: "1.3", fontWeight: "800" }], // 카드 이름
  h2: ["22px", { lineHeight: "1.3", fontWeight: "800" }], // 구획 제목
  h1: ["30px", { lineHeight: "1.25", fontWeight: "800" }], // 화면 제목
  hero: ["44px", { lineHeight: "1.1", fontWeight: "800" }], // 무대 이름표
});

/** 모서리. 칩·알약은 rounded-full. */
export const RADIUS = Object.freeze({ 1: "12px", 2: "16px", 3: "22px" });

/** 터치 최소 크기. */
export const TAP = "44px";

/** 그림자. 무대에서 실제로 쓰인 세 단 + 속마음. */
export const SHADOW = Object.freeze({
  pop: "0 12px 34px rgba(0,0,0,0.45)", // 떠 있는 카드·작업 카드
  lift: "0 22px 50px rgba(0,0,0,0.5)", // 호버로 떠오른 카드
  modal: "0 20px 60px rgba(0,0,0,0.6)", // 화면 가운데 뜨는 그림·모달
  sheet: "0 -18px 60px rgba(0,0,0,0.5)", // 시트·옆 패널
  bubble: "0 10px 30px rgba(80,30,150,0.45)", // 속마음 말풍선 (색 이름과 겹치면 Tailwind가 그림자 색 규칙을 하나 더 만든다 — 이름을 겹치지 말 것)
});

/** 유리 면: 그림 위에 얹는 반투명 면. 배경색 + backdrop-blur(md=12px)를 함께 쓴다. */
export const GLASS = Object.freeze({
  bg: "rgba(27,33,52,0.86)", // surface 86%
  veil: "rgba(6,8,14,0.6)", // 오버레이 뒤 가림막
  blur: "12px",
});

/** 글꼴. 본문은 Pretendard, 문학적인 한 줄(인용·속마음·서술)은 세리프. */
export const FONT = Object.freeze({
  sans: '"Pretendard", "Noto Sans KR", sans-serif',
  serif: "'Noto Serif KR', serif",
});

/** 간격 리듬(px). Tailwind 기본 눈금을 쓰되 이 값들만 고른다: 1 · 2 · 3 · 4 · 6 (+ 8 · 12 는 섹션 사이). */
export const SPACE = Object.freeze([4, 8, 12, 16, 24, 32, 48]);

/* ────────────────────────────── 모션 (숫자만 — 훅·헬퍼는 design/motion.js) ────────────────────────────── */

/** 길이(초). 매번 반복되는 것은 짧게, 보상 순간은 길게. */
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

/** 이징 (cubic-bezier 배열 — framer-motion transition.ease에 그대로 넣는다). */
export const EASE = Object.freeze({
  standard: [0.2, 0.7, 0.2, 1],
  out: [0.16, 1, 0.3, 1],
  overshoot: [0.34, 1.56, 0.64, 1],
  inOut: [0.5, 0, 0.2, 1],
});

/** 스프링. 패널·알약·보상 연출 세 가지만 쓴다. */
export const SPRING = Object.freeze({
  sheet: { type: "spring", stiffness: 320, damping: 34 }, // 시트·패널 열림
  pop: { type: "spring", stiffness: 420, damping: 24 }, // 칩·알약·작업 카드가 튀어나옴
  reward: { type: "spring", stiffness: 220, damping: 16 }, // 승급·해금처럼 크게 튀는 것
});

/** 차례로 등장하는 간격(초). */
export const STAGGER = Object.freeze({ list: 0.055, choice: 0.07, reward: 0.22, gain: 0.3 });

/** :root 에 내보낼 CSS 변수 (tailwind.config.js 플러그인이 쓴다). */
export function cssVariables() {
  const vars = {};
  for (const [k, v] of Object.entries(COLOR)) vars[`--lc-${k}`] = v;
  for (const [k, v] of Object.entries(RADIUS)) vars[`--lc-radius-${k}`] = v;
  for (const [k, v] of Object.entries(SHADOW)) vars[`--lc-shadow-${k}`] = v;
  vars["--lc-glass"] = GLASS.bg;
  vars["--lc-veil"] = GLASS.veil;
  vars["--lc-glass-blur"] = GLASS.blur;
  vars["--lc-tap"] = TAP;
  vars["--lc-font-serif"] = FONT.serif;
  for (const [k, v] of Object.entries(EASE)) vars[`--lc-ease-${k}`] = `cubic-bezier(${v.join(",")})`;
  for (const [k, v] of Object.entries(DUR)) vars[`--lc-dur-${k}`] = `${Math.round(v * 1000)}ms`;
  return vars;
}
