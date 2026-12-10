import { useCallback, useEffect, useState } from "react";

/**
 * [채팅 무대 4단계] 글자를 하나씩 찍는다. key가 바뀌면 처음부터 다시 찍는다.
 * hold면 아무것도 찍지 않고 기다린다(목소리 준비 중). instant면 한 번에 보인다(모션 줄이기).
 * finish()는 남은 글자를 한 번에 보인다(찍던 타이머는 끝까지 돌지만 화면은 바뀌지 않는다).
 * 같은 key에서 글이 길어지면 이어서 찍는다.
 */
export default function useTypedText(full, key, { speed = 30, hold = false, instant = false } = {}) {
  const src = full || "";
  const [st, setSt] = useState({ key: null, n: 0 });
  const whole = instant || !src;

  useEffect(() => {
    if (hold || whole) return undefined;
    const timer = setInterval(() => {
      setSt((p) => {
        const at = p.key === key ? p.n : 0;
        return at >= src.length ? p : { key, n: at + 1 };
      });
    }, speed);
    return () => clearInterval(timer);
  }, [key, src, speed, hold, whole]);

  const finish = useCallback(() => setSt({ key, n: src.length }), [key, src]);

  if (hold) return { text: "", done: false, finish };
  if (whole) return { text: src, done: true, finish };
  const n = st.key === key ? Math.min(st.n, src.length) : 0;
  return { text: src.slice(0, n), done: n >= src.length, finish };
}
