import { useEffect, useRef, useState } from "react";
import { motion as Motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { assetUrl } from "../../utils/assetUrl";
import { DEFAULT_EMOTION, HELPER_ART } from "./helperConfig";

/**
 * 노아 캐릭터 비주얼 — 감정별 4초 영상 루프 (aichat docs/69 §7-1·§7-2).
 *
 * variant별 크롭(원본 3:4 상반신 기준):
 *   dock   — 64×64(모바일 56) 원. 원본 **위 45%의 가운데 정사각**(얼굴). IDLE만 재생.
 *   banner — 패널 상단 400×176(모바일 375×140). 원본 **위 60%**를 높이에 맞추고 가로는 가운데,
 *            좌우는 구운 배경색과 같은 그라데이션이 메운다. 5종 교체(크로스페이드 200ms).
 *   gate   — 게스트 게이트 420×170. banner와 같은 크롭.
 *
 * 아트가 없으면(HELPER_ART 전부 null — 2026-12-10 현재) 플레이스홀더 실루엣을 그린다.
 * prefers-reduced-motion이면 포스터만(영상·호흡 모션 없음). 탭이 숨겨지면 영상을 멈춘다.
 *
 * ⚠ 실제 아트로 크롭이 맞는지·용량(≤600KB)·iOS 자동재생은 **미측정** — 아트 도착 후 실기기 확인.
 */

// 크롭 = 영상 요소를 컨테이너보다 크게 키우고 위쪽에 맞춘다(object-fit 대신 박스 크기로 제어).
//   dock:   보이는 높이 = 원본의 45% → 요소 높이 = 컨테이너/0.45(222.2%), 폭 = 높이×3/4(166.7%), 가운데
//   banner: 보이는 높이 = 원본의 60% → 요소 높이 = 컨테이너/0.6(166.7%), 폭은 비율대로, 가운데
const CROP_STYLE = {
  dock: { height: "222.2%", width: "auto", aspectRatio: "3 / 4", left: "50%", top: 0, transform: "translateX(-50%)" },
  banner: { height: "166.7%", width: "auto", aspectRatio: "3 / 4", left: "50%", top: 0, transform: "translateX(-50%)" },
};

// 구운 배경과 같은 계열(#141827 ~ #2f4f6a) — 크롭 바깥·로딩 중·플레이스홀더 공용
const STAGE_BG = "radial-gradient(120% 90% at 50% 30%, #2f4f6a 0%, #22304d 45%, #141827 100%)";

function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === "undefined" || !document.hidden);
  useEffect(() => {
    const on = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return visible;
}

function LoopVideo({ art, crop, playing }) {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (playing) v.play?.().catch(() => { /* 자동재생 거절 — 포스터가 남는다 */ });
    else v.pause?.();
  }, [playing]);
  return (
    <video
      ref={ref}
      className="absolute max-w-none"
      style={CROP_STYLE[crop]}
      poster={art.poster ? assetUrl(art.poster) : undefined}
      autoPlay={playing}
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden="true"
      disablePictureInPicture
    >
      {art.webm && <source src={assetUrl(art.webm)} type="video/webm" />}
      {art.mp4 && <source src={assetUrl(art.mp4)} type="video/mp4" />}
    </video>
  );
}

/** 아트 도착 전 자리 — 머리·어깨 실루엣 + 별 핀(노아 외형 단서). 장식이므로 aria-hidden. */
function Placeholder({ crop, reduceMotion }) {
  const fig = crop === "dock"
    ? { width: "150%", bottom: "-38%" }
    : { width: crop === "gate" ? "40%" : "46%", bottom: "-4%" };
  return (
    <Motion.span
      className="absolute left-1/2 block aspect-[3/4]"
      style={{ ...fig, x: "-50%" }}
      animate={reduceMotion ? undefined : { y: ["0%", "-1.5%", "0%"], scale: [1, 1.008, 1] }}
      transition={reduceMotion ? undefined : { duration: 4, ease: "easeInOut", repeat: Infinity }}
      aria-hidden="true"
    >
      <span
        className="absolute inset-0 block opacity-60"
        style={{
          background:
            "radial-gradient(circle at 50% 30%, #9cced4 0 17%, transparent 17.5%), radial-gradient(ellipse 48% 42% at 50% 92%, #5d7fa0 0 99%, transparent 100%)",
        }}
      />
      <span className="absolute left-[40%] top-[17%] block h-[4%] w-[4%] rotate-45 rounded-[1px] bg-[#e6ecf5] opacity-80" />
    </Motion.span>
  );
}

/**
 * @param {"IDLE"|"THINKING"|"JOY"|"TROUBLED"|"GUIDE"} emotion
 * @param {"dock"|"banner"|"gate"} variant
 */
export default function HelperLoop({ emotion = DEFAULT_EMOTION, variant = "banner", className = "" }) {
  const reduceMotion = useReducedMotion();
  const visible = usePageVisible();
  const key = variant === "dock" ? DEFAULT_EMOTION : emotion; // 도크는 IDLE만(§7-2)
  const art = HELPER_ART[key] || HELPER_ART[DEFAULT_EMOTION] || null;
  const crop = variant === "dock" ? "dock" : "banner";
  const fade = variant === "dock" ? null : "linear-gradient(0deg, #20263b, transparent)";

  let layer;
  if (!art) {
    layer = <Placeholder crop={variant} reduceMotion={reduceMotion} />;
  } else if (reduceMotion || (!art.mp4 && !art.webm)) {
    layer = art.poster
      ? <img src={assetUrl(art.poster)} alt="" className="absolute max-w-none" style={CROP_STYLE[crop]} draggable={false} />
      : <Placeholder crop={variant} reduceMotion />;
  } else {
    layer = <LoopVideo art={art} crop={crop} playing={visible} />;
  }

  // 호출부가 absolute/fixed를 주면 relative를 붙이지 않는다 — 둘 다 있으면 Tailwind 순서상 relative가 이겨
  // inset-0이 무시되고 높이 0으로 접힌다(2026-12-10 브라우저 실측: 패널 배너가 안 보였다).
  const positioned = /(^|\s)(absolute|fixed)(\s|$)/.test(className);
  return (
    <span className={`${positioned ? "" : "relative "}block overflow-hidden ${className}`} style={{ background: STAGE_BG }} aria-hidden="true">
      <AnimatePresence initial={false}>
        <Motion.span
          key={key}
          className="absolute inset-0 block"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.2 }}
        >
          {layer}
        </Motion.span>
      </AnimatePresence>
      {fade && <span className="pointer-events-none absolute inset-x-0 bottom-0 block h-[40%]" style={{ background: fade }} />}
      {/* 개발 빌드 전용 — 아트 없이도 감정 이벤트 전환을 눈으로 확인하는 라벨(운영 번들엔 없다) */}
      {import.meta.env.DEV && !art && variant !== "dock" && (
        <span className="absolute left-2 top-2 rounded-md bg-[#9cced4]/90 px-1.5 py-0.5 text-[10.5px] font-bold text-[#0e1424]">{key}</span>
      )}
    </span>
  );
}
