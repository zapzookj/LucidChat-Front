import { useEffect, useState } from "react";
import { novelApi, novelError } from "../../api/novelApi";
import { Busy, Face, Sheet, SheetTitle } from "./NovelUi";
import { By } from "./NovelWho";
import { TIMES, asCast, beatName, byName, shortName } from "./novelKit";

/** [이야기 · docs/76] 지도 위에 뜨는 창 가운데 큰 것들. */
const Foot = ({ children }) => <div className="foot">{children}</div>;

/** 원작의 '나'로 읽는 이야기에서만 쓴다. 그 밖에는 NovelEnter. */
export function DoorSheet({ m, e, energy, busy, onClose, onPick }) {
  return (
    <Sheet onClose={onClose}>
      <p className="when"><b>{m.whereOf(e)}</b><span>{TIMES[e.time]}</span></p>
      <SheetTitle>어디로 들어갈까요?</SheetTitle>
      <div className="opts">
        {e.doors.map((d, i) => (
          <button type="button" className="opt dr" key={i} disabled={busy} onClick={() => onPick(i)}>
            <Face cast={m.castOf(d.who)} name={d.whoName} /><span><b>{d.title}</b><em>{d.sub}</em></span>
          </button>
        ))}
      </div>
      {energy > 0 && <p className="warn">첫 장면은 그냥 열려요. 그 뒤로는 말을 건넬 때마다 에너지를 {energy}씩 써요.</p>}
      <Foot><button type="button" className="btn g" onClick={onClose}>그만두기</button></Foot>
    </Sheet>
  );
}

/** 지금까지의 이야기 — 한 편의 소설처럼 읽는다. 끝에는 지금 사람들. */
export function BookSheet({ v, m, onClose }) {
  const parts = m.chapters.map((c) => ({ ...c, list: c.episodes.filter((e) => e.state !== "on" && (e.sum || e.def)) })).filter((c) => c.list.length);
  const now = v.open <= v.total ? m.ch(v.open).people : [];
  return (
    <Sheet onClose={onClose}>
      <SheetTitle>{v.title}</SheetTitle>
      {parts.length === 0 && <p className="lead">{v.blurb}</p>}
      {parts.map((c) => (
        <div className="bk" key={c.no}>
          <h3>{c.no}장 {c.name}</h3>
          {c.list.map((e) => (e.keptId ? <div key={e.key} className="mine">{e.by && (asCast(e.by) || !v.me?.hero) && <p className="who2"><By by={e.by} /></p>}<p className="me">{e.sum}</p>{e.left && <p className="me">{e.left}</p>}</div> : <p key={e.key}>{e.def}</p>))}
          {c.news.map((n, i) => <p key={`n${i}`}><b>{n.a}</b> {n.b}</p>)}
        </div>
      ))}
      {v.end && <div className="bk"><h3>{v.end.title || "결말"}</h3>{v.end.text.split(/\n+/).filter((t) => t.trim()).map((t, i) => <p key={i}>{t}</p>)}</div>}
      {now.length > 0 && (
        <div className="bk"><h3>지금 사람들</h3>
          {now.map((p) => { const c = m.castOf(p.who); return <div className="pp" key={p.who}><Face cast={c} /><div><b>{shortName(c?.name)}</b><p className={p.changed ? "me" : ""}>{p.text}</p></div></div>; })}
        </div>
      )}
      <Foot><button type="button" className="btn s" onClick={onClose}>닫기</button></Foot>
    </Sheet>
  );
}

export function LogLines({ messages, meName }) {
  return (
    <div className="logs">
      {messages.flatMap((x, i) => (x.role === "me" ? [<p key={i} className="me"><b className="me">{meName}</b>{x.text}</p>]
        : (x.beats || []).map((b, j) => <p key={`${i}-${j}`}>{b.k === "s" && <b>{beatName(b)}</b>}{b.t}</p>)))}
    </div>
  );
}

export function LogSheet({ v, sceneId, onClose }) {
  const [s, setS] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { novelApi.scene(sceneId).then(setS).catch((e) => setErr(novelError(e))); }, [sceneId]);
  return (
    <Sheet onClose={onClose}>
      <SheetTitle>{s?.title || "지난 대화"}</SheetTitle>
      {s?.by && <p className="who2"><By by={s.by} side={s.kind === "SIDE"} /></p>}
      {err ? <p className="err">{err}</p> : s ? <LogLines messages={s.messages} meName={byName(s.by) || v.me.name} /> : <p className="lead">불러오는 중<Busy /></p>}
      <Foot><button type="button" className="btn s" onClick={onClose}>닫기</button></Foot>
    </Sheet>
  );
}
