import { useEffect, useSyncExternalStore } from "react";
import { assetUrl } from "../../utils/assetUrl";
import { imageSrc, preloadImage } from "../../design/image";
import { ART } from "./novelArt";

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

// 공식 그림은 무엇이 있는지 안다(scripts/novel-art.mjs가 CDN에서 세어 둔 목록)
const artKey = (path) => String(path || "").replace(/^https:\/\/assets\.lucid-chat\.com/i, "").replace(/^\//, "").replace(/\.png(\?.*)?$/i, "");
// 목록에 아예 없는 장소는 나중에 더한 곳일 수 있다 — 같은 장소의 다른 때가 목록에 있을 때만 '없는 그림'으로 본다
const absent = (path) => { const k = artKey(path), at = k.replace(/_(day|sunset|night)$/, ""); return k.startsWith("backgrounds/locations/") && !ART.has(k) && Object.keys(TIMES).some((t) => ART.has(`${at}_${t}`)); };
/** 지도·카드에 까는 작은 그림. 공식 그림이 아니면 원본이다. */
export const smallImg = (path, width = 320) => (!path ? "" : ART.has(artKey(path)) ? `/novel-art/${artKey(path)}.webp` : src(path, width));
const pick = (paths) => paths.filter(Boolean).find((p) => !broken.has(p) && !absent(p)) || "";

const placePath = (place, time) => { const i = place?.img; return i ? pick([i[time], i.sunset, i.day, i.night]) : ""; };
/** 장소 그림. 그 시간대 그림이 없으면 있는 것으로 대신한다. */
export const placeImg = (place, time, width) => { const p = placePath(place, time); return p ? src(p, width) : ""; };
/** 같은 그림의 작은 판 */
export const placeSmall = (place, time) => smallImg(placePath(place, time));
/** 밤 장면인데 낮 그림으로 대신했는가. */
export const placeDim = (place, time) => time === "night" && !!placePath(place, time) && placePath(place, time) !== place.img.night;

export const faceImg = (cast) => (cast?.thumb || cast?.img ? smallImg(cast.thumb || cast.img, 160) : "");

// 전신 그림에서 얼굴이 있는 자리 [가로, 세로, 반지름] (그림 한 변을 300으로 볼 때). 스탠딩 그림은 규격이 같아서 거의 같은 자리다
const HEAD = { chaerin: [147, 49, 27], claire: [155, 65, 28], edel: [146, 50, 27], luna: [149, 62, 29], rosetta: [144, 80, 28], seolah: [155, 66, 28], sierra: [149, 66, 28], taeri: [150, 66, 27] };
export const headOf = (cast) => HEAD[/characters\/([^/]+)\/daily_neutral/.exec(cast?.img || "")?.[1]] || [150, 60, 29];
/** 전신 그림에서 얼굴만 동그랗게 오려 쓰는 배경 스타일 */
export function headStyle(cast) {
  if (!cast?.img || broken.has(cast.img)) return cast?.thumb && !broken.has(cast.thumb) ? { backgroundImage: `url("${faceImg(cast)}")`, backgroundSize: "200%", backgroundPosition: "58% 10%" } : null;
  const [x, y, r] = headOf(cast), v = r * 2.9, p = (c) => `${Math.max(0, Math.min(100, ((c - v / 2) / (300 - v)) * 100))}%`;
  return { backgroundImage: `url("${smallImg(cast.img, 480)}")`, backgroundSize: `${(300 / v) * 100}%`, backgroundPosition: `${p(x)} ${p(y)}` };
}

/** 이름을 안 지은 내 장면의 이름 — 벌어질 일의 첫머리에서, 없으면 나오는 사람에서. 서버(NovelBook.autoTitle)와 같은 규칙. */
export function autoTitle(say, names) {
  const words = String(say || "").trim().split(/[.!?\n]/)[0].trim().split(/\s+/);
  let r = "";
  for (const x of words) { if (`${r} ${x}`.trim().length > 14) break; r = `${r} ${x}`.trim(); }
  if (r || words[0]) return r || words[0].slice(0, 14);
  return names.length > 2 ? `${names[0]} 외 ${names.length - 1}명` : names.join(", ");
}

/** 표정 그림 — 기본 그림 파일 이름의 neutral 자리에 표정을 넣는다(공식·UGC 스탠딩 공통 규칙). */
export function spriteImg(cast, emo) {
  if (!cast?.img) return "";
  const path = pick([emo && emo !== "neutral" ? cast.img.replace(/neutral(?=\.\w+(\?|$))/i, emo) : "", cast.img]);
  return path ? src(path) : "";
}

/** 무대(CharacterDisplay)가 받는 모양의 스탠딩 — 이름은 …/{슬러그}/{복장}_{표정}.png 규칙이다. 없는 표정은 평온으로 대신한다. */
export function standing(cast, emo) {
  const url = spriteImg(cast, emo), m = /\/([^/]+)\/([^/]+)_([a-z]+)\.\w+(\?.*)?$/i.exec(url);
  return m && { url, characterSlug: m[1], outfit: m[2].toUpperCase(), emotion: m[3].toUpperCase(), defaultImageUrl: assetUrl(cast.img) };
}

/** 장면에서 지도로 돌아갈 때 남기는 말 { sel | done }. 방문 기록을 한 칸 되돌아가므로 주소에 실을 수 없다. */
const BACK = "lc.novel.back.";
export const leaveNote = (id, x) => { try { window.sessionStorage.setItem(BACK + id, JSON.stringify(x)); } catch { /* 없으면 지금 있는 곳을 보여 준다 */ } };
export const readNote = (id) => { try { return JSON.parse(window.sessionStorage.getItem(BACK + id)); } catch { return null; } };
export const dropNote = (id) => { try { window.sessionStorage.removeItem(BACK + id); } catch { /* 그대로 둔다 */ } };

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
