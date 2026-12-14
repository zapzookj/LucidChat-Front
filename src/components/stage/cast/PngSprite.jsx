import { useEffect, useState } from "react";

/**
 * [채팅 무대 2단계] 그림 스탠딩 — 그림을 겹쳐 놓고 투명도만 교차한다.
 *
 * 새 그림은 다 받은 뒤에 올라온다(받는 동안은 앞 그림이 그대로 보인다).
 * 받지 못하면 fallbacks를 차례로 시도하고, 다 실패하면 앞 그림을 유지한다.
 * 상자 비율은 받은 그림의 비율을 따른다(onAspect로 알려 준다).
 *
 * 겹친 그림들은 "만든 순서"대로 DOM에 두고 역할(보임·내려감)은 투명도로만 바꾼다.
 * 역할에 따라 DOM 자리를 옮기면 브라우저가 전이를 건너뛰어 뚝 끊긴다(A→B→A 왕복).
 */
const KEEP = 3; // 보이는 것 · 내려가는 것 · 받는 중인 것

export default function PngSprite({ src, fallbacks = [], alt = "", crossMs = 170, onAspect, onSprite }) {
  const [st, setSt] = useState(() => ({ want: src, target: src, tryIdx: -1, shown: null, prev: null, layers: src ? [src] : [], ready: [] }));

  if (st.want !== src) {
    // 렌더 중 상태 맞추기(React 공식 패턴) — src가 바뀌면 새 그림을 목표로 삼는다.
    setSt(aim({ ...st, want: src, tryIdx: -1 }, src));
  }

  // 감정 연출이 그림과 함께 시작하도록 "목표 · 지금 보이는 그림"을 알린다(useEmotionPerformance.reportSprite).
  // 자식의 effect가 부모보다 먼저 돌므로, 감정이 바뀐 같은 커밋에서 연출 쪽이 새 목표를 보고 판단한다.
  useEffect(() => { onSprite?.(st.target, st.shown); }, [onSprite, st.target, st.shown]);
  useEffect(() => () => onSprite?.(null, null), [onSprite]);

  const onLoad = (layerSrc) => (e) => {
    const img = e.currentTarget;
    const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : null;
    setSt((s) => {
      if (!s.layers.includes(layerSrc)) return s;
      const ready = s.ready.includes(layerSrc) ? s.ready : [...s.ready, layerSrc];
      return aim({ ...s, ready }, s.target);
    });
    if (ratio && layerSrc === st.target) onAspect?.(ratio);
  };
  const onError = (layerSrc) => () => {
    setSt((s) => {
      if (!s.layers.includes(layerSrc)) return s;
      const layers = s.layers.filter((u) => u !== layerSrc);
      const ready = s.ready.filter((u) => u !== layerSrc);
      if (s.target !== layerSrc) return { ...s, layers, ready };
      // 목표 그림을 받지 못했다 → 다음 후보. 후보가 없으면 지금 보이는 그림을 유지한다.
      let next = s.tryIdx + 1;
      while (next < fallbacks.length && (!fallbacks[next] || fallbacks[next] === layerSrc)) next += 1;
      const candidate = fallbacks[next];
      const base = { ...s, layers, ready, tryIdx: next };
      return candidate ? aim(base, candidate) : { ...base, target: s.shown };
    });
  };

  const layer = "absolute inset-0 h-full w-full object-contain select-none pointer-events-none";
  return st.layers.map((u) => (
    <img
      key={u}
      src={u}
      alt={u === st.shown ? alt : ""}
      aria-hidden={u === st.shown ? undefined : "true"}
      draggable={false}
      className={layer}
      style={{ opacity: u === st.shown ? 1 : 0, transition: `opacity ${crossMs}ms cubic-bezier(.2,.7,.2,1)`, filter: "drop-shadow(0 18px 30px rgba(0,0,0,.45))" }}
      onLoad={onLoad(u)}
      onError={onError(u)}
    />
  ));
}

/** target을 목표로 삼는다: 이미 받은 그림이면 바로 보이고, 아니면 층을 하나 더한다. 쓰지 않는 층은 걷는다. */
function aim(s, target) {
  if (!target) return { ...s, target };
  let { layers, shown, prev } = s;
  if (!layers.includes(target)) layers = [...layers, target];
  if (s.ready.includes(target) && shown !== target) {
    prev = shown;
    shown = target;
  }
  if (layers.length > KEEP) {
    const keep = new Set([shown, prev, target]);
    layers = layers.filter((u) => keep.has(u));
  }
  return { ...s, target, layers, shown, prev, ready: s.ready.filter((u) => layers.includes(u)) };
}
