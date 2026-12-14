import { josaEunNeun, josaIGa, josaWaGwa } from "../../utils/josa";

/**
 * [스토리 시뮬레이터] 문구·규칙 — 화면 용어는 고정이다(docs/73 D-1 "카피" 행):
 * 만약에 · 지켜보기 · 대역 · 외전 · 있었던 일 / 꿈 / 없던 일.
 */

/** 서버 검사와 같은 길이 (docs/73 §H-1 · §H-3). */
export const LIMIT = Object.freeze({ free: 300, freeQuestion: 80, phrase: 40 });

/** 다이얼 축별 문장. 키는 서버 axis 값, 없으면 label로 찾는다. {n}은 이름+이/가. */
const AXIS = [
  { keys: ["INTIMACY", "친밀"], color: "#60a5fa", hi: "{n} 오래된 사이처럼 허물이 없다면", lo: "{n} 나를 남처럼 대한다면" },
  { keys: ["AFFECTION", "호감"], color: "#f472b6", hi: "{n} 나를 숨기지 못할 만큼 좋아한다면", lo: "{n} 나를 싫어한다면" },
  { keys: ["DEPENDENCE", "DEPENDENCY", "의존"], color: "#a78bfa", hi: "{n} 나에게만 의지할 수밖에 없다면", lo: "{n} 누구에게도 기대지 않는다면" },
  { keys: ["PLAYFULNESS", "MISCHIEF", "장난기"], color: "#34d399", hi: "{n} 나를 놀리는 데 거리낌이 없다면", lo: "{n} 한마디도 농담을 하지 않는다면" },
  { keys: ["TRUST", "신뢰"], color: "#fbbf24", hi: "{n} 나를 무엇이든 믿는다면", lo: "{n} 나를 전혀 믿지 않는다면" },
];

/** 지금 값에서 이만큼 안쪽이면 "지금과 비슷해요" — 비튼 것으로 치지 않는다(docs/73 B-2). */
export const DIAL_NEAR = 15;

export function axisMeta(dial) {
  const hit = AXIS.find((a) => a.keys.includes(dial?.axis) || a.keys.includes(dial?.label));
  return hit || { keys: [], color: "#9cced4", hi: null, lo: null };
}

/** 이름 + 주격 조사. 판별이 안 되는 이름(영문 끝)은 "그 애가". */
export function nameSubject(name) {
  const j = josaIGa(name);
  return j ? `${name}${j}` : "그 애가";
}

/** 이름 + 은/는. */
export function nameTopic(name) {
  const j = josaEunNeun(name);
  return j ? `${name}${j}` : "그 애는";
}

/** 이름 + 와/과. 판별 불가면 이름 없이. */
export function nameWith(name) {
  const j = josaWaGwa(name);
  return j ? `${name}${j}` : "";
}

/** 다이얼 값 → 문장. 지금 값 근처면 null. */
export function dialPhrase(dial, value, name) {
  if (!dial || typeof dial.current !== "number") return null;
  if (Math.abs(value - dial.current) < DIAL_NEAR) return null;
  const m = axisMeta(dial);
  const subj = nameSubject(name);
  const tpl = value > dial.current ? m.hi : m.lo;
  if (tpl) return tpl.replace("{n}", subj);
  // 표에 없는 축 — 라벨로 만든다
  return `${name || "그 애"}의 ${dial.label}${value > dial.current ? "이 아주 높다면" : "이 아주 낮다면"}`;
}

/** 축을 처음 골랐을 때 놓는 값 — 지금 값이 낮으면 크게 올리고, 높으면 내린다(목업과 같다). */
export const dialStartValue = (current) => (current < 50 ? 90 : -60);

export const HERE_TEXT = "바로 지금, 이 자리에서";
export const KEEP_TEXT = "아무것도 바꾸지 않고";

/** 3막 — 발단 2 · 고비 4 · 결말 2 (docs/73 B-3). */
export const ACTS = Object.freeze([
  { n: 1, label: "발단", from: 0, len: 2 },
  { n: 2, label: "고비", from: 2, len: 4 },
  { n: 3, label: "결말", from: 6, len: 2 },
]);

/** 막마다 채운 비율(0~1). */
export function actFill(act, turn, maxTurns = 8) {
  const scale = maxTurns / 8;
  return ACTS.map((a) => {
    if (a.n < act) return 1;
    if (a.n > act) return 0;
    const v = (turn - a.from * scale) / (a.len * scale);
    return Math.max(0.12, Math.min(1, v));
  });
}

/** 남긴 방법 표지. */
export const KEPT = Object.freeze({
  CANON: { label: "있었던 일", tone: "text-lc-tx0 border-lc-tx0/50" },
  DREAM: { label: "꿈", tone: "text-lc-thought border-lc-thought/50" },
  DISCARDED: { label: "없던 일", tone: "text-lc-tx2 border-lc-tx2/50" },
  ACTIVE: { label: "진행 중", tone: "text-lc-teal border-lc-teal/50" },
  ENDED: { label: "고르는 중", tone: "text-lc-teal border-lc-teal/50" },
});

export const INPUT_MODE = Object.freeze({ FREE: "직접 쓰기", CARD: "카드" });

/** 나올 때 한 줄 (docs/73 B-6). */
export const EXIT_LINE = Object.freeze({
  CANON: { tone: "canon", head: "그리고, 그 뒤.", body: "이 이야기는 본편에 이어진다." },
  DREAM: { tone: "dream", head: "…꿈이었다.", body: "외전은 보관함에 남아요." },
  DISCARD: { tone: "plain", head: "없던 일로.", body: "외전은 보관함에 남아요." },
});

/** 직접 쓰기 예시 — 이름이 들어간다. */
export function freeExamples(name) {
  const n = name || "그 애";
  const s = nameSubject(name);
  const w = nameWith(name) || "그 애와";
  return [
    `${w} 단둘이 무인도에 표류했는데, ${s} 나에게만 의지할 수밖에 없다면`,
    `내가 내일 멀리 떠난다고 말한다면, ${n}의 첫마디는`,
    `${s} 사실은 나보다 먼저 나를 알고 있었다면`,
  ];
}

/** "2026-12-15T12:00:00" → "12월 15일". */
export function shortDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 가정 문장 — 서버가 준 premiseText가 있으면 그것. "만약에," 머리는 뗀 본문만 돌려준다. */
export function premiseBody(text) {
  return String(text || "").replace(/^\s*만약에\s*,?\s*/, "");
}
