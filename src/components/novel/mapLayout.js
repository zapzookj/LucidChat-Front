/**
 * [이야기 · docs/76 13절] 타임라인 맵의 자리 계산. 화면을 모르는 순수 계산만 둔다.
 * 큰길 위에 장면을 같은 간격으로 놓고, 다섯 장(한 부)마다 줄을 바꾼다. PC는 옆으로, 휴대폰(ph)은 아래로 간다.
 * m = 길을 따라간 거리, c = 길에서 벗어난 거리.
 */

/** 장면 크기 [폭, 높이, 카드 위로 솟는 인물]. A 갈림길 · B 보통 · C 쉼터, T·TB는 같은 때에 겹친 A·B */
const SIZE = {
  pc: { A: [330, 206, 78], T: [330, 206, 78], B: [222, 142, 0], TB: [222, 142, 0], C: [98, 98, 0] },
  ph: { A: [268, 176, 60], T: [166, 206, 56], B: [196, 128, 0], TB: [166, 124, 0], C: [78, 78, 0] },
};
export const boxOf = (e, two, ph) => SIZE[ph ? "ph" : "pc"][!two ? e.size : { A: "T", B: "TB", C: "C" }[e.size]];

/** 같은 때의 장면끼리 묶는다. 묶음 하나가 길 위의 한 자리다. */
export function slotsOf(chapter) {
  const by = new Map();
  chapter.episodes.forEach((e) => by.set(e.pos, [...(by.get(e.pos) || []), e]));
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
const isDone = (e, skip) => e.state === "done" && e.key !== skip;
/** 이 장에서 마지막으로 다녀온 자리의 차례. skip은 아직 안 다녀온 셈 친다. */
export const headSlot = (slots, skip) => slots.reduce((a, s, i) => (s.some((e) => isDone(e, skip)) ? i : a), -1);

const GAP = { pc: { gap: 128, head: 0, pitch: 1200, off: 40, pair: 142, wave: 26, stem: 132, gate: 76 }, ph: { gap: 112, head: 178, pitch: 690, off: 34, pair: 92, wave: 0, stem: 94, gate: 100 } };

/** 겹친 장면이 길에서 벗어나는 자리 [c, m]. 폭이 좁은 휴대폰은 둘씩 줄을 나눈다. */
const spread = (n, P, ph) => Array.from({ length: n }, (_, j) => (ph && n > 2
  ? [n % 2 && j === n - 1 ? 0 : (j % 2 ? 1 : -1) * P.pair, Math.floor(j / 2) * 280]
  : [(j - (n - 1) / 2) * 2 * P.pair, 0]));

export function layout(chapters, ph) {
  const P = GAP[ph ? "ph" : "pc"], nodes = {}, chs = [], pt = (m, c) => (ph ? { x: c, y: m } : { x: m, y: c });
  // 카드의 앞뒤 길이. 어디서나 같은 규칙이어야 + 가 고르게 놓인다
  const half = (e, two) => {
    const [w, h, up] = boxOf(e, two, ph);
    if (!ph) return e.size === "C" ? [50, 50] : [w / 2, w / 2];
    return e.size === "A" ? [h / 2 + (two ? up : 52), h / 2] : e.size === "B" ? [h / 2 + 8, h / 2] : [46, 82];
  };
  let m = 0, alt = 0, row = 0;
  chapters.forEach((ch, ci) => {
    const no = ch.no, r = Math.floor(ci / 5), slots = slotsOf(ch);
    if (r !== row) { row = r; m = 0; }
    const base = r * P.pitch + Math.sin(ci * 1.7) * P.wave, m0 = m, way = [], gaps = [];
    m += P.head;
    let edge = m;
    m += P.gap;
    slots.forEach((s, i) => {
      const two = s.length > 1, hs = s.map((e) => half(e, two)), fork = two ? (ph ? 47 : 71) : 0;
      const hb = Math.max(...hs.map((x) => x[0])) + fork, ha = Math.max(...hs.map((x) => x[1])) + fork;
      gaps.push({ i, m: (edge + m) / 2 });
      m += hb;
      if (two) {
        const sp = spread(s.length, P, ph), long = Math.max(...sp.map((x) => x[1]));
        s.forEach((e, j) => { const c = base + sp[j][0], mm = m + sp[j][1]; nodes[e.key] = { ...pt(mm, c), no, i, two, m: mm, c, up: sp[j][0] < 0, mid: sp[j][0] === 0 }; });
        way.push({ m: m + long / 2, c: base, two, a: pt(m - hb, base), b: pt(m + long + ha, base) });
        m += long;
      } else {
        const e = s[0], w = e.size, sg = alt++ % 2 ? 1 : -1, c = w === "C" ? base + (ph ? sg : -1) * P.stem : base + sg * P.off;
        nodes[e.key] = { ...pt(m, c), no, i, m, c };
        // 지나친 장면은 길이 비켜 간다
        way.push({ m, c: base, w, p: pt(m, w === "C" ? base : c), skip: pt(m, w === "C" ? base : ph ? base - sg * (w === "A" ? 126 : 90) : c + (w === "A" ? 136 : 104)) });
      }
      m += ha;
      edge = m;
      m += P.gap;
    });
    gaps.push({ i: slots.length, m: (edge + m) / 2 });
    m += P.gate;
    const gate = pt(m, base), f = m0 + P.head + P.gap, mid = (f + edge) / 2;
    m += ph ? 70 : 20;
    const rise = (e) => nodes[e.key].y - { A: 181, B: 88, C: 134 }[e.size];
    chs.push({ no, r, base, m0, m1: m, mid: pt(mid, base), way, gaps, gate, slots, len: m - m0, head: ph ? pt(m0 + 74, base) : pt(mid, Math.min(...slots.flat().map(rise)) - 96) });
  });
  return { nodes, chs, pt, pitch: P.pitch, ph };
}

/** 갈라져 나가는 다른 길 [잔상이 놓이는 곳, 흐려지는 끝] */
export function away(L, e) {
  const n = L.nodes[e.key], c = L.chs[n.no - 1], h = boxOf(e, n.two, L.ph)[L.ph ? 1 : 0] / 2, sd = n.up ? -1 : 1;
  return L.ph ? [L.pt(n.m + h + 58, c.base + sd * 134), L.pt(n.m + h + 210, c.base + sd * 178)]
    : [L.pt(n.m + h + 98, n.c + sd * (n.up ? 196 : 222)), L.pt(n.m + h + 330, n.c + sd * (n.up ? 214 : 262))];
}
export const startOf = (L) => (L.ph ? { x: 0, y: -50 } : { x: 0, y: 0 });

/** 줄이 바뀌는 굽이 */
function turn(L, ca, cb) {
  if (ca.r === cb.r) return [];
  if (!L.ph) {
    const y = ca.base + 440, q = (cb.base - y) / 2;
    return [[70, 0], [226, 64], [290, 220], [226, 376], [70, 440], [-150, 440]].map(([x, v]) => ({ x: ca.m1 + x, y: ca.base + v }))
      .concat([[150, 0], [-90, 0], [-90 - q * 0.71, q * 0.29], [-90 - q, q], [-90 - q * 0.71, q * 1.71], [-90, q * 2]].map(([x, v]) => ({ x: cb.m0 + x, y: y + v })));
  }
  const mid = (ca.base + cb.base) / 2;
  return [[-345, 70], [-295, 190], [-172, 240], [-50, 190], [0, 70], [0, -150]].map(([x, y]) => ({ x: mid + x, y: ca.m1 + y }))
    .concat([[0, 130], [0, -90], [50, -210], [172, -260], [295, -210], [345, -90]].map(([x, y]) => ({ x: mid + x, y: cb.m0 + y })));
}

/**
 * 큰길이 지나는 점들. head = 지금 내가 있는 자리, at = 장면마다 지나는 점.
 * @param open 열린 장. total을 넘으면 다 읽은 이야기다
 * @param end  결말의 문까지 길을 잇는가
 */
export function road(L, { open, total, end, skip }) {
  const R = [startOf(L)], at = {};
  let head = 0;
  L.chs.forEach((c, k) => {
    if (k) { turn(L, L.chs[k - 1], c).forEach((p) => R.push(p)); R.push(L.pt(c.m0 - (L.ph ? 62 : 0), c.base)); head = R.length - 1; }
    const hs = headSlot(c.slots, skip), shut = c.no < open;
    c.slots.forEach((s, i) => {
      const w = c.way[i], e = s.find((x) => isDone(x, skip)), past = shut || i <= hs;
      if (w.two) {
        R.push({ ...w.a, fork: !e && !past ? s : null });
        R.push(e ? { x: L.nodes[e.key].x, y: L.nodes[e.key].y } : L.pt(w.m, w.c));
        R.push(w.b);
        if (e) head = R.length - 2;
        s.forEach((x) => { at[x.key] = R.length - 2; });
      } else {
        R.push(past && !e ? w.skip : w.p);
        at[s[0].key] = R.length - 1;
        if (e) head = R.length - 1;
      }
    });
    if (shut) head = R.length - 1;
  });
  if (open <= total) R.push(L.chs[open - 1].gate);
  else if (end) { R.push(L.chs[total - 1].gate); head = R.length - 1; }
  return { R, at, head };
}

/** 점들을 부드럽게 잇는 토막들 [시작, 조절, 조절, 끝]. 토막보다 긴 손잡이는 줄여서 튀지 않게 한다. */
export const bez = (ps) => ps.slice(1).map((c, i) => {
  const b = ps[i], a = ps[i - 1] || b, e = ps[i + 2] || c, n = Math.hypot(c.x - b.x, c.y - b.y) * 0.42;
  const hand = (x, y) => { const l = Math.hypot(x, y) * 0.2, q = 0.2 * (l > n ? n / l : 1); return [x * q, y * q]; };
  const p = hand(c.x - a.x, c.y - a.y), q = hand(e.x - b.x, e.y - b.y);
  return [b, { x: b.x + p[0], y: b.y + p[1] }, { x: c.x - q[0], y: c.y - q[1] }, c];
});
const f1 = (v) => Math.round(v * 10) / 10;
export const dOf = (z) => z.map(([a, b, c, d], i) => `${i && z[i - 1][3] === a ? "" : `M${f1(a.x)} ${f1(a.y)}`}C${f1(b.x)} ${f1(b.y)} ${f1(c.x)} ${f1(c.y)} ${f1(d.x)} ${f1(d.y)}`).join("");
export const curve = (ps) => dOf(bez(ps));

/** 길 위에서 진행 거리가 m인 점. 단추와 표식은 모두 이것으로 길 위에 올린다. */
export function onRoad(L, z, m) {
  let best = null, bd = Infinity;
  z.forEach(([a, b, c, d]) => {
    for (let i = 0; i <= 40; i += 1) {
      const t = i / 40, u = 1 - t, f = (q) => u * u * u * a[q] + 3 * u * u * t * b[q] + 3 * u * t * t * c[q] + t * t * t * d[q];
      const p = { x: f("x"), y: f("y") }, v = Math.abs((L.ph ? p.y : p.x) - m);
      if (v < bd) { bd = v; best = p; }
    }
  });
  return best;
}
/** 카드를 빠져나와 길이 다시 보이는 점 */
export function exitOf(L, road_, e) {
  const { Z, at } = road_, n = L.nodes[e.key], w = L.chs[n.no - 1].way[n.i], h = boxOf(e, n.two, L.ph)[L.ph ? 1 : 0] / 2;
  const z = n.two && e.state !== "done" ? bez([w.a, n, w.b]) : Z.slice(Math.max(0, at[e.key] - 1), at[e.key] + 2);
  return onRoad(L, z, n.m + h + (L.ph ? 4 : 8));
}
