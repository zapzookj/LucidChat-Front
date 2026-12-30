import { useCallback, useEffect, useState } from "react";
import { novelApi, novelError } from "../../api/novelApi";
import { Busy, Face, Sheet, SheetTitle } from "./NovelUi";
import { By, Personas } from "./NovelWho";
import { usePersonas } from "./usePersonas";
import { TIMES, asCast, beatName, byName, firstOf, jo, placeImg, readWho, saveWho, shortName, useImages, useProbe } from "./novelKit";

/** [이야기 · docs/76] 지도 위에 뜨는 창 가운데 큰 것들. */
const Foot = ({ children }) => <div className="foot">{children}</div>;

/** 원작의 '나'로 읽는 이야기에서만 쓴다. 그 밖에는 NovelEnter. */
export function DoorSheet({ m, e, energy, busy, onClose, onPick }) {
  const pending = m.sides.some((s) => !s.kept);
  return (
    <Sheet onClose={onClose}>
      <p className="when"><b>{e.date}</b><span>{m.placeOf(e.place)?.name} · {TIMES[e.time]}</span></p>
      <SheetTitle>어디로 들어갈까요?</SheetTitle>
      {pending && <p className="lead">새 장면을 남기면, 앞에 넣어 두고 끝내지 않은 장면은 사라져요.</p>}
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

/** 지금까지의 이야기 — 한 편의 소설처럼 읽는다. */
export function BookSheet({ v, m, onClose }) {
  const order = { day: 0, sunset: 1, night: 2 };
  const parts = v.chapters.filter((c) => c.no < v.open || m.kept(c.no));
  // 사람들이 누구를 어떻게 기억하는가 — 페르소나마다 따로
  const left = new Map();
  for (const x of [...m.eps.filter((e) => e.keptId), ...m.sides.filter((s) => s.kept)].sort((a, b) => a.no - b.no)) {
    if (!x.by || !x.left) continue;
    const quiet = x.by.weight === "EXTRA", k = quiet ? "?" : x.by.key;
    if (!left.has(k)) left.set(k, { title: quiet ? "아무도 모르는 흔적" : asCast(x.by) ? `${byName(x.by)}${jo(byName(x.by), "이", "가")} 한 일로 남은 것` : `사람들이 기억하는 ${x.by.name}`, list: [] });
    left.get(k).list.push(x.left);
  }
  return (
    <Sheet onClose={onClose}>
      <p className="when">{v.title}</p>
      <SheetTitle>{v.finished ? "이야기가 끝났어요" : "지금까지의 이야기"}</SheetTitle>
      {parts.length === 0 ? <><p className="lead">{v.blurb}</p><p className="lead">장면에 들어가거나 장을 넘기면 그 뒤의 이야기가 여기 쌓여요.</p></> : (
        <>
          <p className="lead"><span className="me">연보라색 글</span>은 내가 들어간 장면이에요.</p>
          {parts.map((c) => (
            <div className="bk" key={c.no}>
              <h3>{c.no}장 {c.name}</h3>
              {!v.original && !m.kept(c.no) && <p className="who2">들어가지 않은 장</p>}
              {[...c.episodes].sort((a, b) => order[a.time] - order[b.time]).filter((e) => c.no < v.open || e.keptId)
                .map((e) => (e.keptId ? <div key={e.key} className="mine">{e.by && <p className="who2"><By by={e.by} />{e.title}</p>}<p className="me">{e.sum}</p></div> : <p key={e.key}>{e.def}</p>))}
              {c.sides.filter((s) => s.kept).map((s) => <div key={s.sceneId} className="mine">{s.by && <p className="who2"><By by={s.by} side />{shortName(m.castOf(s.who)?.name)}, 단둘이</p>}<p className="me">{s.sum}</p></div>)}
            </div>
          ))}
          {[...left].map(([k, x]) => <div className="trace me1" key={k}><small>{x.title}</small>{x.list.map((t, i) => <p key={i}>{t}</p>)}</div>)}
        </>
      )}
      <Foot><button type="button" className={`btn ${v.finished ? "p" : "s"}`} onClick={onClose}>{v.finished ? "지도로 돌아가기" : "닫기"}</button></Foot>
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

/** 장면 넣기 — 마지막으로 닫힌 장과 지금 장 사이에만. */
export function AddSheet({ v, busy, onClose, onStart }) {
  const awayOf = (k) => v.away.find((a) => a.who === k)?.why;
  const places = v.places.filter((p) => p.open);
  const [who, setWho] = useState(() => v.cast.find((c) => !awayOf(c.key))?.key || "");
  const [place, setPlace] = useState(places[0]?.key || "");
  const [time, setTime] = useState("day");
  const [wish, setWish] = useState("");
  const [roles, setRoles] = useState(null);
  const hero = !!v.me?.hero;
  const [me, setMe] = useState(hero ? "s" : "");
  const [others, setOthers] = useState(!hero); // 주인공이 있는 이야기에서는 다른 사람을 고를 때만 펼친다
  const [lost, setLost] = useState("");
  const load = useCallback(() => novelApi.roles(v.id).then((x) => { setRoles(x); setLost(""); setMe((p) => p || firstOf(x.roles, v.id)); return x; }).catch((x) => { setLost(novelError(x)); return null; }), [v.id]);
  useEffect(() => {
    if (!v.original && others) load();
  }, [load, v.original, others]);
  const mine = usePersonas(roles || { slotUsed: 0, slotLimit: 1 }, load, setMe);
  useImages();
  useProbe(places.map((p) => placeImg(p, time, 320)));
  const no = v.open - 1;
  const undone = v.chapters[no - 1].sides.find((s) => !s.kept);
  // 만날 수 있는 사람을 앞에
  const cast = [...v.cast].sort((a, b) => Number(!!awayOf(a.key)) - Number(!!awayOf(b.key)));
  if (mine.sheet) return mine.sheet; // 고르던 것은 그대로 남는다
  return (
    <Sheet onClose={onClose}>
      <SheetTitle>{no}장과 {no + 1}장 사이에 장면 넣기</SheetTitle>
      <p className="lead">한 사람과 보내는 작은 장면이에요. 큰 흐름은 바꾸지 않아요.</p>
      {undone && <p className="warn">{shortName(v.cast.find((c) => c.key === undone.who)?.name)}, 단둘이 하던 장면이 아직 끝나지 않았어요. 새로 넣으면 그 대화는 지워져요.</p>}
      {!v.original && !others && <button type="button" className="aside" onClick={() => setOthers(true)}>{v.me.name} 말고 다른 사람으로 넣기</button>}
      {!v.original && others && <><div className="f">누구로</div>{roles ? <Personas roles={roles.roles} sel={me} onPick={setMe} onNew={mine.onNew} onAge={mine.onAge} /> : lost ? <p className="err">{lost} <button type="button" className="btn g" onClick={load}>다시 불러오기</button></p> : <p className="lead">불러오는 중<Busy /></p>}</>}
      <div className="f">누구와</div>
      <div className="whos" role="group" aria-label="누구와">
        {cast.map((c) => { const y = awayOf(c.key); return (
          <button type="button" key={c.key} className={c.key === who ? "on" : ""} aria-pressed={c.key === who} disabled={!!y} onClick={() => setWho(c.key)}>
            <Face cast={c} /><span><b>{shortName(c.name)}</b>{y && <small>{y}</small>}</span>
          </button>); })}
      </div>
      <div className="f">어디서</div>
      <div className="places" role="group" aria-label="장소">
        {places.map((p) => { const u = placeImg(p, time, 320); return (
          <button type="button" key={p.key} className={`pl ${p.key === place ? "on" : ""}`} aria-pressed={p.key === place} style={u ? { backgroundImage: `url("${u}")` } : { background: "var(--lc-surface2)" }} onClick={() => setPlace(p.key)}><span>{p.name}</span></button>); })}
      </div>
      <div className="f">시간대</div>
      <div className="seg" role="group" aria-label="시간대">
        {Object.entries(TIMES).map(([k, n]) => <button type="button" key={k} className={k === time ? "on" : ""} aria-pressed={k === time} onClick={() => setTime(k)}>{n}</button>)}
      </div>
      <label className="f" htmlFor="nv-wish">어떤 일이 있나요? (선택)</label>
      <textarea className="ta" id="nv-wish" maxLength={300} style={{ minHeight: 72 }} placeholder="비워 두면 AI가 정해요." value={wish} onChange={(e) => setWish(e.target.value)} />
      <Foot><button type="button" className="btn p" disabled={busy || !who || !place || (!v.original && !me)} onClick={() => { if (me && !hero) saveWho(v.id, { ...readWho(v.id), ref: me }); onStart({ who, place, time, wish: wish.trim(), as: me || undefined }); }}>넣고 시작하기</button><button type="button" className="btn g" onClick={onClose}>그만두기</button></Foot>
    </Sheet>
  );
}
