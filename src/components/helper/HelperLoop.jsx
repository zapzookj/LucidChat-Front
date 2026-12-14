import { useEffect, useRef, useState } from "react";
import { motion as Motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { DEFAULT_EMOTION, HELPER_ART, HELPER_CROSSFADE_MS } from "./helperConfig";

/**
 * 노아 캐릭터 비주얼 — 감정별 영상 루프 (aichat docs/69 §7-1·§7-2, 2026-12-11 개정).
 *
 * 영상 형식(제작 세션 전달): H.264 MP4 720×1928 — 위 절반(720×964) = 색(검정 위 미리 곱해진 값),
 * 아래 절반 = 알파(회색조). 일반 <video>로는 투명이 안 되므로 WebGL 캔버스에서 두 절반을 합성한다.
 * 배경은 굽지 않았다(투명) — 무대 그라데이션은 여기 CSS(STAGE_BG)가 그리고 캐릭터만 얹는다.
 *
 * variant별 배치(원본 720×964 기준):
 *   dock   — 64×64(모바일 56) 원, 얼굴만. 원본 폭의 ~234%·위로 22% 끌어올림. IDLE만.
 *   banner — 패널 상단 240px(모바일 200). 원본 **위 72%**가 보이게: 캔버스 높이 = 배너 ÷ 0.72,
 *            가로 가운데·위 정렬. 5종 크로스페이드 0.5초(종원 확인).
 *   gate   — 게스트 게이트 170px. banner와 같은 규칙.
 *
 * 대체 경로(포스터 PNG — 같은 720×964 투명): prefers-reduced-motion · WebGL 없음/셰이더 실패 ·
 * 영상 오류·재생 거절 · 교차 출처 영상의 CORS 헤더 누락(texImage2D SecurityError) · 컨텍스트 손실.
 * 아트 미설정(HELPER_ART 전부 null)이면 실루엣 자리표시자.
 *
 * ⚠ 미측정: 사파리·iOS·모바일 재생/성능, 실기기 배터리. CDN 서빙 시 CORS 헤더 필요.
 */

const ART_W = 720;
const ART_H = 964;

// 캔버스(또는 포스터 img) 박스 — 컨테이너 대비 %. 가로는 비율로 따라온다.
const PLACE = {
  dock: { height: "314%", top: "-22%" },
  banner: { height: `${(100 / 0.72).toFixed(2)}%`, top: 0 },
};
const placeStyle = (crop) => ({
  ...PLACE[crop],
  width: "auto",
  aspectRatio: `${ART_W} / ${ART_H}`,
  left: "50%",
  transform: "translateX(-50%)",
});
// 캔버스 해상도 — 표시 크기의 ~2배(레티나)
const CANVAS_PX = { dock: [300, 402], banner: [560, 750] };

// 로비 톤 — 크롭 바깥·로딩 중·자리표시자 공용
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

const VS = "attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";
// 위 절반 = 미리 곱해진 색, 아래 절반 = 알파. 두 루프(a→b)를 m으로 섞는다.
const FS = `precision mediump float; varying vec2 uv; uniform sampler2D a, b; uniform float m;
vec4 px(sampler2D t){ vec3 c = texture2D(t, vec2(uv.x, 0.5 - uv.y * 0.5)).rgb;
  float al = texture2D(t, vec2(uv.x, 1.0 - uv.y * 0.5)).r; return vec4(min(c, vec3(al)), al); }
void main(){ gl_FragColor = mix(px(a), px(b), m); }`;

/** WebGL 준비. 실패하면 null(호출부가 포스터로 내려간다). */
function setupGl(canvas) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const sh = (t, s) => {
    const o = gl.createShader(t);
    gl.shaderSource(o, s);
    gl.compileShader(o);
    return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null;
  };
  const vs = sh(gl.VERTEX_SHADER, VS);
  const fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return null;
  const pr = gl.createProgram();
  gl.attachShader(pr, vs);
  gl.attachShader(pr, fs);
  gl.bindAttribLocation(pr, 0, "p");
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  [0, 1].forEach((i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  });
  gl.uniform1i(gl.getUniformLocation(pr, "a"), 0);
  gl.uniform1i(gl.getUniformLocation(pr, "b"), 1);
  return { gl, uM: gl.getUniformLocation(pr, "m") };
}

function makeVideo(src) {
  const v = document.createElement("video");
  v.crossOrigin = "anonymous"; // CDN이면 CORS 헤더가 있어야 텍스처로 쓸 수 있다
  v.muted = true;
  v.defaultMuted = true;
  v.loop = true;
  v.playsInline = true;
  v.setAttribute("playsinline", "");
  v.setAttribute("muted", "");
  v.preload = "auto";
  v.src = src;
  return v;
}

const ready = (v) => v.readyState >= 2;

/**
 * 프레임을 그릴 수 있을 때까지(readyState ≥ 2) 기다린다. 탐색 뒤에는 loadeddata가 다시 오지 않으므로
 * seeked·canplay·playing도 함께 듣고, 그래도 안 오면 상한 시간 뒤 진행한다(그동안은 이전 프레임으로 섞인다).
 */
