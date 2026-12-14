import { useEffect } from "react";

/**
 * [채팅 무대] 스탠딩 그림 미리 받기 — 곧 보여 줄 장면의 그림을 그 장면이 오기 전에 받아 둔다.
 *
 * 한 응답은 여러 장면으로 나뉘어 차례로 보인다. 첫 장면을 읽는 동안 다음 장면의 그림을 받아 두면
 * 장면이 넘어갈 때 그림과 감정 연출이 함께 시작한다(aichat docs/70 M-16).
 * 받은 주소는 기억해 두고 다시 받지 않는다. 실패는 조용히 넘긴다 — 그 장면에서 평소대로 다시 받는다.
 */
const seen = new Set();

export function preloadSprites(urls) {
  for (const url of urls || []) {
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const img = new Image();
    img.decoding = "async";
    img.onerror = () => seen.delete(url);
    img.src = url;
  }
}

/** urls가 바뀔 때마다 미리 받는다. 값 비교를 위해 배열을 문자열로 묶어 의존성에 넣는다. */
export function useSpritePreload(urls) {
  const key = (urls || []).filter(Boolean).join("\n");
  useEffect(() => {
    if (key) preloadSprites(key.split("\n"));
  }, [key]);
}
