import { useEffect, useSyncExternalStore } from "react";
import { assetUrl } from "../../utils/assetUrl";
import { imageSrc, preloadImage } from "../../design/image";

/** [이야기] 화면들이 함께 쓰는 작은 계산. */
export const TIMES = { day: "낮", sunset: "해 질 녘", night: "밤" };

/** 장면에서 얼마나 나서는가. */
export const WEIGHTS = { MAIN: "주연", SUB: "조연", EXTRA: "엑스트라" };
/** 등장인물로 들어갔는가. */
export const asCast = (by) => !!by?.key.startsWith("c:");
/** 부를 이름. 등장인물만 앞 이름으로 줄인다. */
export const byName = (by) => (asCast(by) ? shortName(by.name) : by?.name || "");
/** 누구 · 비중. 등장인물은 늘 주연이라 이름만 쓴다. */
export const byText = (by) => (by ? (asCast(by) ? byName(by) : `${by.name} · ${WEIGHTS[by.weight]}`) : "");

/** 이 이야기에 마지막으로 누구로, 얼마나 나섰는지 — 다음에 먼저 골라 둔다. { ref, w } */
const WHO = "lc.novel.who.";
export const readWho = (id) => { try { return JSON.parse(window.localStorage.getItem(WHO + id)) || {}; } catch { return {}; } };
export const saveWho = (id, x) => { try { window.localStorage.setItem(WHO + id, JSON.stringify(x)); } catch { /* 저장 못 하면 다음에 다시 고른다 */ } };
/** 처음에 골라 둘 사람 — 마지막에 쓴 사람, 없으면 들어갈 수 있는 첫 사람 */
export const firstOf = (roles, id) => { const ok = (roles || []).filter((r) => !r.block); return (ok.find((r) => r.ref === readWho(id).ref) || ok[0])?.ref || ""; };

/** 화면에서 부를 짧은 이름 — "앨리스 그린" → "앨리스" */
export const shortName = (name) => String(name || "").trim().split(/\s+/)[0] || "";
/** 대사 이름표. 등장인물만 앞 이름으로 줄인다 — ‘노예 관리자’를 줄이면 뜻이 뒤집힌다. */
export const beatName = (b) => (b.who ? shortName(b.name) : b.name);

const code = (t) => { const c = String(t).trim().slice(-1).charCodeAt(0) - 0xac00; return c >= 0 && c <= 11171 ? c % 28 : -1; };
/** 받침에 맞는 조사. 으로/로는 ㄹ 받침을 받침 없음으로 본다. 한글이 아니면 받침 없음으로 읽는다. */
export const jo = (t, withFinal, without, ro = false) => { const c = code(t); return c > 0 && !(ro && c === 8) ? withFinal : without; };

// 공식 장소는 시간대 그림이 다 있지 않고, 표정 그림도 빠진 것이 있다. 어디에도 적혀 있지 않아서 받아 보고 없으면 기억한다.
const broken = new Set();
const pathOf = new Map();
const listeners = new Set();
let version = 0;
const src = (path, width) => { const url = width ? imageSrc(path, width) : assetUrl(path); pathOf.set(url, path); return url; };
/** 받지 못한 그림을 기억하고, 그 그림을 쓰던 화면이 대신할 것을 고르게 한다. */
export function markBroken(url) {
  const p = pathOf.get(url);
  if (!p || broken.has(p)) return;
  broken.add(p);
  version += 1;
  listeners.forEach((f) => f());
}
/** 그림을 고르는 화면이 부른다 — 없는 그림이 드러나면 다시 그린다. */
export const useImages = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => version);
/** 카드처럼 배경으로만 쓰는 그림들을 받아 보고, 없는 것을 알아낸다. */
export function useProbe(urls) {
  const key = urls.filter(Boolean).join("\n");
  useEffect(() => { if (key) key.split("\n").forEach((u) => preloadImage(u).then((ok) => { if (!ok) markBroken(u); })); }, [key]);
}

const pick = (paths) => paths.filter(Boolean).find((p) => !broken.has(p)) || "";

const placePath = (place, time) => { const i = place?.img; return i ? pick([i[time], i.sunset, i.day, i.night]) : ""; };
/** 장소 그림. 그 시간대 그림이 없으면 있는 것으로 대신한다. */
export const placeImg = (place, time, width) => { const p = placePath(place, time); return p ? src(p, width) : ""; };
/** 밤 장면인데 낮 그림으로 대신했는가. */
export const placeDim = (place, time) => time === "night" && !!placePath(place, time) && placePath(place, time) !== place.img.night;

export const faceImg = (cast) => (cast?.thumb || cast?.img ? imageSrc(cast.thumb || cast.img, 160) : "");

/** 표정 그림 — 기본 그림 파일 이름의 neutral 자리에 표정을 넣는다(공식·UGC 스탠딩 공통 규칙). */
export function spriteImg(cast, emo) {
  if (!cast?.img) return "";
  const path = pick([emo && emo !== "neutral" ? cast.img.replace(/neutral(?=\.\w+(\?|$))/i, emo) : "", cast.img]);
  return path ? src(path) : "";
}

/** 비트 → 한 번에 보여 줄 쪽. 지문은 바로 뒤 대사와 한 쪽이 된다. last면 남은 지문도 쪽으로 낸다. */
export function toPages(beats, last) {
  const pages = [];
  let na = null;
  for (const b of beats || []) {
    if (b.k === "n") {
      if (na) pages.push({ na });
      na = b.t;
    } else {
      pages.push({ na, who: b.who, name: b.name, emo: b.emo, sp: b.t });
      na = null;
    }
  }
  if (na && last) pages.push({ na });
  return pages;
}
