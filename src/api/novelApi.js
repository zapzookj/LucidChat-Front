import api from "./axios";
import { API_BASE_URL, refreshAccessToken } from "./refreshLock";

/** [이야기 · aichat docs/76] API. 계약의 정본은 백엔드 NovelController·NovelDtos. */
const B = "/novels";
const d = (p) => p.then((r) => r.data);

/** 1분 넘게 걸리는 초안. 화면을 껐다 켜면 연결이 끊기므로 같은 번호로 다시 물어 쓰던 것을 이어받는다(서버가 10분 동안 갖고 있다). */
async function draft(path, body) {
  const ticket = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  for (let n = 1; ; n += 1) {
    try {
      return await d(api.post(`${B}/draft/${path}`, { ...body, ticket }));
    } catch (e) {
      if (e?.response || n > 3) throw e;
      await new Promise((r) => setTimeout(r, 1500 * n));
    }
  }
}

export const novelApi = {
  worlds: () => d(api.get(`${B}/worlds`)),
  heroes: (body) => draft("heroes", body),
  enrich: (body) => draft("enrich", body),
  pitches: (body) => draft("pitches", body),
  list: () => d(api.get(B)),
  make: (body) => d(api.post(B, body)),
  get: (id) => d(api.get(`${B}/${id}`)),
  retry: (id) => d(api.post(`${B}/${id}/retry`)),
  remove: (id) => d(api.delete(`${B}/${id}`)),
  next: (id, from) => d(api.post(`${B}/${id}/next`, null, { params: { from } })),
  rewind: (id, chapter, keepCopy) => d(api.post(`${B}/${id}/rewind`, { chapter, keepCopy })),
  roles: (id) => d(api.get(`${B}/${id}/roles`)),
  hint: (id, body) => d(api.post(`${B}/${id}/hint`, body)),
  // 페르소나는 이야기 밖에서도 쓰는 것이라 주소가 따로다
  newPersona: (body) => d(api.post("/personas/cards", body)),
  // 내가 만든 장면. body = { after, say, size, who[], place | spot, name }
  addMade: (id, body) => d(api.post(`${B}/${id}/made`, body)),
  editMade: (id, key, body) => d(api.put(`${B}/${id}/made/${key}`, body)),
  dropMade: (id, key) => d(api.delete(`${B}/${id}/made/${key}`)),
  startScene: (id, body) => d(api.post(`${B}/${id}/scenes`, body)),
  scene: (sid) => d(api.get(`${B}/scenes/${sid}`)),
  finish: (sid) => d(api.post(`${B}/scenes/${sid}/finish`)),
  keep: (sid) => d(api.post(`${B}/scenes/${sid}/keep`)),
  drop: (sid) => d(api.delete(`${B}/scenes/${sid}`)),
};

/** 화면에 보일 오류 문장. 서버가 해요체 문장을 준 때만 그대로 쓴다. */
export function novelError(e, fallback = "잠시 뒤에 다시 해 주세요.") {
  const status = e?.response?.status ?? e?.status;
  const data = e?.response?.data ?? e;
  if (status === 429) return "조금만 천천히요. 잠시 뒤에 다시 눌러 주세요.";
  if (status === 402) return data?.code === "PREMIUM_REQUIRED" && data.message ? data.message : "에너지가 모자라요.";
  return [400, 409, 502].includes(status) && data?.message ? data.message : fallback;
}

/**
 * 한 턴. 비트가 만들어지는 대로 onBeat로 온다.
 * 끝나면 done 이벤트의 내용을 돌려주고, 실패하면 { status?, code?, message }를 던진다.
 */
export async function novelTurn(sceneId, text, turn, onBeat, signal, retried = false) {
  const res = await fetch(`${API_BASE_URL}${B}/scenes/${sceneId}/turn`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
      Accept: "text/event-stream, application/json", // json이 없으면 오류 본문이 오지 못한다
    },
    body: JSON.stringify({ text, turn }),
    credentials: "include",
    signal,
  });
  if (res.status === 401 && !retried && (await refreshAccessToken())) return novelTurn(sceneId, text, turn, onBeat, signal, true);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw { ...body, status: res.status };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let done = null;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += decoder.decode(chunk.value, { stream: true }).replace(/\r/g, "");
      const blocks = buf.split("\n\n");
      buf = blocks.pop();
      for (const block of blocks) {
        const name = /^event:\s*(.*)$/m.exec(block)?.[1]?.trim();
        const data = /^data:\s*(.*)$/m.exec(block)?.[1];
        if (!name || !data) continue;
        const json = JSON.parse(data);
        if (name === "beat") onBeat(json);
        else if (name === "done") done = json;
        else if (name === "error") throw { ...json, status: 502 };
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  if (!done) throw { message: "연결이 끊겼어요." };
  return done;
}
