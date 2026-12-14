import { useEffect, useRef, useState } from "react";
import { isImageReady, markImageReady } from "./image";

/**
 * [공용] 그림 한 장 — 다 받아 디코드가 끝난 뒤에만 부드럽게 나타난다.
 *
 * 받는 동안에는 그림을 감춰 둔다(투명). 그래서 PNG가 위에서부터 한 줄씩 그려지는 모습이 보이지 않는다.
 * 그 자리는 부모가 깐 바탕(캐릭터 색 그라데이션 등) 위로 빛이 한 번씩 지나가는 자리 표시가 채운다.
 * 한 번 받은 주소는 기억해 두어, 다시 보일 때는 기다림·페이드 없이 바로 나온다.
 *
 * 부모는 position:relative + overflow:hidden 이어야 한다(이 부품은 부모를 꽉 채운다).
 *
 *   src        최종 주소(imageSrc()로 고른 것). 비면 fallback만 그린다
 *   fit        "cover"(기본) | "contain"
 *   position   object-position
 *   priority   첫 화면에서 바로 보이는 그림 — 지연 로딩을 끄고 먼저 받는다
 *   sheen      받는 동안 지나가는 빛 (기본 켬). 작은 얼굴 그림처럼 필요 없으면 끈다
 *   fallback   주소가 없거나 받기에 실패했을 때 그릴 것
 *   onSettled  (ok:boolean) 다 받았거나 실패했을 때 한 번
 */
export default function LcImage({
  src, fit = "cover", position, priority = false, sheen = true, dim = 1,
  className = "", imgClassName = "", imgStyle, fallback = null, onSettled,
}) {
  // 받는 상태를 주소와 함께 들고 있는다 — 주소가 바뀌면 이펙트 없이 렌더 중에 "아직"으로 돌아간다
  const [state, setState] = useState(() => ({ src, phase: isImageReady(src) ? "instant" : "loading" }));
  const phase = state.src === src ? state.phase : (isImageReady(src) ? "instant" : "loading");
  const ref = useRef(null);
  const settledRef = useRef(null);
  const srcRef = useRef(src);
  useEffect(() => { srcRef.current = src; });
  const onSettledRef = useRef(onSettled);
  useEffect(() => { onSettledRef.current = onSettled; });

  const settle = (ok) => {
    if (settledRef.current === src) return;
    settledRef.current = src;
    onSettledRef.current?.(ok);
  };

  const reveal = (el) => {
    const show = () => {
      markImageReady(src);
      if (srcRef.current !== src) return; // 받는 사이 주소가 바뀌었다 — 옛 그림의 일로 상태를 건드리지 않는다
      setState((prev) => (prev.src === src && prev.phase !== "loading" ? prev : { src, phase: "shown" }));
      settle(true);
    };
    if (el && typeof el.decode === "function") el.decode().then(show, show);
    else show();
  };

  // 캐시에서 바로 온 그림은 load 이벤트가 리스너보다 먼저 끝나 있을 수 있다
  useEffect(() => {
    const el = ref.current;
    if (!el || !src) return;
    if (isImageReady(src)) { settle(true); return; }
    if (el.complete && el.naturalWidth > 0) reveal(el);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  if (!src || phase === "failed") {
    return fallback ? <span className={`absolute inset-0 ${className}`} aria-hidden="true">{fallback}</span> : null;
  }

  const visible = phase === "shown" || phase === "instant";
  return (
    <span className={`absolute inset-0 overflow-hidden ${className}`} style={dim < 1 ? { opacity: dim } : undefined} aria-hidden="true">
      {sheen && !visible && (
        <span className="absolute inset-0 overflow-hidden">
          <span className="absolute inset-y-0 -inset-x-1/2 bg-gradient-to-r from-transparent via-white/[0.07] to-transparent animate-lc-sheen motion-reduce:animate-none" />
        </span>
      )}
      <img
        ref={ref}
        src={src}
        alt=""
        draggable={false}
        decoding="async"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        onLoad={(e) => reveal(e.currentTarget)}
        onError={() => { setState({ src, phase: "failed" }); settle(false); }}
        style={{ objectPosition: position, ...imgStyle }}
        className={
          `absolute inset-0 h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"} ` +
          (phase === "instant" ? "" : "transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none ") +
          (visible ? "opacity-100 scale-100 " : "opacity-0 scale-[1.03] ") +
          imgClassName
        }
      />
    </span>
  );
}
