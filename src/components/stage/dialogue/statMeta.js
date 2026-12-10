/**
 * [채팅 무대 4단계] 관계 수치의 이름과 색. 이름은 운영 대사창(DialogueBox STAT_META)과 같다.
 * 용어를 바꿀지("신뢰도"·"믿음" 등)는 aichat docs/70 M-7의 열린 항목이다 — 바꾸면 여기 한 곳만 고친다.
 */
export const STAT_META = Object.freeze({
  intimacy: { label: "친밀도", color: "#60a5fa" },
  affection: { label: "호감도", color: "#f472b6" },
  dependency: { label: "의존도", color: "#a78bfa" },
  playfulness: { label: "장난기", color: "#34d399" },
  trust: { label: "신뢰도", color: "#fbbf24" },
  lust: { label: "음란도", color: "#ef4444" },
  corruption: { label: "타락도", color: "#8b5cf6" },
  obsession: { label: "집착도", color: "#ec4899" },
});
export const DOWN_COLOR = "#8fa0c8";
export const statMeta = (key) => (Object.prototype.hasOwnProperty.call(STAT_META, key) ? STAT_META[key] : { label: String(key), color: "#aab" });

/** 관계 단계 이름 (운영 상태창 RELATION_THEME의 ko와 같다). */
export const STATUS_KO = Object.freeze({ STRANGER: "타인", ACQUAINTANCE: "지인", FRIEND: "친구", LOVER: "연인", ENEMY: "적대" });
export const statusKo = (level) => (Object.prototype.hasOwnProperty.call(STATUS_KO, level) ? STATUS_KO[level] : "");
