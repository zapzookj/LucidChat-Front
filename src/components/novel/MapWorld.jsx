import { memo, useEffect, useMemo, useState } from "react";
import { Icon } from "./NovelUi";
import { Card, Head } from "./MapCard";
import { placeSmall } from "./novelKit";
import { away, bez, curve, dOf, exitOf, headSlot, onRoad, road } from "./mapLayout";

/** [이야기 · docs/76 13절] 지도에 그려지는 것 전부 — 땅·길·장면·문. 카메라는 mapCamera가 움직인다. */

/* ── 땅: 가장자리를 미리 흐려 둔 그림 (화면에서 가리개를 씌우면 지도가 버벅인다) ── */
const baked = new Map();
function bake(src, tall) {
  const key = `${src}|${tall}`;
  if (!baked.has(key)) {
    baked.set(key, (async () => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.src = src;
      await im.decode();
      const c = document.createElement("canvas"), w = tall ? 400 : 600, h = tall ? 600 : 400, x = c.getContext("2d");
      c.width = w;
      c.height = h;
      const z = Math.max(w / im.width, h / im.height);
      x.drawImage(im, (w - im.width * z) / 2, (h - im.height * z) / 2, im.width * z, im.height * z);
      x.globalCompositeOperation = "destination-in";
      x.scale(w / 2, h / 2);
      const g = x.createRadialGradient(1, 1, 0.12, 1, 1, 1);
      [[0, 1], [0.45, 0.8], [0.75, 0.32], [1, 0]].forEach(([o, a]) => g.addColorStop(o, `rgba(0,0,0,${a})`));
      x.fillStyle = g;
      x.fillRect(0, 0, 2, 2);
      return URL.createObjectURL(await new Promise((r) => { c.toBlob(r, "image/webp", 0.8); }));
    })().catch(() => ""));
  }
  return baked.get(key);
}
function Land({ src, tall, cls, style }) {
  const [img, setImg] = useState(null);
  useEffect(() => {
    let live = true;
    if (src) bake(src, tall).then((u) => live && setImg(u || "raw"));
    return () => { live = false; };
  }, [src, tall]);
  if (!img) return null;
  return <div className={`land ${cls} ${img === "raw" ? "raw" : ""}`} style={{ ...style, backgroundImage: `url("${img === "raw" ? src : img}")` }} />;
}

const at = (p, z) => ({ left: p.x, top: p.y, zIndex: z });
const Node = memo(function Node({ m, e, n, ph, fresh, will, i, onPick }) {
  const from = e.org && e.state === "on";
  const cls = ["nd", e.size, n.two && "two", e.state, from && "from", e.moved && "moved", e.playingId && "play", will && "will",
    fresh.id === e.key && e.moved && "hit", (fresh.ch === n.no || fresh.add === e.key) && "fresh"].filter(Boolean).join(" ");
  return (
    <div className={cls} style={{ ...at(n, e.state === "on" ? 6 : e.state === "done" ? 5 : 4), "--d": `${fresh.add === e.key ? 120 : 500 + i * 170}ms` }}>
      <Card m={m} e={e} two={n.two} ph={ph} onClick={() => onPick(e.key)} />
    </div>
  );
});

/**
 * @param fresh { ch: 새로 열린 장, id: 방금 다녀온 장면, add: 방금 놓은 장면, n0: 길이 여기부터 자란다 }
 * @param will  지금 가리키는 것을 고르면 지나가게 되는 장면들
 */
