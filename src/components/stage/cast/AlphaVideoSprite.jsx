import { useEffect, useRef, useState } from "react";

/**
 * [채팅 무대 2단계] 움직이는 일러 — 상하 분할 영상(위 절반 = 색, 아래 절반 = 투명도)을
 * WebGL로 합성하고, 감정이 바뀌면 두 영상을 섞어 넘긴다.
 *
 * 규격 실측: aichat poc/standing/noa.html (감정별 {감정}_st.mp4, 720×964).
 * 영상이 준비되기 전에는 poster를 보여 주고, WebGL·재생·보안 제한으로 실패하면
 * onFail을 불러 부모가 포스터 그림으로 내려가게 한다.
 *
 * [확인필요] iOS 사파리 재생은 확인하지 못했다. 다른 출처의 영상은 서버가 CORS 헤더를
 * 줘야 텍스처로 올릴 수 있다 — 운영 CDN(assets.lucid-chat.com)은 지금 헤더가 없다.
 */
const VERT = "attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";
const FRAG = `precision mediump float; varying vec2 uv; uniform sampler2D a, b; uniform float m;
vec4 px(sampler2D t){ vec3 c = texture2D(t, vec2(uv.x, 0.5 - uv.y * 0.5)).rgb; float al = texture2D(t, vec2(uv.x, 1.0 - uv.y * 0.5)).r; return vec4(min(c, vec3(al)), al); }
void main(){ gl_FragColor = mix(px(a), px(b), m); }`;

function setup(canvas) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true });
  if (!gl) return null;
  const sh = (type, source) => { const o = gl.createShader(type); gl.shaderSource(o, source); gl.compileShader(o); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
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
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  });
  gl.uniform1i(gl.getUniformLocation(pr, "a"), 0);
  gl.uniform1i(gl.getUniformLocation(pr, "b"), 1);
  return { gl, uMix: gl.getUniformLocation(pr, "m") };
}

/**
 * 이 브라우저·출처에서는 합성이 안 된다고 확인되면 세션 동안 다시 시도하지 않는다
 * (감정이 바뀔 때마다 포스터→캔버스→포스터로 깜빡이는 것을 막는다).
 */
let blocked = false;
export const alphaVideoBlocked = () => blocked;
const HARD = new Set(["webgl", "texture", "context"]);

