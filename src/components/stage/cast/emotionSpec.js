/**
 * [채팅 무대 2단계] 감정 연출 명세 — 감정 15종(서버 EmotionTag)에 붙는다. 표정 그림에 붙지 않는다.
 *
 * 정본: aichat docs/70 L-7·L-8, 목업 docs/70_assets/chat_stage_mockup_r2.html (EV · FX).
 * 결정(decisions_confirmed O-4·O-5):
 *  - 감정이 바뀔 때 몸짓 1회 → 기호 1회 → 무대 빛. 끝나면 숨쉬기만 남는다.
 *  - 같은 계열 감정이 이어지면 0.6배로 줄인다.
 *  - 기호는 머리 옆·위에만 둔다. 얼굴에 얹는 기호(홍조·눈물)는 쓰지 않는다.
 *  - 움직이는 일러는 몸짓·기호를 끄고 무대 빛만 쓴다.
 *
 * keys: [진행(0~1), 가로%, 세로%, 회전deg, 가로배율, 세로배율] — 발끝 기준.
 * family: p(밝음) · m(어두움) · s(놀람) · n(평온)
 */
export const HEAD_DEFAULT = Object.freeze({ x: 50, y: 21 });

export const EMOTION_SPEC = Object.freeze({
  NEUTRAL: { color: "#b4b4ff", family: "n" },
  JOY: { color: "#ff8fc7", family: "p", duration: 760, fx: "joy", keys: [[0, 0, 0, 0, 1, 1], [0.14, 0, 0.5, 0, 1.02, 0.955], [0.42, 0, -3.4, 0, 0.985, 1.035], [0.68, 0, 0, 0, 1.012, 0.98], [0.84, 0, -0.8, 0, 1, 1], [1, 0, 0, 0, 1, 1]] },
  SHY: { color: "#ff9ec4", family: "p", duration: 1500, fx: "shy", keys: [[0, 0, 0, 0, 1, 1], [0.22, -1.3, 0.3, -1.7, 0.985, 0.985], [0.6, -0.8, 0.2, -1, 0.99, 0.99], [1, 0, 0, 0, 1, 1]] },
  SAD: { color: "#7f8fd6", family: "m", duration: 1900, fx: "sad", tint: "edge", keys: [[0, 0, 0, 0, 1, 1], [0.4, 0, 1.1, -0.4, 0.99, 0.983], [0.75, 0, 0.8, -0.3, 0.993, 0.988], [1, 0, 0, 0, 1, 1]] },
  ANGRY: { color: "#ff4d4d", family: "m", duration: 560, fx: "angry", tint: "edge", keys: [[0, 0, 0, 0, 1, 1], [0.12, 0, -0.4, 0, 1.03, 1.03], [0.26, -1.3, 0, -0.5, 1.02, 1.02], [0.42, 1.2, 0, 0.5, 1.02, 1.02], [0.58, -0.8, 0, -0.3, 1.01, 1.01], [0.76, 0.5, 0, 0.2, 1, 1], [1, 0, 0, 0, 1, 1]] },
  SURPRISE: { color: "#ffd24a", family: "s", duration: 600, fx: "surprise", keys: [[0, 0, 0, 0, 1, 1], [0.1, 0, 0.4, 0, 1.02, 0.96], [0.32, 0, -2.8, 0, 1.05, 1.05], [0.62, 0, 0.3, 0, 0.995, 0.99], [1, 0, 0, 0, 1, 1]] },
  PANIC: { color: "#ff8a4d", family: "m", duration: 680, fx: "panic", keys: [[0, 0, 0, 0, 1, 1], [0.1, -0.9, -0.8, 0, 1, 1], [0.22, 0.9, -0.4, 0, 1, 1], [0.34, -0.8, -0.7, 0, 1, 1], [0.46, 0.7, -0.3, 0, 1, 1], [0.6, -0.5, -0.4, 0, 1, 1], [0.76, 0.3, 0, 0, 1, 1], [1, 0, 0, 0, 1, 1]] },
  RELAX: { color: "#7fd6ab", family: "p", duration: 1800, fx: "relax", keys: [[0, 0, 0, 0, 1, 1], [0.35, 0, -0.5, 0, 0.996, 1.01], [0.7, 0, 0.5, 0, 1.006, 0.992], [1, 0, 0, 0, 1, 1]] },
  DISGUST: { color: "#7fc27f", family: "m", duration: 1100, fx: "disgust", tint: "edge", keys: [[0, 0, 0, 0, 1, 1], [0.25, -1.1, 0, -1.5, 0.99, 0.99], [0.6, -0.7, 0, -0.8, 0.993, 0.993], [1, 0, 0, 0, 1, 1]] },
  FRIGHTENED: { color: "#8f9ad8", family: "m", duration: 900, fx: "fright", tint: "edge", keys: [[0, 0, 0, 0, 1, 1], [0.12, 0, -0.7, 0, 0.975, 0.975], [0.24, -0.6, -0.3, 0, 0.975, 0.975], [0.36, 0.6, -0.3, 0, 0.975, 0.975], [0.48, -0.5, -0.2, 0, 0.98, 0.98], [0.6, 0.4, -0.1, 0, 0.985, 0.985], [0.78, -0.2, 0, 0, 0.99, 0.99], [1, 0, 0, 0, 1, 1]] },
  FLIRTATIOUS: { color: "#ff6fc8", family: "p", duration: 1300, fx: "flirt", keys: [[0, 0, 0, 0, 1, 1], [0.3, 0.8, 0.5, 2.2, 1.035, 1.035], [0.7, 0.4, 0.3, 1.1, 1.02, 1.02], [1, 0, 0, 0, 1, 1]] },
  HEATED: { color: "#ff4f7b", family: "p", duration: 1300, fx: "heated", tint: "edge", keys: [[0, 0, 0, 0, 1, 1], [0.3, 0, -1, 0, 1.045, 1.045], [0.7, 0, -0.4, 0, 1.02, 1.02], [1, 0, 0, 0, 1, 1]] },
  DUMBFOUNDED: { color: "#fbbf24", family: "s", duration: 1200, fx: "dumb", keys: [[0, 0, 0, 0, 1, 1], [0.2, 0, 1.3, -1.6, 1, 0.975], [0.5, 0, 0.6, 0.9, 1, 0.99], [0.75, 0, 0.3, -0.3, 1, 0.995], [1, 0, 0, 0, 1, 1]] },
  SULKING: { color: "#fda4af", family: "m", duration: 1500, fx: "sulk", keys: [[0, 0, 0, 0, 1, 1], [0.2, -1.5, 0, -2.3, 0.985, 0.985], [0.34, -1.1, 0, -1.6, 0.99, 0.99], [0.44, -1.3, -0.5, -2, 0.99, 0.99], [0.56, -1.1, 0, -1.6, 0.99, 0.99], [0.8, -0.9, 0, -1.3, 0.992, 0.992], [1, 0, 0, 0, 1, 1]] },
  PLEADING: { color: "#c4b5fd", family: "p", duration: 1000, fx: "plead", keys: [[0, 0, 0, 0, 1, 1], [0.18, 0, -1.1, 0, 1.01, 1.02], [0.36, 0, 0, 0, 1, 1], [0.54, 0, -0.7, 0, 1.008, 1.012], [0.72, 0, 0, 0, 1, 1], [1, 0, 0, 0, 1, 1]] },
});

