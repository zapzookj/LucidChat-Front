import { useEffect, useRef, useState } from "react";
import { novelApi, novelError } from "../../api/novelApi";
import { Face, Icon, Sheet, SheetTitle } from "./NovelUi";
import { byName, byText, shortName } from "./novelKit";

/** [이야기 · docs/76 10절] '누구로'에 관한 부품 — 배지, 장면 속 자리, 페르소나 고르기·만들기. */

export const By = ({ by, side }) => (by ? <span className="role">{side ? byName(by) : byText(by)}</span> : null);

// 비중에 따라 내가 한가운데 → 곁 → 가장자리로 옮겨 간다. [왼쪽 %, 위 %, 크기 배율]
const POS = {
  MAIN: { me: [50, 63, 1.2], o: [[[24, 40, 0.9]], [[24, 40, 0.85], [76, 40, 0.85]], [[20, 46, 0.78], [50, 20, 0.78], [80, 46, 0.78]]] },
  SUB: { me: [82, 64, 0.88], o: [[[42, 46, 1.1]], [[28, 46, 1.08], [56, 46, 1.08]], [[17, 46, 0.9], [39, 46, 0.9], [61, 46, 0.9]]] },
  EXTRA: { me: [11, 28, 0.55], o: [[[55, 52, 1.1]], [[42, 52, 1.08], [70, 52, 1.08]], [[33, 54, 0.9], [56, 54, 0.9], [79, 54, 0.9]]] },
};
const GAZE = { MAIN: "모두 나를 보고 있어요", SUB: "나는 바로 곁에 있어요", EXTRA: "아직 아무도 나를 신경 쓰지 않아요" };

/**
 * 장면 속 자리 — 글자 도장으로 누가 어디 서 있는지 보인다.
 * me: { name, cast? } | others: 인물들 | on: 지금 말하는 인물의 key
 */
export function Ring({ me, others, weight, on, mobile, play }) {
  const w = me.cast ? "MAIN" : weight, list = others.slice(0, 3), more = others.length - 3;
  const size = mobile ? (play ? 72 : 46) : 104, dy = mobile ? (play ? -8 : -6) : -3;
  const at = ([x, y, k]) => ({ left: `${x}%`, top: `${mobile && !play ? 32 + (y - 46) * 0.5 : y + dy}%`, "--s": `${Math.round(size * k)}px` });
  return (
    <div className="scene" aria-hidden="true">
      <div className="lamp" />
      {list.map((c, i) => (
        <div key={c.key} className={`who ${on === c.key ? "on" : ""}`} style={at(POS[w].o[list.length - 1][i])}>
          <Face cast={c} /><b>{shortName(c.name)}{i === 2 && more > 0 ? ` 외 ${more}명` : ""}</b>
        </div>
      ))}
      <div className="who me" style={at(POS[w].me)}><Face cast={me.cast} name={me.name} /><b>{me.cast ? shortName(me.name) : me.name}</b></div>
      {!play && <p className="gaze">{me.cast ? `나는 ${shortName(me.name)}` : GAZE[w]}</p>}
    </div>
  );
}

const BLOCK = { NO_AGE: "나이를 적어 주세요", MINOR: "19세부터 들어갈 수 있어요", SAME_NAME: "등장인물과 이름이 같아요" };

/** 내 페르소나 한 줄. 나이가 비어 있으면 그 자리에서 적게 하고, 들어갈 수 없는 사람은 까닭을 보인다. */
export function Personas({ roles, sel, onPick, onNew, onAge }) {
  const list = [...roles].sort((a, b) => Number(!!a.block) - Number(!!b.block));
  const row = useRef(null);
  useEffect(() => { // 고른 사람이 줄 밖에 있으면 보이는 데로
    const p = row.current, on = p?.querySelector(".on");
    if (!on) return;
    const a = on.getBoundingClientRect(), b = p.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) p.scrollLeft += a.left - b.left - 64;
  }, [sel, roles]);
  return (
    <div ref={row} className="ps" role="group" aria-label="내 페르소나">
      <button type="button" className="mk" aria-label="새 페르소나 만들기" onClick={onNew}><span className="fc"><Icon k="plus" /></span><small>새로</small></button>
      {list.map((r) => (
        <button type="button" key={r.ref} data-ref={r.ref} className={`mine ${sel === r.ref ? "on" : ""}`} aria-pressed={sel === r.ref}
          disabled={!!r.block && r.block !== "NO_AGE"} onClick={() => (r.block ? onAge(r) : onPick(r.ref))}>
          <Face name={r.name} /><b>{r.name}</b><small>{BLOCK[r.block] || r.line || "아직 소개가 없어요"}</small>
        </button>
      ))}
    </div>
  );
}

