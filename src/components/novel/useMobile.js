import { useSyncExternalStore } from "react";

/** 세로 화면 배치를 쓸 폭인가 (목업의 vp-m / vp-d 경계). */
const mq = typeof window !== "undefined" ? window.matchMedia("(max-width:759px)") : null;
export const useMobile = () => useSyncExternalStore(
  (f) => { mq.addEventListener("change", f); return () => mq.removeEventListener("change", f); },
  () => mq.matches,
);
