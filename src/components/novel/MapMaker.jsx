import { useEffect, useRef, useState } from "react";
import { Icon } from "./NovelUi";
import { Card, Head } from "./MapCard";
import { autoTitle, placeSmall } from "./novelKit";

/** [이야기 · docs/76 13절] 장면 만들기 — 무슨 일이 벌어지는지, 이야기가 얼마나 움직이는지, 누가 어디서. 고르는 대로 카드와 길이 바뀐다. */
const MOVE = [["C", "가볍게 들러요", "예: 새벽에 둘이 강가를 걷는다"], ["B", "조금 바뀔 수 있어요", "예: 숨겨 온 일을 먼저 털어놓는다"], ["A", "크게 갈려요", "예: 두 사람이 나를 사이에 두고 맞선다"]];
const ROAD = {
  C: <><path className="r" d="M4 40H92" /><path className="g" d="M48 40V22" /><circle cx="48" cy="14" r="8" /></>,
  B: <><path className="r" d="M4 28H92" /><path className="g" d="M58 28q12 2 18 14" /><rect x="34" y="17" width="28" height="22" rx="5" /></>,
  A: <><path className="r" d="M4 28H48C66 28 72 12 92 12" /><path className="g2" d="M48 28C66 28 72 46 92 46" /><rect x="24" y="12" width="36" height="32" rx="6" /></>,
};
const url = (u) => (u ? { backgroundImage: `url("${u}")` } : undefined);
const calm = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;

/**
 * @param old   고치는 장면. 없으면 새로 만든다
 * @param near  바로 앞 장면 — 장소를 직접 적으면 그림을 빌리고, 처음 고른 장소가 된다
 * @param draft 쓰다 만 것
 */