export default function MapWorld({ v, m, L, fresh, will, gateState, onPick, onOrg, onAdd, onGate }) {
  const { ph } = L, { open, total } = v, live = open <= total;
  const way = useMemo(() => { const r = road(L, { open, total, end: !!v.end }); return { ...r, Z: bez(r.R) }; }, [L, open, total, v.end]);
  const { R, at: idx, head, Z } = way;

  const art = useMemo(() => {
    const defs = [], svg = [], n0 = Math.min(fresh.n0 ?? head, head);
    const lit = (z, cls) => z.length > 0 && svg.push(<path key={`h${cls}`} className={`th0 ${cls}`} pathLength="1" d={dOf(z)} />, <path key={`l${cls}${fresh.id || fresh.ch || ""}`} className={`th1 ${cls}`} pathLength="1" d={dOf(z)} />);
    // 앞길은 어두운 길바닥 위의 점선, 지나온 길은 빛나는 실
    const ahead = [];
    for (let k = head; k < Z.length; k += 1) {
      if (R[k].fork) { R[k].fork.forEach((e) => ahead.push(...bez([R[k], L.nodes[e.key], R[k + 2]]))); k += 1; } else ahead.push(Z[k]);
    }
    if (ahead.length) svg.push(<path key="bed" className="bed" d={dOf(ahead)} />, <path key="maybe" className="maybe" d={dOf(ahead)} />);
    lit(Z.slice(0, n0), "");
    lit(Z.slice(n0, head), "draw");
    L.chs.forEach((c) => c.slots.forEach((s, i) => s.forEach((e) => {
      const n = L.nodes[e.key], k = idx[e.key];
      if (e.size === "C" && !n.two) { // 가벼운 장면은 큰길에서 비켜난 쉼터: 짧은 샛길로 이어진다
        const q = onRoad(L, Z.slice(Math.max(0, k - 1), k + 1), c.way[i].m) || L.pt(c.way[i].m, c.base);
        svg.push(<path key={`s${e.key}`} className={{ done: "th1", on: "maybe", gone: "stem" }[e.state]} d={`M${q.x} ${q.y}L${n.x} ${n.y}`} />);
        if (e.state !== "gone") svg.push(<circle key={`c${e.key}`} className={`dot ${e.state}`} cx={q.x} cy={q.y} r="6" />);
      }
      if (e.size === "C" || e.state === "gone" || n.mid) return;
      const [g, far] = away(L, e);
      if (e.state === "on") { // 이야기가 갈릴 수 있는 곳은 금빛 갈래
        const big = e.size === "A", id = `nmg-${e.key}`, x = exitOf(L, way, e);
        defs.push(<linearGradient key={id} id={id} gradientUnits="userSpaceOnUse" x1={x.x} y1={x.y} x2={g.x} y2={g.y}><stop offset="0" stopColor="#e6c48d" stopOpacity={big ? 1 : 0.75} /><stop offset={big ? 0.7 : 0.35} stopColor="#e6c48d" stopOpacity={big ? 0.7 : 0.3} /><stop offset="1" stopColor="#e6c48d" stopOpacity="0" /></linearGradient>);
        const d = curve(big ? [n, g] : [n, { x: n.x + (g.x - n.x) * 0.8, y: n.y + (g.y - n.y) * 0.62 }]), ink = `url(#${id})`;
        svg.push(...(big ? [<path key={`b${e.key}`} className="gb" stroke={ink} d={d} />, <path key={`g${e.key}`} className="gl" stroke={ink} d={d} />] : [<path key={`t${e.key}`} className="tw" stroke={ink} d={d} />]));
      } else if (e.moved && !e.mine) svg.push(<path key={`o${e.key}`} className={`orig ${fresh.id === e.key ? "fresh" : ""}`} d={curve([n, g, far])} />); // 바꾼 뒤에는 원래 길이 잿빛으로 남는다
    })));
    // 바꾼 일의 빛이 길을 타고 다음 장의 달라진 장면으로 흘러간다
    const cur = live && open > 1 ? L.chs[open - 1] : null;
    const src = cur && L.chs[open - 2].slots.flat().filter((e) => e.moved).pop();
    if (src) {
      cur.slots.forEach((s) => s.forEach((e) => {
        if (!e.org || e.state !== "on") return;
        const a = idx[src.key], b = idx[e.key], z = s.length > 1 ? [...Z.slice(a, b - 1), bez([R[b - 1], L.nodes[e.key], R[b + 1]])[0]] : Z.slice(a, b);
        svg.push(<path key={`f${e.key}`} className="flow" d={dOf(z)} />);
      }));
    }
    return <svg className="lines" aria-hidden="true"><defs>{defs}</defs>{svg}</svg>;
  }, [L, R, Z, idx, head, way, fresh, live, open]);

  const last = L.chs[L.chs.length - 1];
  // 지금 내가 있는 자리
  const me = useMemo(() => {
    if (!live) return null;
    const e = last.slots.flat().filter((x) => x.state === "done").pop();
    if (!e) return R[head];
    return e.size !== "C" ? exitOf(L, way, e) : onRoad(L, Z.slice(Math.max(0, idx[e.key] - 1), idx[e.key] + 1), L.nodes[e.key].m) || R[head];
  }, [L, R, Z, idx, head, way, live, last]);

  const hs = headSlot(last.slots), rest = last.slots.filter((_, i) => i > hs), nf = fresh.ch === open ? "fresh" : "";
  const ready = !live || !rest.some((s) => s.some((e) => e.size !== "C"));
  const gate = live || v.end;
  return (
    <>
      {L.chs.map((c) => {
        const eps = c.slots.flat().filter((e) => !e.mine), big = eps.find((e) => e.size === "A") || eps[0], w = ph ? 840 : c.len + 640, h = ph ? 1240 : w / 1.5;
        return <Land key={c.no} src={placeSmall(m.placeOf(big.place), big.time)} tall={ph} cls={`${c.no < open ? "old" : ""} ${fresh.ch === c.no ? "fresh" : ""}`} style={{ left: c.mid.x - w / 2, top: c.mid.y - h / 2, width: w, height: h }} />;
      })}
      <div style={{ zIndex: 1 }}>{art}</div>
      {live && [["", 0, 0, ph ? 460 : 760], ["b", ph ? -60 : 60, ph ? 60 : -190, ph ? 380 : 560], ["", ph ? 70 : -30, ph ? 40 : 220, ph ? 340 : 520]].map(([b, dx, dy, w], i) => {
        const a = L.pt(last.m1 + (ph ? 70 : 190), last.base);
        return <div key={i} className={`mist ${b}`} style={{ left: a.x + dx - w / 2, top: a.y + dy - w / 2, width: w, height: w, zIndex: 2 }} />;
      })}
      {L.chs.map((c) => {
        const ch = m.ch(c.no), row = c.no % 5 === 1 && (ph ? L.pt(-200, c.base) : { x: -560, y: c.r * L.pitch });
        return (
          <section key={c.no} aria-label={`${c.no}장 ${ch.name}`} className="sec">
            {row && total > 5 && <div className="part" style={at(row, 1)} aria-hidden="true"><small>{c.r + 1}부</small>{!ph && v.parts[c.r]}</div>}
            <div className={`chn ${fresh.ch === c.no ? "fresh" : ""}`} style={at(c.head, 3)} aria-hidden="true"><div className="in"><small>{c.no}장</small><b>{ch.name}</b><span>{ch.date}</span></div></div>
            {c.slots.map((s, i) => {
              const plus = (k, prev) => { // 길 위의 + : 아직 지나지 않은 자리에만
                if (!live || c.no !== open || k <= hs) return null;
                const p = onRoad(L, Z.slice(head), c.gaps[k].m);
                return <div key={`+${k}`} className={`plus ${nf}`} style={at(p, 5)}><button type="button" aria-label={`${prev ? `‘${prev.title}’ 다음에` : "장의 첫머리에"} 장면 만들기`} onClick={() => onAdd(prev?.key || null)}><i><Icon k="plus" /></i></button></div>;
              };
              return (
                <div key={s.map((e) => e.key).join()} className="sec">
                  {i === 0 && plus(0, null)}
                  {s.map((e) => {
                    const n = L.nodes[e.key], big = e.size === "A" && e.state === "on" && !n.mid, ghost = e.moved && !e.mine && e.size !== "C" && !n.mid, g = (big || ghost) && away(L, e)[0];
                    return (
                      <div key={e.key} className="sec">
                        {big && <div className={`unborn ${nf}`} style={at(g, 3)}><i /></div>}
                        <Node m={m} e={e} n={n} ph={ph} i={i} fresh={fresh} will={will.includes(e.key)} onPick={onPick} />
                        {ghost && ( // 원래 이야기: 찢겨 떨어진 조각
                          <div className={`og ${fresh.id === e.key ? "fresh" : ""}`} style={at(g, 3)}><button type="button" aria-label={`${e.title}, 원래 이야기 보기`} onClick={() => onOrg(e.key)}><i className="gy" style={{ backgroundImage: `url("${placeSmall(m.placeOf(e.place), e.time)}")` }} /><Head cast={m.castOf(e.lead)} gone /></button></div>
                        )}
                      </div>
                    );
                  })}
                  {plus(i + 1, s.find((e) => e.state === "done") || s[0])}
                </div>
              );
            })}
          </section>
        );
      })}
      {R.map((p) => p.fork && <div key={`k${p.fork[0].key}`} className={`fork ${nf}`} style={at(p, 5)}><i /></div>)}
      {me && <div className="here" style={at(me, 7)}><i /></div>}
      {gate && (
        <div className={`gate ${ready ? "ready" : ""} ${nf} ${gateState}`} style={at(last.gate, 6)}>
          <button type="button" data-gate="1" aria-label={!live ? "결말 다시 읽기" : open === total ? "결말로" : `${open + 1}장으로`} onClick={onGate}>
            <span className="glow" /><span className="arch"><span className="view" style={live && v.nextPlace ? { backgroundImage: `url("${placeSmall(m.placeOf(v.nextPlace), "day")}")` } : undefined} /><span className="leaf l" /><span className="leaf r" /></span>
            <b>{open >= total ? "결말" : `${open + 1}장`}</b>
          </button>
        </div>
      )}
    </>
  );
}
