import { useState } from "react";
import { NewPersonaSheet } from "./NovelWho";

/** 데려갈 수 있는 사람들. 새로 만들면 다시 읽고 그 사람을 고른다. */
export function usePersonas(roles, reload, onPick) {
  const [form, setForm] = useState(false);
  const done = async (p) => {
    setForm(false);
    const list = await reload();
    const r = list?.roles.find((x) => x.personaId === p.personaId);
    if (r && !r.block) onPick(r.ref);
  };
  const sheet = form ? <NewPersonaSheet full={roles.slotUsed >= roles.slotLimit} limit={roles.slotLimit} onClose={() => setForm(false)} onMade={done} /> : null;
  return { sheet, onNew: () => setForm(true) };
}
