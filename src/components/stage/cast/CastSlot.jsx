import { useState } from "react";
import { motion } from "framer-motion";
import { DUR, LOOP, useStageMotion } from "../motion";
import PngSprite from "./PngSprite";
import AlphaVideoSprite, { alphaVideoBlocked } from "./AlphaVideoSprite";

/**
 * [채팅 무대 2단계] 캐릭터 슬롯 — 그림 스탠딩과 움직이는 일러를 같은 자리에 세운다.
 *
 * 무대는 자리(폭 전체 × className의 높이)만 정한다. 그 안에서 자산 비율의 상자가
 * "다 보이게 맞춰(contain)" 가운데 놓인다 — 좁은 화면에서도 폭을 넘지 않는다.
 * (그림 스탠딩은 1:1, 움직이는 일러는 720:964 — aichat docs/70 M-3)
 * 몸짓·기호는 이 안쪽 상자를 기준으로 하므로 그림 위의 자리가 화면 폭과 무관하게 같다.
 *
 * source
 *  - { kind: "png", url, fallbacks? }
 *  - { kind: "alphaVideo", url, poster }   실패하거나 모션 줄이기면 poster 그림으로 내려간다
 *
 * perf: useEmotionPerformance()가 돌려준 것. 몸짓은 motRef 상자에, 기호는 fxRef 상자에 붙는다.
 * 숨쉬기는 그림 스탠딩에만 건다 — 움직이는 일러는 영상이 이미 숨을 쉰다.
 *
 * footFade: 그림 아래쪽을 이 비율만큼 흐리게 지운다(0이면 안 지운다). 허벅지에서 끊긴 그림의 잘린 선을 감춘다.
 * 지우개는 그림만 감싼 가장 안쪽 상자에 건다 — 몸짓 · 숨쉬기와 한 덩어리로 움직여 매 프레임 다시 그리지 않는다.
 */
// 아래쪽 지우기 — 끝에서 footFade(0~1)만큼을 투명으로 흘려보낸다. 중간 멈춤점을 하나 둬서 띠가 지지 않게 한다.
const footMask = (f) => {
  const from = Math.round((1 - f) * 100);
  const mid = Math.round((1 - f * 0.45) * 100);
  return `linear-gradient(to bottom, #000 0, #000 ${from}%, rgba(0,0,0,0.5) ${mid}%, transparent 100%)`;
};

export default function CastSlot({ source, alt = "", perf, aspect: aspectHint, className = "", style, footFade = 0 }) {
  const { reduce } = useStageMotion();
  const [aspect, setAspect] = useState(aspectHint || 1);
  const [failed, setFailed] = useState(null); // { url, why }

  const wantsVideo = source?.kind === "alphaVideo";
  const video = wantsVideo && !reduce && !alphaVideoBlocked() && failed?.url !== source.url;
  const pngUrl = wantsVideo ? source.poster : source?.url;
  const breathe = !video && !reduce;

  return (
    <div className={`relative w-full min-w-0 ${className}`} style={{ containerType: "size", ...style }}>
    <div
      className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      style={{ aspectRatio: String(aspect), width: `min(100cqw, calc(100cqh * ${aspect}))` }}
      data-cast={video ? "video" : "png"}
      data-cast-fail={wantsVideo && failed?.url === source.url ? failed.why : undefined}
    >
      <div ref={perf?.motRef} className="absolute inset-0" style={{ transformOrigin: "50% 100%" }}>
        <motion.div
          className="absolute inset-0"
          style={{ transformOrigin: "50% 100%" }}
          animate={breathe ? { scale: [1, 1.008, 1], y: ["0%", "-0.25%", "0%"] } : { scale: 1, y: "0%" }}
          transition={breathe ? { duration: LOOP.breath, ease: "easeInOut", repeat: Infinity } : { duration: 0 }}
        >
          <div
            className="absolute inset-0"
            data-cast-foot={footFade > 0 ? "fade" : undefined}
            style={footFade > 0 ? { WebkitMaskImage: footMask(footFade), maskImage: footMask(footFade) } : undefined}
          >
          {video ? (
            <AlphaVideoSprite
              src={source.url}
              poster={source.poster}
              alt={alt}
              crossMs={DUR.cross * 1000}
              onAspect={setAspect}
              onFail={(why) => setFailed({ url: source.url, why })}
            />
          ) : pngUrl ? (
            <PngSprite
              src={pngUrl}
              fallbacks={wantsVideo ? [] : source?.fallbacks}
              alt={alt}
              crossMs={(perf ? DUR.emoCross : DUR.cross) * 1000}
              onAspect={setAspect}
              onSprite={perf?.reportSprite}
            />
          ) : null}
          </div>
        </motion.div>
      </div>
      <div ref={perf?.fxRef} className="absolute inset-0 pointer-events-none" aria-hidden="true" />
    </div>
    </div>
  );
}

/**
 * 무대 빛이 깔리는 자리 — 무대 전체를 덮는 곳에 한 번 둔다.
 * 배경 그림과 같은 쌓임 맥락에 있어야 screen 혼합이 먹는다. 지금 채팅 화면 연결(CharacterDisplay 안)은
 * 따로 격리된 층이라 보통 반투명으로 깔린다 — 무대 뿌리가 생기는 4단계에서 배경 바로 위로 옮긴다.
 */
export function StageTint({ perf, className = "" }) {
  return <div ref={perf?.tintRef} aria-hidden="true" className={`absolute inset-0 pointer-events-none opacity-0 mix-blend-screen ${className}`} />;
}
