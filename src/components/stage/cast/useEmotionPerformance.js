import { useEffect, useRef, useState } from "react";
import { useStageMotion } from "../motion";
import { specOf, HEAD_DEFAULT, EMOTION_MARKS, markSvg, tintBackground, TINT_FRAMES, TINT_MS, SAME_FAMILY_AMP, MARK_START } from "./emotionSpec";

/**
 * [채팅 무대 2단계] 감정 연출 실행기.
 *
 * mode
 *  - "full"  : 몸짓 + 기호 + 무대 빛 (그림 스탠딩)
 *  - "light" : 무대 빛만 (움직이는 일러 — 영상이 이미 몸을 움직인다)
 *  - "off"   : 아무것도 하지 않는다
 *
 * 감정이 "바뀔 때" 한 번만 돈다(처음 그려질 때는 돌지 않는다). 도는 중에 감정이 또 바뀌면
 * 앞의 것을 걷고 새로 시작한다. 모션 줄이기에서는 돌지 않는다.
 *
 * 돌려주는 ref를 붙일 자리:
 *  - motRef  : 스프라이트를 감싼 상자(발끝 기준으로 움직인다)
 *  - fxRef   : 스프라이트와 같은 크기의 빈 상자(기호가 여기 생긴다)
 *  - tintRef : 무대 전체를 덮는 빈 상자
 * color·beat는 이름표가 감정색으로 한 번 반짝일 때 쓴다(beat가 바뀔 때마다 한 번).
 */
export default function useEmotionPerformance({ emotion, mode = "full", head = HEAD_DEFAULT } = {}) {
  const { reduce } = useStageMotion();
  const motRef = useRef(null);
  const fxRef = useRef(null);
  const tintRef = useRef(null);
  const prevRef = useRef(emotion);
  const headRef = useRef(head);
  const [pulse, setPulse] = useState({ color: specOf(emotion).color, beat: 0 });

  useEffect(() => { headRef.current = head; }, [head]);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = emotion;
    if (prev === emotion || mode === "off" || reduce) return undefined;
    const spec = specOf(emotion);
    if (!spec.keys) return undefined; // 평온은 연출이 없다

    const anims = [];
    const timers = [];
    const nodes = [];
    const amp = specOf(prev).family === spec.family ? SAME_FAMILY_AMP : 1;

    const light = () => {
      const t = tintRef.current;
      if (t?.animate) {
        t.style.background = tintBackground(spec.color, spec.tint);
        anims.push(t.animate(TINT_FRAMES(amp), { duration: TINT_MS, easing: "ease-out" }));
      }
      setPulse((p) => ({ color: spec.color, beat: p.beat + 1 }));
    };

    if (mode === "light") {
      light();
    } else {
      const mot = motRef.current;
      if (mot?.animate) {
        const frames = spec.keys.map(([offset, x, y, r, sx, sy]) => ({
          offset,
          easing: "cubic-bezier(.3,.1,.3,1)",
          transform: `translate(${x * amp}%,${y * amp}%) rotate(${r * amp}deg) scale(${1 + (sx - 1) * amp},${1 + (sy - 1) * amp})`,
        }));
        anims.push(mot.animate(frames, { duration: spec.duration }));
      }
      timers.push(window.setTimeout(() => {
        const layer = fxRef.current;
        const list = EMOTION_MARKS[spec.fx]?.() || [];
        const scale = amp < 1 ? 0.8 : 1;
        if (layer) {
          for (const mk of list) {
            const el = document.createElement("div");
            const c = mk.color || spec.color;
            el.innerHTML = markSvg(mk.kind, c);
            el.style.cssText =
              `position:absolute;aspect-ratio:1;opacity:0;left:${headRef.current.x + mk.dx}%;top:${headRef.current.y + mk.dy}%;` +
              `width:${mk.size * scale}%;filter:drop-shadow(0 0 6px ${c}) drop-shadow(0 2px 3px rgba(0,0,0,.35))`;
            const svg = el.firstElementChild;
            if (svg) svg.style.cssText = "width:100%;height:100%;display:block;overflow:visible";
            layer.appendChild(el);
            nodes.push(el);
            // 전체 이징은 linear로 둔다 — 이징을 걸면 키프레임의 머무는 구간이 짧아진다.
            if (!el.animate) continue;
            const a = el.animate(mk.frames, { duration: mk.duration, delay: mk.delay, fill: "both", easing: "linear" });
            a.onfinish = () => el.remove();
            anims.push(a);
          }
        }
        light();
      }, spec.duration * MARK_START));
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      anims.forEach((a) => { try { a.cancel(); } catch { /* 이미 끝난 것 */ } });
      nodes.forEach((n) => n.remove());
    };
  }, [emotion, mode, reduce]);

  return { motRef, fxRef, tintRef, color: pulse.color, beat: pulse.beat };
}