export const EMOTIONS = Object.freeze(Object.keys(EMOTION_SPEC));

export function specOf(emotion) {
  return EMOTION_SPEC[String(emotion || "").toUpperCase()] || EMOTION_SPEC.NEUTRAL;
}

/* ── 기호 그림 (고정 문자열. 사용자 입력이 들어가지 않는다) ── */
const SVG = {
  spark: () => `<svg viewBox="0 0 24 24"><path d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z" fill="#fff"/></svg>`,
  heart: (c) => `<svg viewBox="0 0 24 24"><path d="M12 21C4 14 1 10 1 6.5A5.5 5.5 0 0 1 12 5A5.5 5.5 0 0 1 23 6.5C23 10 20 14 12 21Z" fill="${c}" stroke="#fff" stroke-width="1.6"/></svg>`,
  drop: () => `<svg viewBox="0 0 24 24"><path d="M12 2C16 9 19 12 19 16A7 7 0 0 1 5 16C5 12 8 9 12 2Z" fill="#bfe3ff" stroke="#fff" stroke-width="1.4"/></svg>`,
  vein: (c) => `<svg viewBox="0 0 24 24"><g fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round"><path d="M9 3Q10 9 3 9"/><path d="M15 3Q14 9 21 9"/><path d="M9 21Q10 15 3 15"/><path d="M15 21Q14 15 21 15"/></g></svg>`,
  bang: (c) => `<svg viewBox="0 0 24 24"><g fill="#fff" stroke="${c}" stroke-width="1.2"><path d="M8.5 1.5L15.5 1.5L13.6 15L10.4 15Z"/><circle cx="12" cy="20" r="2.6"/></g></svg>`,
  steam: () => `<svg viewBox="0 0 24 24"><path d="M12 22C6 17 18 13 12 8C8 5 14 3 12 1" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  gloom: (c) => `<svg viewBox="0 0 30 30"><g stroke="${c}" stroke-width="2.4" stroke-linecap="round"><path d="M4 2V24"/><path d="M11 2V29"/><path d="M18 2V20"/><path d="M25 2V26"/></g></svg>`,
  note: () => `<svg viewBox="0 0 24 24"><path d="M9 18V5l10-2v12" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="6.5" cy="18" rx="3.2" ry="2.5" fill="#fff"/><ellipse cx="16.5" cy="15.5" rx="3.2" ry="2.5" fill="#fff"/></svg>`,
  huff: () => `<svg viewBox="0 0 26 24"><g fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"><path d="M24 9H17"/><path d="M24 15H17"/><path d="M13 5C6 3 4 10 9 12C3 13 5 21 13 19"/></g></svg>`,
  ques: () => `<svg viewBox="0 0 24 24"><path d="M7 8C7 2 17 2 17 8C17 12 12 11.5 12 16" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><circle cx="12" cy="21" r="2.3" fill="#fff"/></svg>`,
};
export const markSvg = (kind, color) => (SVG[kind] ? SVG[kind](color) : "");