function waitReady(v, ms = 1200) {
  if (ready(v)) return Promise.resolve();
  return new Promise((resolve) => {
    const evs = ["loadeddata", "canplay", "seeked", "playing"];
    let timer = 0;
    const done = () => {
      clearTimeout(timer);
      evs.forEach((e) => v.removeEventListener(e, check));
      resolve();
    };
    const check = () => { if (ready(v)) done(); };
    evs.forEach((e) => v.addEventListener(e, check));
    timer = setTimeout(done, ms);
  });
}

/**
 * 알파 팩 루프 합성기. emotion이 바뀌면 새 루프를 처음부터 재생해 HELPER_CROSSFADE_MS 동안 섞는다.
 * 문제가 생기면 onFail() — 이후 포스터 경로.
 */
function AlphaLoop({ emotion, keys, crop, playing, onFail }) {
  const hostRef = useRef(null);
  const ctl = useRef(null); // { go(key) }
  const failRef = useRef(onFail);
  failRef.current = onFail;
  const playingRef = useRef(playing);
  playingRef.current = playing;

  // 마운트: GL·영상 준비, 렌더 루프. 캔버스는 **효과 안에서 새로 만든다** — 같은 캔버스를 쓰면 StrictMode
  // 이중 실행에서 첫 정리의 loseContext()가 남아 두 번째 getContext()가 죽은 컨텍스트를 돌려준다
  // (2026-12-11 브라우저 실측: 전부 포스터로 내려갔다).
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = CANVAS_PX[crop];
    canvas.className = "absolute max-w-none";
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, placeStyle(crop));
    host.appendChild(canvas);
    const g = setupGl(canvas);
    if (!g) { canvas.remove(); failRef.current?.("webgl"); return undefined; }
    const { gl, uM } = g;
    let dead = false;
    let raf = 0;
    const fail = (why) => { if (!dead) { dead = true; cancelAnimationFrame(raf); failRef.current?.(why); } };

    const videos = {};
    const vid = (k) => {
      if (!videos[k]) {
        const art = HELPER_ART[k];
        if (!art?.video) return null;
        const v = makeVideo(art.video);
        v.addEventListener("error", () => fail("video-error"));
        videos[k] = v;
      }
      return videos[k];
    };
    // 배너는 전환이 곧 오니 전부 미리 받는다(합 ~2.1MB). 도크는 IDLE 하나.
    keys.forEach(vid);

    const st = { A: vid(emotion), B: null, mix: 0, token: 0 };
    if (!st.A) { fail("no-video"); canvas.remove(); return undefined; }

    const play = (v) => {
      const p = v.play?.();
      if (p?.catch) p.catch((e) => { if (e?.name !== "AbortError") fail("play-rejected"); });
    };
    if (playingRef.current) play(st.A);

    const upload = (unit, v) => {
      if (!v || !ready(v)) return;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
    };
    const frame = () => {
      if (dead) return;
      try {
        upload(0, st.A);
        upload(1, st.B);
      } catch (e) {
        fail(e?.name === "SecurityError" ? "cors" : "upload"); // 교차 출처 영상에 CORS 헤더가 없으면 여기
        return;
      }
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(uM, st.B ? st.mix : 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (playingRef.current) raf = requestAnimationFrame(frame);
    };

    const go = async (to) => {
      const v = vid(to);
      if (!v || v === st.B) return;
      let fromK = 0; // 크로스페이드 진행도(0~1)의 시작점
      if (v === st.A) {
        if (!st.B) return;
        // 전환 도중 원래 감정으로 돌아옴(예: THINKING이 섞이는 중 IDLE) — 앞 코드는 여기서 그냥 return해
        // 진행 중이던 전환이 끝까지 가서 **엉뚱한 감정에 멈췄다.** 역할을 바꿔 지금 섞인 만큼에서 되돌린다.
        const token = ++st.token;
        st.A = st.B;
        st.B = v;
        fromK = 1 - st.mix;
        return fade(v, token, fromK);
      }
      const token = ++st.token;
      try { v.currentTime = 0; } catch { /* 메타데이터 전 — 처음부터 재생된다 */ }
      if (playingRef.current) play(v);
      // ⚠ 'loadeddata'만 기다리면 안 된다 — 이미 받아 둔 영상은 currentTime=0 탐색으로 readyState가 1로
      // 떨어지는데, loadeddata는 로드당 한 번뿐이라 다시 오지 않는다. 그러면 여기서 영원히 멈춰 감정이
      // IDLE에 고정됐다(2026-12-14 운영 신고 — 5종 미리받기가 끝난 뒤의 모든 전환). 여러 이벤트 + 상한.
      await waitReady(v);
      if (dead || token !== st.token) return;
      if (st.B && st.B !== v) { // 진행 중이던 전환을 덮어쓴다 — 섞이던 쪽은 끝까지 간 것으로
        if (st.mix >= 0.5) { const old = st.A; st.A = st.B; if (old !== st.A) old.pause(); } else st.B.pause();
      }
      st.B = v;
      st.mix = 0;
      return fade(v, token, fromK);
    };

    const fade = async (v, token, fromK) => {
      const t0 = performance.now() - fromK * HELPER_CROSSFADE_MS;
      for (;;) {
        const k = (performance.now() - t0) / HELPER_CROSSFADE_MS;
        if (k >= 1 || dead || token !== st.token) break;
        st.mix = k * k * (3 - 2 * k);
        await new Promise((r) => requestAnimationFrame(r));
      }
      if (dead || token !== st.token) return;
      const old = st.A;
      st.A = v;
      st.B = null;
      st.mix = 0;
      if (old && old !== v) old.pause();
      if (!playingRef.current) frame(); // 멈춰 있으면 마지막 상태를 한 번 그려 둔다
    };

    const setPlaying = (on) => {
      cancelAnimationFrame(raf);
      if (on) {
        play(st.A);
        if (st.B) play(st.B);
        raf = requestAnimationFrame(frame);
      } else {
        st.A?.pause();
        st.B?.pause();
      }
    };

    const onLost = (e) => { e.preventDefault(); fail("context-lost"); };
    canvas.addEventListener("webglcontextlost", onLost);
    ctl.current = { go, setPlaying };
    raf = requestAnimationFrame(frame);

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("webglcontextlost", onLost);
      ctl.current = null;
      Object.values(videos).forEach((v) => { v.pause(); v.removeAttribute("src"); v.load(); });
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
    // 감정·재생 변화는 아래 효과들이 ctl로 전달한다 — 여기서 재생성하지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { ctl.current?.go(emotion); }, [emotion]);
  useEffect(() => { ctl.current?.setPlaying(playing); }, [playing]);

  return <span ref={hostRef} className="absolute inset-0 block" aria-hidden="true" />;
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

const ALL_KEYS = Object.keys(HELPER_ART);

/**
 * @param {"IDLE"|"THINKING"|"JOY"|"TROUBLED"|"GUIDE"} emotion
 * @param {"dock"|"banner"|"gate"} variant
 */
export default function HelperLoop({ emotion = DEFAULT_EMOTION, variant = "banner", className = "" }) {
  const reduceMotion = useReducedMotion();
  const visible = usePageVisible();
  const [failed, setFailed] = useState(null);
  const want = variant === "dock" ? DEFAULT_EMOTION : emotion; // 도크는 IDLE만(§7-2)
  const key = HELPER_ART[want] ? want : DEFAULT_EMOTION;
  const art = HELPER_ART[key] || null;
  const crop = variant === "dock" ? "dock" : "banner";
  const fade = variant === "dock" ? null : "linear-gradient(0deg, #20263b, transparent)";
  const useVideo = Boolean(art?.video) && !reduceMotion && !failed;

  useEffect(() => {
    if (failed && import.meta.env.DEV) console.warn(`[HelperLoop] 영상 루프 대신 포스터로 대체: ${failed}`);
  }, [failed]);

  let layer = null;
  if (!art) {
    layer = (
      <Motion.span key={`ph-${key}`} className="absolute inset-0 block" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : HELPER_CROSSFADE_MS / 1000 }}>
        <Placeholder crop={variant} reduceMotion={reduceMotion} />
      </Motion.span>
    );
  } else if (!useVideo && art.poster) {
    layer = (
      <Motion.span key={`po-${key}`} className="absolute inset-0 block" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : HELPER_CROSSFADE_MS / 1000 }}>
        <img src={art.poster} alt="" className="absolute max-w-none" style={placeStyle(crop)} draggable={false} />
      </Motion.span>
    );
  }

  // 호출부가 absolute/fixed를 주면 relative를 붙이지 않는다 — 둘 다 있으면 Tailwind 순서상 relative가 이겨
  // inset-0이 무시되고 높이 0으로 접힌다(2026-12-10 브라우저 실측: 패널 배너가 안 보였다).
  const positioned = /(^|\s)(absolute|fixed)(\s|$)/.test(className);
  return (
    <span className={`${positioned ? "" : "relative "}block overflow-hidden ${className}`} style={{ background: STAGE_BG }} aria-hidden="true">
      {useVideo && (
        <AlphaLoop
          emotion={key}
          // 감정이 바뀌는 건 배너뿐 — 도크·게이트는 보이는 루프 하나만 받는다(게스트에게 2MB 미리받기 방지)
          keys={variant === "banner" ? ALL_KEYS.filter((k) => HELPER_ART[k]?.video) : [key]}
          crop={crop}
          playing={visible}
          onFail={setFailed}
        />
      )}
      <AnimatePresence initial={false}>{layer}</AnimatePresence>
      {fade && <span className="pointer-events-none absolute inset-x-0 bottom-0 block h-[28%]" style={{ background: fade }} />}
      {/* 개발 빌드 전용 — 감정 이벤트 전환을 눈으로 확인하는 라벨(운영 번들엔 없다) */}
      {import.meta.env.DEV && variant !== "dock" && (
        <span className="absolute left-2 top-2 rounded-md bg-[#9cced4]/90 px-1.5 py-0.5 text-[10.5px] font-bold text-[#0e1424]">{key}</span>
      )}
    </span>
  );
}
