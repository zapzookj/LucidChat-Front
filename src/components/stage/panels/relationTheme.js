/**
 * [채팅 무대 5단계] 관계 단계의 이름 · 색. 운영 상태창(BiometricStatusPanel)의 RELATION_THEME과 같은 값이다.
 * 관계 보기 · 승급 연출 · 프로필이 함께 쓴다.
 */
export const RELATION_THEME = Object.freeze({
  STRANGER: { ko: "타인", accent: "#94a3b8" },
  ACQUAINTANCE: { ko: "지인", accent: "#34d399" },
  FRIEND: { ko: "친구", accent: "#60a5fa" },
  LOVER: { ko: "연인", accent: "#f472b6" },
  ENEMY: { ko: "적대", accent: "#ef4444" },
});

/** 올라가는 순서. 적대는 사다리 밖이다. */
export const RELATION_STEPS = Object.freeze(["STRANGER", "ACQUAINTANCE", "FRIEND", "LOVER"]);

export const relationTheme = (level) => RELATION_THEME[level] || RELATION_THEME.STRANGER;

/** 받침이 있으면 true (한글 음절이 아니면 false). */
const hasBatchim = (word) => {
  const c = String(word || "").trim().slice(-1).charCodeAt(0);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
};

/** 조사 붙이기: josa("아이리", "와", "과") → "아이리와". 첫 번째가 받침 없을 때 꼴. */
export const josa = (word, noBatchim, withBatchim) => `${word}${hasBatchim(word) ? withBatchim : noBatchim}`;