export default function MapMaker({ v, m, ph, old, near, draft, busy, error, onDraft, onClose, onSave }) {
  const [x, setX] = useState(() => (old ? { say: old.say || "", size: old.size, who: old.who, place: old.spot ? null : old.place, spot: old.spot || "", name: old.name || "", idea: null }
    : draft || { say: "", size: "C", who: [], place: m.been().some((p) => p.key === near.place) ? near.place : m.been()[0]?.key || null, spot: "", name: "", idea: null }));
  const [miss, setMiss] = useState(null); // { k: "who" | "spot", n } — 빠뜨린 곳
  const before = useRef(null); // 제안을 고르기 전에 적어 둔 것
  const box = useRef(null), whoRef = useRef(null), spotRef = useRef(null);
  const ideas = old ? [] : m.ch(v.open).ideas.filter((d) => d.who.length > 0 && d.who.every((k) => !m.awayOf(k)));
  const put = (p) => { const n = { ...x, ...p }; setX(n); if (!old) onDraft(n); };

  useEffect(() => {
    const from = document.activeElement;
    box.current?.querySelector("h3")?.focus({ preventScroll: true });
    return () => { if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, []);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); close.current(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);

  const idea = x.idea == null ? null : ideas[x.idea];
  const pick = (i) => {
    if (x.idea === i) { put({ ...(before.current || {}), idea: null }); before.current = null; return; }
    if (x.idea == null) before.current = { say: x.say, size: x.size, who: x.who, place: x.place, spot: x.spot, name: x.name };
    const d = ideas[i], known = m.v.places.some((p) => p.key === d.place && p.open);
    put({ idea: i, say: d.say, size: d.size, who: d.who, place: known ? d.place : near.place, name: "" });
  };
  const names = x.who.map((k) => m.castOf(k)?.name || "");
  const auto = idea ? idea.title : autoTitle(x.say, names);
  const save = () => {
    const bad = !x.who.length ? "who" : x.place == null && !x.spot.trim() ? "spot" : null;
    if (bad) {
      setMiss((p) => ({ k: bad, n: (p?.n || 0) + 1 }));
      const el = (bad === "who" ? whoRef : spotRef).current;
      el?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
      (bad === "who" ? el?.querySelector("button:not(:disabled)") : el)?.focus({ preventScroll: true });
      return;
    }
    onSave({ say: x.say.trim(), size: x.size, who: x.who, place: x.place, spot: x.place == null ? x.spot.trim() : null, name: x.name.trim() || (idea ? idea.title : "") });
  };

  const places = m.been(idea?.place);
  const card = { key: "pv", no: v.open, state: "on", size: x.size, title: x.name.trim() || auto || " ", place: x.place ?? near.place, spot: x.place == null ? x.spot.trim() || " " : null, time: near.time, lead: x.who[0], who: x.who, mine: true };
  const y = x.size === "C" ? 70 : 0;
  return (
    <div className="veil">
      <div className="sheet wide" role="dialog" aria-modal="true" aria-labelledby="nm-mk" ref={box}>
        <h3 id="nm-mk" tabIndex={-1}>{old ? "장면 고치기" : "장면 만들기"}</h3>
        <div className="mk2">
          <div className="pc0">
            <div className="pv" aria-hidden="true"><div className="at">
              <svg className="lines">
                <path className="bed" d={`M-600 ${y}H600`} /><path className="maybe" d={`M-600 ${y}H600`} />
                {x.size === "C" && <path className="maybe" d={`M0 ${y}V-60`} />}
                {x.size === "B" && <path className="tw" stroke="#e6c48d" d="M80 10C130 20 150 60 168 88" />}
                {x.size === "A" && ["gb", "gl"].map((c) => <path key={c} className={c} stroke="#e6c48d" d={ph ? "M0 0C110 4 200 40 240 100" : "M0 0C60 30 110 90 146 180"} />)}
              </svg>
              {x.size === "A" && <div className="unborn" style={ph ? { left: 230, top: 100 } : { left: 129, top: 163 }}><i /></div>}
              <div className={`nd ${x.size} on ${x.who.length ? "" : "blank"}`} style={{ left: 0, top: x.size === "C" ? -62 : 0 }}><Card still m={m} e={card} ph={ph} /></div>
            </div></div>
            <input className="ti name" maxLength={24} aria-label="장면 이름" placeholder={auto || "장면 이름"} value={x.name} onChange={(e) => put({ name: e.target.value })} />
          </div>
          <div className="fm">
            {ideas.length > 0 && (
              <div className="ideas" role="group" aria-label="이런 장면은 어때요">
                {ideas.map((d, i) => (
                  <button type="button" key={i} className={`idea ${d.size}`} aria-pressed={x.idea === i} onClick={() => pick(i)}>
                    <i style={url(placeSmall(m.placeOf(d.place), near.time))} /><span className="fs">{d.who.slice(0, 3).map((k) => <Head key={k} cast={m.castOf(k)} />)}</span><b>{d.title}</b>
                  </button>
                ))}
              </div>
            )}
            <label className="f" htmlFor="nm-say">무슨 일이 벌어지나요</label>
            <textarea id="nm-say" maxLength={300} value={x.say} placeholder={MOVE.find((k) => k[0] === x.size)[2]} onChange={(e) => put({ say: e.target.value, idea: null })} />
            <span className="f" id="nm-lm">이 장면에서 이야기가 바뀌나요</span>
            <div className="mvs" role="group" aria-labelledby="nm-lm">
              {MOVE.map(([k, t]) => <button type="button" key={k} className={`mo ${k}`} aria-pressed={x.size === k} onClick={() => put({ size: k })}><svg viewBox="0 0 96 56" aria-hidden="true">{ROAD[k]}</svg>{t}</button>)}
            </div>
            <span className="f" id="nm-lw">누가 나오나요</span>
            <div key={`w${miss?.k === "who" ? miss.n : 0}`} ref={whoRef} className={`chips ${miss?.k === "who" && !x.who.length ? "miss" : ""}`} role="group" aria-labelledby="nm-lw">
              {m.met([...x.who, ...(idea?.who || [])]).map((c) => { const why = m.awayOf(c.key); return (
                <button type="button" key={c.key} className="chip" disabled={!!why} title={why || undefined} aria-pressed={x.who.includes(c.key)}
                  onClick={() => put({ who: x.who.includes(c.key) ? x.who.filter((k) => k !== c.key) : [...x.who, c.key] })}><Head cast={c} />{c.name}</button>); })}
            </div>
            <span className="f" id="nm-lp">어디서</span>
            <div className="pls" role="group" aria-labelledby="nm-lp">
              {places.map((p) => <button type="button" key={p.key} className="pcc" aria-pressed={x.place === p.key} onClick={() => put({ place: p.key })}><i style={url(placeSmall(p, near.time))} />{p.name}</button>)}
              <button type="button" className="pcc" aria-pressed={x.place == null} onClick={() => { put({ place: null }); setTimeout(() => spotRef.current?.focus(), 0); }}><i className="ow"><Icon k="pen" /></i>다른 곳</button>
            </div>
            {x.place == null && <input ref={spotRef} className={`ti spot ${miss?.k === "spot" && !x.spot.trim() ? "miss" : ""}`} maxLength={30} aria-label="어디인가요" placeholder="예: 눈 덮인 산길의 주막" value={x.spot} onChange={(e) => put({ spot: e.target.value })} />}
            <p className="sr" role="alert">{miss ? (miss.k === "who" ? "함께할 사람을 골라 주세요." : "어디인지 적어 주세요.") : ""}</p>
            {error && <p className="err" role="alert">{error}</p>}
          </div>
        </div>
        <div className="act"><button type="button" className="btn p" disabled={busy} onClick={save}>{old ? "고치기" : "길 위에 놓기"}</button><button type="button" className="btn s" onClick={onClose}>그만두기</button></div>
      </div>
    </div>
  );
}
