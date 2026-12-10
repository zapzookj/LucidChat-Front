/**
 * [채팅 무대 6단계] 스토리 인물의 색 — 운영 `utils/characterColor.js`의 순서(분홍 · 하늘 · 초록 · 호박 · 보라)와 같다.
 * 그쪽은 Tailwind 클래스 묶음이라 인라인 색이 필요한 무대 패널용으로 같은 순서의 색값만 둔다.
 */
const HEX = ["#fda4af", "#7dd3fc", "#6ee7b7", "#fcd34d", "#c4b5fd"];
export const NEUTRAL_HEX = "#9aa0b8";

/** 방의 인물 목록에서 차례로 색을 준다. 목록에 없으면(해설 · 지나가는 인물) 회색. */
export function heroineHex(characterId, heroines) {
  const i = (heroines || []).findIndex((h) => h.characterId === characterId);
  return i < 0 ? NEUTRAL_HEX : HEX[i % HEX.length];
}

/** 말한 사람 이름으로 찾는다(지난 대화는 이름만 갖고 있다). */
export function heroineHexByName(name, heroines) {
  const h = (heroines || []).find((x) => x.name === name);
  return h ? heroineHex(h.characterId, heroines) : NEUTRAL_HEX;
}
