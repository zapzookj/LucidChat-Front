import { useState } from "react";
import { AgeSheet, NewPersonaSheet } from "./NovelWho";

/** 데려갈 수 있는 사람들. 새로 만들거나 나이를 적으면 다시 읽고 그 사람을 고른다. */
export function usePersonas(roles, reload, onPick) {
  const [form, setForm] = useState(null); // { k: "new" } | { k: "age", role }
  const done = async (p) => {
    setForm(null);
    const list = await reload();
    const r = list?.roles.find((x) => x.personaId === p.personaId);
    if (r && !r.block) onPick(r.ref);
  };
  const sheet = form?.k === "new" ? <NewPersonaSheet full={roles.slotUsed >= roles.slotLimit} limit={roles.slotLimit} onClose={() => setForm(null)} onMade={done} />
    : form?.k === "age" ? <AgeSheet role={form.role} onClose={() => setForm(null)} onSaved={done} /> : null;
  return { sheet, onNew: () => setForm({ k: "new" }), onAge: (role) => setForm({ k: "age", role }) };
}
