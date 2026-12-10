/**
 * [채팅 무대 · aichat docs/70 M-15] 턴별 관계 수치 변화 — 지난 대화에 붙이는 모양.
 *
 * 서버가 대화 기록(GET /chat/rooms/{id}/logs)과 스토리 응답에 실어 주는 것과 같은 모양이다:
 *   [{ characterId, characterName, changes: { affection: 4, trust: -1 } }]
 * 시크릿 축(lust · corruption · obsession)은 서버가 기록 조회에서 빼므로 여기서도 뺀다.
 */
const SECRET = new Set(["lust", "corruption", "obsession"]);

/** 방금 받은 응답의 수치(next)와 그 전 수치(prev)의 차이 — 자유 채팅처럼 응답에 변화 목록이 없는 경로용. 없으면 null. */
export function localStatDeltas(prev, next) {
  if (!next) return null;
  const changes = {};
  Object.keys(next).forEach((key) => {
    if (SECRET.has(key)) return;
    const after = next[key];
    if (after === null || after === undefined) return;
    const d = Number(after) - Number(prev?.[key] || 0);
    if (Number.isFinite(d) && d !== 0) changes[key] = d;
  });
  return Object.keys(changes).length ? [{ characterId: null, characterName: null, changes }] : null;
}

/** 표시용으로 편다: [{ name, items: [{ key, value }] }]. 보여 줄 것이 없으면 빈 배열. */
export function flattenStatDeltas(deltas) {
  if (!Array.isArray(deltas)) return [];
  return deltas
    .map((d) => ({
      name: d?.characterName || null,
      items: Object.entries(d?.changes || {})
        .filter(([key, value]) => !SECRET.has(key) && Number(value) !== 0)
        .map(([key, value]) => ({ key, value: Number(value) })),
    }))
    .filter((d) => d.items.length > 0);
}