export default function AlphaVideoSprite({ src, poster, alt = "", crossMs = 500, onAspect, onFail }) {
  const canvasRef = useRef(null);
  const rig = useRef({ A: null, B: null, mix: 0, token: 0, want: null, videos: new Map(), glx: null, raf: 0, dead: false });
  const cb = useRef({ onAspect, onFail });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    cb.current = { onAspect, onFail: (why) => { if (HARD.has(why)) blocked = true; onFail?.(why); } };
  });

  // 합성기 — 한 번 만들고, 떠날 때 정리한다.
  useEffect(() => {
    const r = rig.current;
    r.dead = false;
    const canvas = canvasRef.current;
    r.glx = setup(canvas);
    if (!r.glx) { cb.current.onFail?.("webgl"); return undefined; }
    const onLost = (e) => { e.preventDefault(); r.dead = true; cb.current.onFail?.("context"); };
    canvas.addEventListener("webglcontextlost", onLost);
    const { gl, uMix } = r.glx;
    const upload = (i, v) => {
      if (!v || v.readyState < 2) return;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
    };
    const frame = () => {
      if (r.dead) return;
      try {
        upload(0, r.A);
        upload(1, r.B);
        gl.uniform1f(uMix, r.B ? r.mix : 0);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } catch {
        r.dead = true; // 다른 출처 영상을 CORS 없이 올리면 여기서 막힌다
        cb.current.onFail?.("texture");
        return;
      }
      r.raf = requestAnimationFrame(frame);
    };
    r.raf = requestAnimationFrame(frame);
    return () => {
      r.dead = true;
      r.token += 1;
      canvas.removeEventListener("webglcontextlost", onLost);
      cancelAnimationFrame(r.raf);
      for (const v of r.videos.values()) { v.pause(); v.removeAttribute("src"); v.load(); }
      r.videos.clear();
      r.A = null;
      r.B = null;
      // 컨텍스트를 일부러 버리지 않는다 — 개발 모드는 이 효과를 두 번 돌리는데,
      // 버린 컨텍스트는 같은 캔버스에서 다시 살릴 수 없다. 캔버스가 사라지면 함께 정리된다.
    };
  }, []);

  // 감정(영상 주소)이 바뀌면 새 영상을 받아 섞어 넘긴다.
  useEffect(() => {
    const r = rig.current;
    if (!src || r.dead || !r.glx) return;
    const token = ++r.token;
    r.want = src;
    // 쓰지 않는 영상은 세운다(넘기다 만 것이 뒤에서 계속 도는 것을 막는다).
    const settle = () => { for (const x of r.videos.values()) if (x !== r.A && x !== r.B && !x.paused) x.pause(); };

    // 넘기는 도중에 또 바뀌었으면, 더 많이 보이던 쪽을 바닥으로 삼고 거기서 다시 넘긴다.
    if (r.B) {
      if (r.mix >= 0.5) r.A = r.B;
      r.B = null;
      r.mix = 0;
    }

    let v = r.videos.get(src);
    if (!v) {
      v = document.createElement("video");
      Object.assign(v, { crossOrigin: "anonymous", loop: true, muted: true, playsInline: true, preload: "auto", src });
      v.setAttribute("playsinline", "");
      const mine = v;
      v.addEventListener("error", () => {
        if (r.videos.get(src) === mine) r.videos.delete(src); // 죽은 영상을 다시 쓰지 않는다
        if (!r.dead && r.want === src) cb.current.onFail?.("video");
      });
      r.videos.set(src, v);
    }
    if (r.A === v) { v.play().catch(() => {}); settle(); return; }

    (async () => {
      try { v.currentTime = 0; } catch { /* 아직 메타데이터 전 */ }
      await v.play().catch(() => {});
      if (v.readyState < 2) {
        const ok = await new Promise((res) => {
          v.addEventListener("loadeddata", () => res(true), { once: true });
          v.addEventListener("error", () => res(false), { once: true });
        });
        if (!ok) return;
      }
      if (token !== r.token || r.dead) { settle(); return; }
      const canvas = canvasRef.current;
      if (canvas && v.videoWidth && v.videoHeight) {
        const h = Math.round(v.videoHeight / 2);
        if (canvas.width !== v.videoWidth || canvas.height !== h) {
          canvas.width = v.videoWidth;
          canvas.height = h;
          r.glx.gl.viewport(0, 0, v.videoWidth, h);
        }
        cb.current.onAspect?.(v.videoWidth / h);
      }
      if (!r.A) { r.A = v; setReady(true); settle(); return; }
      r.B = v;
      r.mix = 0;
      const t0 = performance.now();
      for (;;) {
        const k = (performance.now() - t0) / Math.max(1, crossMs);
        if (k >= 1 || token !== r.token || r.dead) break;
        r.mix = k * k * (3 - 2 * k);
        await new Promise(requestAnimationFrame);
      }
      if (token !== r.token || r.dead) return; // 다음 호출이 이어받아 정리한다
      r.A = v;
      r.B = null;
      r.mix = 0;
      settle();
    })();
  }, [src, crossMs]);

  const layer = "absolute inset-0 h-full w-full object-contain select-none pointer-events-none";
  return (
    <>
      {poster && !ready ? <img src={poster} alt={alt} draggable={false} className={layer} /> : null}
      <canvas ref={canvasRef} role="img" aria-label={alt} className={layer} style={{ opacity: ready ? 1 : 0 }} />
    </>
  );
}
