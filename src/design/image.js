/**
 * [공용] 그림 불러오기 — 주소 고르기 · 미리 받기 · "이미 받은 그림" 기억.
 *
 * 왜 있나 (2026-12-14 실측, aichat docs/71 C절):
 *   운영 CDN의 그림은 원본 PNG 그대로 나간다 — 캐릭터 썸네일 한 장 0.8MB, 배경 7.5MB, 세계관 그림 2.9MB.
 *   PNG는 받는 대로 위에서부터 그려지므로, 그림을 그냥 <img>로 두면 "위에서 한 줄씩 내려오는" 모습이 보인다.
 *   그래서 (1) 작은 판이 있으면 그 주소를 쓰고 (2) 다 받아 디코드가 끝난 뒤에만 보여 준다(LcImage).
 *
 * 작은 판(크기 변환) 주소:
 *   VITE_IMAGE_RESIZE=cf 이면 Cloudflare 변환 주소(/cdn-cgi/image/…)로 바꾼다. CDN 쪽에서 그 기능을 켠 뒤에만 켠다.
 *   꺼져 있으면(기본) 원본 주소 그대로다 — 이때 HEAVY로 표시한 그림(배경)은 꼭 필요한 한 곳에서만 부른다.
 */
import { assetUrl } from "../utils/assetUrl";

const RESIZE_MODE = import.meta.env.VITE_IMAGE_RESIZE || "";
const CDN_RE = /^https:\/\/assets\.lucid-chat\.com\//i;

/** 작은 판을 받을 수 있는가 — 카드마다 배경 그림을 깔아도 되는지의 기준. */
export const IMAGE_VARIANTS = RESIZE_MODE === "cf";

/**
 * 그림 주소. width(CSS px 기준 표시 폭)를 주면, 작은 판을 쓸 수 있을 때 그 폭의 2배 이내 판을 고른다.
 * 작은 판을 못 쓰면 원본 주소.
 */
export function imageSrc(path, width) {
  const url = assetUrl(path);
  if (!url || !IMAGE_VARIANTS || !width || !CDN_RE.test(url)) return url;
  const dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
  const w = [160, 320, 480, 640, 960, 1280, 1920].find((s) => s >= width * dpr) || 1920;
  const { origin, pathname } = new URL(url);
  return `${origin}/cdn-cgi/image/width=${w},quality=82,format=auto${pathname}`;
}

/** 데이터 절약 모드·느린 망 — 꼭 필요하지 않은 큰 그림(배경)을 건너뛴다. */
export function isConstrainedNetwork() {
  const c = typeof navigator !== "undefined" ? navigator.connection : null;
  return Boolean(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || "")));
}

// ── 이미 받아 디코드까지 끝난 주소 — 다시 보일 때는 기다림·페이드 없이 바로 나온다 ──
const ready = new Set();
const pending = new Map();

export const isImageReady = (url) => Boolean(url) && ready.has(url);
export const markImageReady = (url) => { if (url) ready.add(url); };

/**
 * 그림을 미리 받아 디코드까지 끝낸다. 성공하면 true, 실패하면 false (던지지 않는다).
 * 같은 주소를 동시에 여러 번 불러도 요청은 하나다.
 */
export function preloadImage(url) {
  if (!url) return Promise.resolve(false);
  if (ready.has(url)) return Promise.resolve(true);
  if (pending.has(url)) return pending.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    const done = (ok) => { pending.delete(url); if (ok) ready.add(url); resolve(ok); };
    img.onload = () => {
      if (typeof img.decode === "function") img.decode().then(() => done(true), () => done(true));
      else done(true);
    };
    img.onerror = () => done(false);
    img.src = url;
  });
  pending.set(url, p);
  return p;
}

/** 한가할 때 미리 받기 — 화면에 곧 나올 그림(무대에 설 다음 캐릭터)용. 느린 망에서는 하지 않는다. */
export function preloadWhenIdle(urls) {
  if (typeof window === "undefined" || isConstrainedNetwork()) return () => {};
  const list = (urls || []).filter((u) => u && !ready.has(u));
  if (list.length === 0) return () => {};
  const run = () => { list.forEach((u) => { preloadImage(u); }); };
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 2500 });
    return () => window.cancelIdleCallback?.(id);
  }
  const t = window.setTimeout(run, 1200);
  return () => window.clearTimeout(t);
}