const useSave = (fn, onDone) => {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (...a) => {
    if (busy) return;
    setBusy(true);
    try { onDone(await fn(...a)); } catch (e) { setErr(novelError(e)); setBusy(false); }
  };
  return { err, setErr, busy, save };
};
const badAge = (t) => (!/^\d+$/.test(t.trim()) ? "나이를 숫자로 적어 주세요." : +t < 19 ? "이 이야기에는 19세 이상만 들어갈 수 있어요." : "");

export function NewPersonaSheet({ full, limit, onClose, onMade }) {
  const { err, setErr, busy, save } = useSave(novelApi.newPersona, onMade);
  const submit = (e) => {
    e.preventDefault();
    const f = e.currentTarget.elements, name = f.name.value.trim(), young = badAge(f.age.value), personaText = f.text.value.trim();
    if (!name || !personaText) { setErr("이름과 어떤 사람인지 적어 주세요."); (name ? f.text : f.name).focus(); return; }
    if (young) { setErr(young); f.age.focus(); return; }
    save({ name, age: Number(f.age.value), personaText });
  };
  if (full) {
    return (
      <Sheet onClose={onClose}>
        <SheetTitle>페르소나 자리가 다 찼어요</SheetTitle>
        <p className="lead">{limit}명까지 둘 수 있어요. 페르소나 화면에서 하나를 정리하면 새로 만들 수 있어요.</p>
        <div className="foot"><button type="button" className="btn s" onClick={onClose}>닫기</button></div>
      </Sheet>
    );
  }
  return (
    <Sheet onClose={onClose}>
      <SheetTitle>새 페르소나</SheetTitle>
      <p className="lead">다른 이야기에서도 쓸 수 있어요. 사람들은 페르소나마다 따로 기억해요.</p>
      <form onSubmit={submit} noValidate>
        <div className="two">
          <div><label className="f" htmlFor="nv-pn">이름</label><input className="ti1" id="nv-pn" name="name" maxLength={12} autoComplete="off" /></div>
          <div><label className="f" htmlFor="nv-pa">나이</label><input className="ti1" id="nv-pa" name="age" inputMode="numeric" maxLength={3} autoComplete="off" /></div>
        </div>
        <label className="f" htmlFor="nv-pt">어떤 사람인가요?</label>
        <textarea className="ta" id="nv-pt" name="text" maxLength={300} style={{ minHeight: 92 }} placeholder="예: 길 잃은 우편배달부. 겁이 많지만 남의 편지는 꼭 전한다." />
        <p className="err" role="alert">{err}</p>
        <div className="foot"><button type="submit" className="btn p" disabled={busy}>만들고 고르기</button><button type="button" className="btn s" onClick={onClose}>그만두기</button></div>
      </form>
    </Sheet>
  );
}

export function AgeSheet({ role, onClose, onSaved }) {
  const { err, setErr, busy, save } = useSave((age) => novelApi.fillAge(role.personaId, age), onSaved);
  const submit = (e) => {
    e.preventDefault();
    const age = e.currentTarget.elements.age.value;
    if (badAge(age)) { setErr(badAge(age)); return; }
    save(Number(age));
  };
  return (
    <Sheet onClose={onClose}>
      <SheetTitle>{role.name}의 나이를 적어 주세요</SheetTitle>
      <p className="lead">나이가 비어 있어서 아직 들어갈 수 없어요. 이 페르소나에 저장돼요.</p>
      <form onSubmit={submit} noValidate>
        <label className="f" htmlFor="nv-age">나이</label>
        <input className="ti1" id="nv-age" name="age" inputMode="numeric" maxLength={3} autoComplete="off" style={{ maxWidth: 140 }} />
        <p className="err" role="alert">{err}</p>
        <div className="foot"><button type="submit" className="btn p" disabled={busy}>저장하고 고르기</button><button type="button" className="btn s" onClick={onClose}>그만두기</button></div>
      </form>
    </Sheet>
  );
}
