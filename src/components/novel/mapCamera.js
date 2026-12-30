import { away, boxOf, headSlot, startOf } from "./mapLayout";

/**
 * [이야기 · docs/76 13절] 지도의 카메라 — 끌기·관성·휠·두 손가락·화살표 키, 그리고 어디로 날아갈지.
 * React 밖에서 world의 transform만 만진다(매 프레임 다시 그리지 않게).
 *
 * @param geo    () => { L, open, total, end }  지금의 지도
 * @param onWide 다 보고 있는가가 바뀔 때
 */
const calm = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;

export function createCamera({ map, world, geo, onWide }) {
  const cam = { x: 0, y: 0, s: 1 };
  let anim = 0, pending = null, wide = null, label = 0, all = null, allOf = null;
  const size = () => ({ w: map.clientWidth, h: map.clientHeight });
  const phoneScale = () => { const { w } = size(); return Math.min(w > 600 ? 1.4 : 1, w / 390); };

  /* ── 얼마나 보이나 ── */
  function bounds(a, b, names) {
    const { L, open, end } = geo(), { ph } = L;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const add = (x, y, mx, my) => { x0 = Math.min(x0, x - mx); x1 = Math.max(x1, x + mx); y0 = Math.min(y0, y - my); y1 = Math.max(y1, y + my); };
    for (let n = a; n <= b; n += 1) {
      const c = L.chs[n - 1], eps = c.slots.flat();
      eps.forEach((e) => {
        add(L.nodes[e.key].x, L.nodes[e.key].y, ph ? 140 : 190, ph ? 100 : 140);
        if (!ph && ((e.moved && !e.mine) || (n === open && e.size === "A" && e.state === "on"))) { const g = away(L, e)[0]; add(g.x, g.y, 76, 52); }
      });
      add(c.head.x, c.head.y, 120, ph ? 60 : 78);
      if (n === 1) add(startOf(L).x, startOf(L).y, 60, 40);
      if (n === open || (end && n === L.chs.length)) add(c.gate.x, c.gate.y, ph ? 80 : 100, ph ? 110 : 130);
      if (names) { if (!ph) add(-900, c.r * L.pitch, 420, 150); else { add(c.base, -300, 40, 60); if (n % 5 === 0 && n < b) add(c.base, c.m1 + 230, 40, 40); } }
    }
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }
  const fit = (b) => { const { ph } = geo().L, { w, h } = size(); return Math.min(ph ? 0.62 : 0.7, (w - (ph ? 30 : 80)) / (b.w + (ph ? 60 : 120)), (h - (ph ? 150 : 130)) / (b.h + (ph ? 120 : 240))); };
  /** 부 이름은 멀리서만 보이니 그때만 자리를 둔다. 끌 때마다 묻는 값이라 지도가 바뀔 때만 다시 센다. */
  function allBox() {
    const { L } = geo(), k = `${map.clientWidth}x${map.clientHeight}`;
    if (!all || allOf !== L || all.k !== k) {
      const n = L.chs.length, a = bounds(1, n), box = L.ph || fit(a) < 0.4 ? bounds(1, n, true) : a;
      allOf = L;
      all = { k, box, s: fit(box) };
    }
    return all;
  }

  function paint() {
    const { L } = geo(), { ph } = L, { w, h } = size(), far = cam.s < (ph ? 0.42 : 0.4);
    world.style.transform = `translate(${w / 2 - cam.x * cam.s}px,${h / 2 - cam.y * cam.s}px) scale(${cam.s})`;
    map.classList.toggle("far", far);
    map.classList.toggle("mid", cam.s < 0.62);
    // 멀어질수록 장 이름을 키운다. 잘게 바꾸면 매 프레임 다시 그리므로 단을 둔다
    const k = far ? Math.max(1, Math.min(ph ? 2.6 : 3, Math.round(((ph ? 12.5 / 38 : 15 / 26) / cam.s) * 12) / 12)) : 1;
    if (label !== k) { label = k; world.style.setProperty("--k", k); }
    const now = cam.s < allBox().s + 0.02;
    if (now !== wide) { wide = now; onWide(now); }
  }
  const set = (to) => { Object.assign(cam, to); paint(); };
  const stop = () => { cancelAnimationFrame(anim); const done = pending; pending = null; done?.(); }; // 날아가다 손에 잡혀도 기다리던 쪽은 끝난 줄 안다

  function fly(to, ms) {
    stop();
    if (!ms || calm() || document.hidden) { set(to); return Promise.resolve(); }
    const a = { ...cam }, t0 = performance.now(), dip = Math.min(0.3, (Math.hypot(to.x - a.x, to.y - a.y) * Math.min(a.s, to.s)) / 9000);
    return new Promise((done) => {
      pending = done;
      const f = (t) => {
        const k = Math.min(1, Math.max(0, (t - t0) / ms)), e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
        set({ x: a.x + (to.x - a.x) * e, y: a.y + (to.y - a.y) * e, s: Math.exp(Math.log(a.s) + (Math.log(to.s) - Math.log(a.s)) * e) * (1 - dip * Math.sin(Math.PI * e)) });
        if (k < 1) anim = requestAnimationFrame(f); else { pending = null; done(); }
      };
      anim = requestAnimationFrame(f);
    });
  }
  const seeAll = (ms = 900) => { const { box, s } = allBox(); return fly({ x: box.x, y: box.y - (geo().L.ph ? 0 : 30), s }, ms); };

  /** 지금 고를 수 있는 곳으로. key를 주면 그 장면이 있는 곳으로. */
  function home(ms = 900, key) {
    const { L, open, end } = geo(), { w, h } = size(), no = key ? L.nodes[key].no : Math.min(open, L.chs.length), c = L.chs[no - 1];
    const live = no === open, hs = headSlot(c.slots), rest = live ? c.slots.filter((_, i) => i > hs).flat() : [];
    if (L.ph) {
      const f = key ? L.nodes[key] : live && hs < 0 ? c.head : rest.length ? L.nodes[rest[0].key] : live || end ? c.gate : L.nodes[c.slots[0][0].key];
      return fly({ x: c.base, y: f.y + (key ? 40 : live && hs < 0 ? 150 : 50), s: phoneScale() }, ms);
    }
    // 글자가 작아지지 않게 배율의 바닥을 두고, 장이 넘치면 지금 볼 곳 쪽으로 붙인다
    const b = bounds(no, no), s = Math.max(0.84, Math.min(1, (w - 70) / b.w, (h - 170) / b.h)), W = (w - 60) / s, H = (h - 165) / s;
    const e = key && c.slots.flat().find((x) => x.key === key), ps = (key ? [e] : rest).map((x) => L.nodes[x.key]);
    if (e?.moved && !e.mine) ps.push(away(L, e)[0]);
    if (!ps.length) ps.push(live || end ? c.gate : L.nodes[c.slots[0][0].key]);
    const mid = (a) => (Math.min(...ps.map((p) => p[a])) + Math.max(...ps.map((p) => p[a]))) / 2;
    const near = (v, m, z, Z) => (z <= Z ? m : Math.max(m - (z - Z) / 2, Math.min(m + (z - Z) / 2, v)));
    return fly({ x: near(mid("x"), b.x, b.w, W) - (no > 1 && b.w * 1.1 < W ? 90 : 0), y: near(mid("y"), b.y, b.h, H), s }, ms);
  }
  function clamp() {
    const { box: b } = allBox(), m = 320;
    cam.x = Math.max(b.x - b.w / 2 - m, Math.min(b.x + b.w / 2 + m, cam.x));
    cam.y = Math.max(b.y - b.h / 2 - m, Math.min(b.y + b.h / 2 + m, cam.y));
  }
  function zoomAt(k, px = map.clientWidth / 2, py = map.clientHeight / 2) {
    stop();
    const { w, h } = size(), s = Math.max(allBox().s, Math.min(1.5, cam.s * k)), dx = px - w / 2, dy = py - h / 2;
    cam.x += dx / cam.s - dx / s;
    cam.y += dy / cam.s - dy / s;
    cam.s = s;
    clamp();
    paint();
  }
  const pan = (dx, dy) => { cam.x += dx / cam.s; cam.y += dy / cam.s; clamp(); paint(); };

  /** 이 장면 카드가 화면에서 차지하는 자리 [위, 오른쪽, 아래, 왼쪽]의 여백 */
  function rectOf(e) {
    const { L } = geo(), n = L.nodes[e.key];
    if (!n) return null;
    const z = boxOf(e, n.two, L.ph), { w, h } = size(), x = (n.x - cam.x) * cam.s + w / 2, y = (n.y - cam.y) * cam.s + h / 2;
    return [y - (z[1] / 2) * cam.s, w - x - (z[0] / 2) * cam.s, h - y - (z[1] / 2) * cam.s, x - (z[0] / 2) * cam.s];
  }

  /* ── 손 ── */
  const pts = new Map();
  let moved = false, vel = [0, 0], last = 0, from = null, byKey = false;
  const at = (e) => { const r = map.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e) => { if (e.button) return; stop(); if (!pts.size) moved = false; pts.set(e.pointerId, at(e)); from = at(e); vel = [0, 0]; };
  const move = (e) => {
    const o = pts.get(e.pointerId);
    if (!o) return;
    const p = at(e);
    if (pts.size === 1) {
      if (!moved && Math.hypot(p[0] - from[0], p[1] - from[1]) < 6) return;
      if (!moved) { moved = true; map.classList.add("drag"); }
      const dx = p[0] - o[0], dy = p[1] - o[1], t = performance.now(), dt = Math.max(8, t - last);
      last = t;
      vel = [vel[0] * 0.6 + (dx / dt) * 0.4, vel[1] * 0.6 + (dy / dt) * 0.4];
      pan(-dx, -dy);
    } else {
      moved = true;
      const q = [...pts.entries()].find(([k]) => k !== e.pointerId)[1];
      zoomAt(Math.hypot(p[0] - q[0], p[1] - q[1]) / Math.max(1, Math.hypot(o[0] - q[0], o[1] - q[1])), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      pan(-(p[0] - o[0]) / 2, -(p[1] - o[1]) / 2);
    }
    pts.set(e.pointerId, p);
  };
  const up = (e) => {
    if (!pts.delete(e.pointerId) || pts.size) return;
    setTimeout(() => { moved = false; }, 0);
    map.classList.remove("drag");
    if (!moved || calm() || performance.now() - last > 60) return;
    let t = performance.now();
    const g = (n) => {
      const dt = Math.min(32, n - t), f = 0.994 ** dt;
      t = n;
      pan(-vel[0] * dt, -vel[1] * dt);
      vel = [vel[0] * f, vel[1] * f];
      if (Math.hypot(...vel) > 0.02) anim = requestAnimationFrame(g);
    };
    anim = requestAnimationFrame(g);
  };
  const click = (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }; // 끌다가 놓은 것은 누른 것이 아니다
  const wheel = (e) => {
    e.preventDefault();
    stop();
    if (!e.ctrlKey && !e.deltaMode && (e.deltaX || Math.abs(e.deltaY) < 50)) { pan(e.deltaX, e.deltaY); return; } // 트랙패드 두 손가락은 이동
    zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.01 : 0.0014)), ...at(e));
  };
  const key = (e) => {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (k) { e.preventDefault(); stop(); pan(k[0] * 110, k[1] * 110); } else if (e.key === "+" || e.key === "=") zoomAt(1.2); else if (e.key === "-") zoomAt(1 / 1.2);
  };
  const scroll = () => { map.scrollLeft = 0; map.scrollTop = 0; };
  const tab = (e) => { byKey = e.key === "Tab"; };
  const hand = () => { byKey = false; };
  const focus = (e) => { // 키보드로 옮겨 가면 지도가 따라간다
    if (!byKey) return;
    const n = e.target.parentElement, { w, h } = size(), { L } = geo();
    const x = L.ph ? Math.round(parseFloat(n.style.left) / L.pitch) * L.pitch : parseFloat(n.style.left), y = parseFloat(n.style.top);
    if (Math.abs(x - cam.x) * cam.s > w * 0.34 || Math.abs(y - cam.y) * cam.s > h * 0.3) fly({ x, y, s: Math.max(cam.s, 0.64) }, 420);
  };
  const on = [[map, "pointerdown", down], [window, "pointermove", move], [window, "pointerup", up], [window, "pointercancel", up], [map, "click", click, true],
    [map, "wheel", wheel, { passive: false }], [map, "keydown", key], [map, "scroll", scroll], [window, "keydown", tab, true], [window, "pointerdown", hand, true], [world, "focusin", focus]];
  on.forEach(([t, n, f, o]) => t.addEventListener(n, f, o));
  return {
    cam, paint, fly, home, seeAll, zoomAt, rectOf, stop, phoneScale,
    destroy: () => { stop(); on.forEach(([t, n, f, o]) => t.removeEventListener(n, f, o)); },
  };
}