/* ── 기호의 움직임 (WAAPI 키프레임) ── */
const C = "translate(-50%,-50%)";
const POP = [
  { opacity: 0, transform: `${C} scale(.2) rotate(-20deg)` },
  { opacity: 1, transform: `${C} scale(1.18) rotate(6deg)`, offset: 0.28 },
  { opacity: 1, transform: `${C} scale(1) rotate(0)`, offset: 0.5 },
  { opacity: 1, transform: `${C} scale(1)`, offset: 0.78 },
  { opacity: 0, transform: `${C} scale(.7)` },
];
const rise = (dy, dx = 0, r = 0) => [
  { opacity: 0, transform: `${C} scale(.4)` },
  { opacity: 1, transform: `translate(calc(-50% + ${dx * 0.3}px),calc(-50% + ${dy * 0.25}px)) scale(1.1) rotate(${r * 0.4}deg)`, offset: 0.25 },
  { opacity: 1, transform: `translate(calc(-50% + ${dx * 0.8}px),calc(-50% + ${dy * 0.75}px)) scale(1) rotate(${r}deg)`, offset: 0.75 },
  { opacity: 0, transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.85) rotate(${r}deg)` },
];
const sink = (steps) =>
  [{ opacity: 0 }, { opacity: 0.95, offset: 0.18 }, { opacity: 0.95, offset: 0.7 }, { opacity: 0 }].map((k, i) => ({
    ...k,
    transform: `translate(-50%,calc(-50% + ${steps[i]}px))`,
  }));
const PULSE = [
  { opacity: 0, transform: `${C} scale(.2)` },
  { opacity: 1, transform: `${C} scale(1.3)`, offset: 0.14 },
  { opacity: 1, transform: `${C} scale(.95)`, offset: 0.26 },
  { opacity: 1, transform: `${C} scale(1.22)`, offset: 0.4 },
  { opacity: 1, transform: `${C} scale(1)`, offset: 0.55 },
  { opacity: 1, transform: `${C} scale(1)`, offset: 0.82 },
  { opacity: 0, transform: `${C} scale(.8)` },
];
const fling = (tx, ty) => [
  { opacity: 0, transform: `${C} scale(.3)` },
  { opacity: 1, transform: `translate(calc(-50% + ${tx * 0.5}px),calc(-50% + ${ty * 0.6}px)) scale(1) rotate(${tx > 0 ? -50 : 50}deg)`, offset: 0.3 },
  { opacity: 0, transform: `translate(calc(-50% + ${tx}px),calc(-50% + ${ty + 18}px)) scale(.8) rotate(${tx > 0 ? -50 : 50}deg)` },
];

/**
 * 감정별 기호 목록. dx·dy는 머리 기준점에서의 거리(슬롯 %), size는 슬롯 폭 %.
 * 전부 머리 옆·위(|dx| ≥ 5 또는 dy ≤ -9)에 둔다 — 얼굴 위에는 놓지 않는다.
 */
const m = (kind, dx, dy, size, frames, duration, delay = 0, color) => ({ kind, dx, dy, size, frames, duration, delay, color });
export const EMOTION_MARKS = Object.freeze({
  joy: () => [m("spark", -17, -9, 7, POP, 900, 0), m("spark", 16, -12, 9, POP, 900, 90), m("spark", 21, 2, 6, POP, 900, 190)],
  shy: () => [m("steam", -6, -15, 6, rise(-46, 6, 8), 1500, 200), m("steam", 5, -17, 5, rise(-40, -4, -8), 1500, 420)],
  sad: () => [m("gloom", -13, -9, 11, sink([-10, 0, 6, 12]), 1900, 200, "#aab8f0")],
  angry: () => [m("vein", 15, -9, 10, PULSE, 1400, 0)],
  surprise: () => [m("bang", 17, -11, 9, POP, 1000, 40)],
  relax: () => [m("note", 17, -9, 7, rise(-34, 10, 10), 1900, 300)],
  flirt: () => [m("heart", 15, -6, 8, rise(-52, 14, 14), 1500, 200), m("heart", 20, 1, 5, rise(-40, 22, -10), 1400, 420)],
  sulk: () => [m("huff", -20, 1, 8, rise(-4, -34, 0), 1000, 600), m("vein", 15, -11, 6, POP, 1100, 100)],
  panic: () => [[-16, -6, -34, -22], [-18, 1, -40, 4], [16, -6, 34, -22], [18, 1, 40, 4]].map(([x, y, tx, ty], i) => m("drop", x, y, 4, fling(tx, ty), 760, i * 70)),
  heated: () => [m("steam", -10, -13, 6, rise(-56, 0, 0), 1500, 0), m("steam", 0, -16, 6, rise(-56, 0, 0), 1500, 160), m("steam", 10, -13, 6, rise(-56, 0, 0), 1500, 320)],
  disgust: () => [m("gloom", 14, -10, 9, sink([-8, 0, 4, 8]), 1500, 150, "#9fd09f")],
  fright: () => [m("gloom", -13, -10, 11, sink([-10, 0, 6, 12]), 1500, 120, "#aab8f0"), m("drop", 17, -6, 4, POP, 900, 200)],
  dumb: () => [m("ques", 17, -11, 8, POP, 1300, 80)],
  plead: () => [m("drop", 17, -7, 4, POP, 1000, 260)],
});

/** 무대 빛: 밝은 감정은 캐릭터 뒤에서 번지고, 어두운 감정은 가장자리에서 조인다. */
export const tintBackground = (color, kind) =>
  kind === "edge"
    ? `radial-gradient(75% 65% at 50% 45%, transparent 45%, ${color} 130%)`
    : `radial-gradient(60% 46% at 50% 34%, ${color} 0, transparent 72%)`;
export const TINT_FRAMES = (amp) => [{ opacity: 0 }, { opacity: 0.55 * amp, offset: 0.16 }, { opacity: 0.4 * amp, offset: 0.55 }, { opacity: 0 }];
export const TINT_MS = 1600;
export const SAME_FAMILY_AMP = 0.6;
export const MARK_START = 0.12; // 몸짓 길이의 이 지점에서 기호와 빛이 시작한다
