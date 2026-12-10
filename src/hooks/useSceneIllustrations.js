import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import api from "../api/axios";

/**
 * [docs/09 A-2 + A-3] 실시간 씬 일러(랜드스케이프) 훅 — V1 ChatPage + V2 ChatPageV2 공용.
 * [2026-07-31 에픽 B] 수동 요청(request) 추가 — V2는 SSE 씬 수신이 없어 이것이 유일한 생성 경로.
 *
 * 책임 (ChatPage 접점 최소화를 위해 전부 이 훅에 캡슐화):
 *   1. 방 입장 시 목록 1회 로드: GET /illustrations/scenes?roomId= (id 오름차순)
 *      — 404/오류/빈 배열이면 기능 전체 비활성(기존 무대 그대로, 회귀 제로)
 *   2. SSE final_result의 sceneIllustration 수신: register(illust)
 *      — 새 턴 도착 시 과거 씬 열람 중이어도 최신 씬으로 복귀
 *   3. 단건 폴링: GET /illustrations/scenes/{id}?roomId= 2초 간격
 *      — 탭 hidden이면 틱 스킵, 복귀 시 즉시 1회 동기화 (useUgcCreationJob 패턴)
 *      — COMPLETED/FAILED/SKIPPED 도달 시 중단, 최대 15분 안전 상한(콜드스타트 12분 + 여유)
 *   4. 홀드체인: 현재 턴 완료본 → 직전 완료본 → (하나도 없으면) active=false → 기존 스탠딩 무대
 *   5. 씬 네비게이션: 완료본(imageUrl 보유) 기준 앞/뒤 이동 + "n / total" 인디케이터
 *   6. [Scene-Polish B] 수명주기: visible + show/hide/toggle + autoDismiss(감정 변화·장소 전환)
 *      — 완료 씬 영구 상주 폐지. 숨김은 '보관'이며 새 완료 씬 등록/수동 요청/토글로 복귀.
 *   7. [Scene-Polish C] goToTurn(ordinal) — 히스토리 클릭 → 로그 서수와 가장 가까운 씬으로 점프.
 *   8. [Scene-Polish D] 재입장 복원 K-윈도우 판정 — 페이지 init이 notifyLogTotal(로그 총수)을 전달하면
 *      마지막 완료 씬이 최근(RESTORE_RECENT_LOG_WINDOW 이내)일 때만 풀블리드 복원, 아니면 칩만("STALE").
 *
 * @param {string} roomId
 */
const POLL_INTERVAL = 2000;
const MAX_POLL_TICKS = 450; // 2초 × 450 = 15분 안전 상한
const TERMINAL_STATUSES = new Set(["COMPLETED", "FAILED", "SKIPPED"]);

// [Scene-Polish B · 종원 확정] 미세 감정 전이 무시쌍 — *상호* 전이는 자동 복귀를 트리거하지 않는다.
// 튜닝 포인트: 오탐(사소한 표정 변화로 씬이 접힘)이 보고되면 여기에 쌍을 추가.
export const MINOR_EMOTION_TRANSITIONS = [
  ["NEUTRAL", "RELAX"],
];
function isMinorEmotionShift(from, to) {
  return MINOR_EMOTION_TRANSITIONS.some(
    ([a, b]) => (from === a && to === b) || (from === b && to === a)
  );
}

// [Scene-Polish D · 종원 확정] 재입장 복원 '최근' 판정 K-윈도우 —
// 마지막 완료 씬의 turnIndex ≥ (방 로그 총수 - 이 값) 이면 현재 진행 중인 장면으로 보고 풀블리드 복원,
// 미만이면 지난 장면으로 보고 스탠딩 무대 + '지난 장면 보기' 칩만(dismissReason "STALE").
// 1턴 ≈ 로그 2건(유저+캐릭터)이라 5 ≈ 2턴 반.
// 튜닝 포인트: "새로고침하면 씬이 자꾸 접힌다"가 보고되면 값을 키운다.
export const RESTORE_RECENT_LOG_WINDOW = 5;

export default function useSceneIllustrations(roomId, { autoReveal = true } = {}) {
  // [채팅 무대 7단계] autoReveal=false: 그림이 완성돼도 스스로 무대를 덮지 않는다(작업 카드를 눌러야 열린다).
  //   기본값(true)은 종전 동작 그대로다.
  const autoRevealRef = useRef(autoReveal);
  autoRevealRef.current = autoReveal;
  // { id, turnIndex, status, imageUrl } — 항상 id 오름차순 유지
  const [scenes, setScenes] = useState([]);
  // null = 최신 추적 모드, number = displayable 배열 기준 열람 인덱스
  const [viewIndex, setViewIndex] = useState(null);
  // [Scene-Polish B] 씬 일러 표시 여부 — false여도 씬은 '보관'(scenes 유지), 스탠딩 무대로 복귀
  const [visible, setVisible] = useState(true);
  // 마지막 숨김 사유: "MANUAL" | "EMOTION" | "LOCATION" | "STALE" | null — 칩 마이크로카피용
  const [dismissReason, setDismissReason] = useState(null);
  // { timer, sceneId, ticks, tick } — 단일 폴링 타깃(가장 최근 비종결 씬)
  const pollRef = useRef(null);

  // ── [Scene-Polish B] 감정 추적 refs ──
  // lastEmotionsRef: 화자 키 → 마지막으로 통보받은 감정 태그 (항상 최신 유지)
  // shownEmotionsRef: 씬이 *표시된 시점*의 스냅샷 — 이후 다른 태그로 바뀌면 autoDismiss
  const lastEmotionsRef = useRef(new Map());
  const shownEmotionsRef = useRef(null);
  // 안정 콜백(notifyEmotion 등)에서 최신 상태 참조용
  const visibleRef = useRef(true);
  visibleRef.current = visible;
  const totalDisplayableRef = useRef(0);
  // 직전 렌더의 완료 씬 수 — 신규 완료 auto-show 감지용 (복원 배치는 시드로 발화 억제, 아래 참조)
  const prevTotalRef = useRef(0);

  // ── [Scene-Polish D] 재입장 복원 K-윈도우 판정 refs ──
  // logTotalRef: 페이지 init이 notifyLogTotal로 전달한 방 로그 총수 (null = 미도달 → 판정 보류)
  // pendingRestoreRef: 복원 배치의 마지막 완료 씬 turnIndex — 로그 총수 도달 시 1회 판정 후 소거
  const logTotalRef = useRef(null);
  const pendingRestoreRef = useRef(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current.timer);
      pollRef.current = null;
    }
  }, []);

  const upsert = useCallback((illust) => {
    if (!illust || illust.id == null) return;
    setScenes((prev) => {
      const idx = prev.findIndex((s) => s.id === illust.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], ...illust };
        return next;
      }
      return [...prev, illust].sort((a, b) => a.id - b.id);
    });
  }, []);

  const startPolling = useCallback((sceneId) => {
    stopPolling();
    const tick = async () => {
      const st = pollRef.current;
      if (!st || st.sceneId !== sceneId) return; // 폴링 타깃이 교체된 뒤의 잔여 틱 무시
      // 백그라운드 탭에서는 폴링 스킵 — 복귀 시 visibilitychange가 즉시 당겨온다
      if (document.hidden) return;
      st.ticks += 1;
      if (st.ticks > MAX_POLL_TICKS) {
        stopPolling();
        return;
      }
      try {
        const res = await api.get(`/illustrations/scenes/${sceneId}`, { params: { roomId } });
        upsert(res.data);
        if (TERMINAL_STATUSES.has(res.data?.status)) {
          stopPolling();
          // [리뷰픽스] 폴링 타깃 교체로 방치된 이전 비종결 씬 백필 — 종결 시점에 목록 1회 재동기화
          // (턴 N 생성 중 턴 N+1로 타깃이 넘어가면 N의 완료본이 세션 내에서 영구 누락되던 문제)
          try {
            const listRes = await api.get("/illustrations/scenes", { params: { roomId } });
            if (Array.isArray(listRes.data)) listRes.data.forEach(upsert);
          } catch {
            /* 백필 실패는 무해 — 재입장 시 복원 */
          }
        }
      } catch {
        /* 폴링 실패는 다음 틱에서 재시도 */
      }
    };
    pollRef.current = { timer: setInterval(tick, POLL_INTERVAL), sceneId, ticks: 0, tick };
    tick(); // 즉시 1회
  }, [roomId, upsert, stopPolling]);

  // 탭 복귀 시 즉시 동기화 (진행 중 폴링이 있을 때만)
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) pollRef.current?.tick?.();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  /**
   * [Scene-Polish D] 복원 표시 K-윈도우 판정 — 복원 배치(pendingRestoreRef)와 로그 총수(logTotalRef)가
   * *모두* 도착한 시점에 1회 실행. 먼저 도착한 쪽은 no-op, 나중 도착이 판정을 트리거한다.
   * 마지막 완료 씬의 turnIndex ≥ (로그 총수 - RESTORE_RECENT_LOG_WINDOW) → 현재 장면: visible=true.
   * 미만 → 지난 장면: visible=false + dismissReason "STALE"(칩만).
   * turnIndex 미보유(구버전 씬)는 판정 불가 — 종전 동작(표시)으로 fail-open.
   */
  const resolveRestoreVisibility = useCallback(() => {
    const pending = pendingRestoreRef.current;
    const logTotal = logTotalRef.current;
    if (!pending || logTotal == null) return;
    pendingRestoreRef.current = null;
    const { lastTurnIndex } = pending;
    const isRecent = lastTurnIndex == null || lastTurnIndex >= logTotal - RESTORE_RECENT_LOG_WINDOW;
    // [채팅 무대 7단계] autoReveal=false면 다시 들어왔을 때도 스스로 덮지 않는다 — "그림 보기" 알약으로 남긴다.
    const reveal = isRecent && autoRevealRef.current;
    setVisible(reveal);
    setDismissReason(reveal ? null : "STALE");
  }, []);

  // 방 입장 시 씬 히스토리 1회 복원
  useEffect(() => {
    if (!roomId) return undefined;
    let alive = true;
    setScenes([]);
    setViewIndex(null);
    // [Scene-Polish B→D] 방 전환 — 수명주기 상태 리셋. 복원 씬 표시 여부는 K-윈도우 판정으로 결정하므로
    // 로그 총수 도달 전에는 숨김으로 시작(판정 보류) — '무조건 풀블리드 재표시' 버그의 1차 원인 제거.
    setVisible(false);
    setDismissReason(null);
    lastEmotionsRef.current = new Map();
    shownEmotionsRef.current = null;
    logTotalRef.current = null;
    pendingRestoreRef.current = null;
    (async () => {
      try {
        const res = await api.get("/illustrations/scenes", { params: { roomId } });
        if (!alive) return;
        const list = (Array.isArray(res.data) ? res.data : [])
          .filter((s) => s && s.id != null)
          .sort((a, b) => a.id - b.id);
        // [Scene-Polish D] prevTotalRef를 복원 배치의 완료 수로 시드 — 복원 setScenes의 total 0→N
        // 점프가 신규 완료 auto-show effect를 오발화시키던 2차 원인 제거.
        const displayableList = list.filter((s) => !!s.imageUrl);
        prevTotalRef.current = displayableList.length;
        setScenes(list);
        // 복원 배치에 완료 씬이 있으면 K-윈도우 판정 대기 등록 — 로그 총수 도달 시 1회 판정
        const lastDone = displayableList[displayableList.length - 1];
        if (lastDone) {
          pendingRestoreRef.current = { lastTurnIndex: lastDone.turnIndex ?? null };
          resolveRestoreVisibility();
        }
        // 재입장 시 마지막 씬이 아직 생성 중이면 폴링 재개
        const last = list[list.length - 1];
        if (last && !TERMINAL_STATUSES.has(last.status)) startPolling(last.id);
      } catch {
        // 백엔드 플래그 off / 미배포 / 오류 — 기능 전체 비활성 (기존 동작 보존)
        if (alive) setScenes([]);
      }
    })();
    return () => {
      alive = false;
      stopPolling();
    };
  }, [roomId, startPolling, stopPolling, resolveRestoreVisibility]);

  /**
   * final_result의 sceneIllustration 등록.
   * null/undefined면 no-op — 호출부(ChatPage)에 분기 로직을 두지 않기 위한 계약.
   */
  const register = useCallback((illust) => {
    if (!illust || illust.id == null) return;
    upsert(illust);
    setViewIndex(null); // 새 턴 도착 — 과거 씬 열람 중이어도 최신으로 복귀
    if (!TERMINAL_STATUSES.has(illust.status)) startPolling(illust.id);
  }, [upsert, startPolling]);

  // ── [2026-07-31 에픽 B] 유저 수동 요청 — POST /illustrations/scenes/request ──
  // 백엔드: 5에너지 차감 → 씬 디렉터(전용 LLM) 스펙 작성 → 렌더 제출, 실패 시 자동 환불.
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState(null);
  // [리뷰픽스] 동일 프레임 이중 클릭 가드 — 상태(requesting)는 배칭으로 늦어 ref로 즉시 차단
  const requestingRef = useRef(false);
  // [리뷰픽스] 연속 실패 시 이전 소거 타이머가 후속 에러를 조기 소거하던 문제 — 타이머 관리
  const errorTimerRef = useRef(null);
  // [리뷰픽스] 방 전환 가드 — 인플라이트 응답이 이전 방 씬을 새 방 상태에 오염시키지 않게
  const roomIdRef = useRef(roomId);
  roomIdRef.current = roomId;

  // [2026-08-07 씬당 1회] 현재 턴에서 수동 씬을 이미 소비했는가 — 서버 availability가 권위,
  // 요청 성공 시 즉시 true, 새 대화 턴(notifyNewTurn)에서 해제. FAB 비활성 판정 소스.
  const [alreadyDrawn, setAlreadyDrawn] = useState(false);

  // [리뷰픽스] 기능 가용성 — FAB 노출 게이트 + 표기 비용의 단일 소스(하드코딩 5 드리프트 제거).
  // 기능 off(기본값)면 featureEnabled=false → 버튼 미노출(죽은 버튼 방지).
  // [씬당 1회] roomId 스코프 재조회 — 방 진입/전환마다 alreadyDrawn 서버 판정을 함께 수신.
  const [availability, setAvailability] = useState({ featureEnabled: false, energyCost: 5 });
  useEffect(() => {
    let alive = true;
    setAlreadyDrawn(false); // 방 전환 — 서버 판정 도달 전 낙관 해제
    api.get("/illustrations/scenes/availability", roomId ? { params: { roomId } } : undefined)
      .then((res) => {
        if (!alive) return;
        setAvailability({
          featureEnabled: !!res.data?.enabled,
          energyCost: Number.isFinite(res.data?.energyCost) ? res.data.energyCost : 5,
        });
        if (typeof res.data?.alreadyDrawn === "boolean") setAlreadyDrawn(res.data.alreadyDrawn);
      })
      .catch(() => { /* 미배포/오류 — 비노출 유지 */ });
    return () => { alive = false; };
  }, [roomId]);

  const request = useCallback(async () => {
    if (requestingRef.current) return { ok: false };
    requestingRef.current = true;
    const requestedRoomId = roomId;
    setRequesting(true);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    setRequestError(null);
    try {
      const res = await api.post("/illustrations/scenes/request", { roomId: Number(requestedRoomId) });
      if (roomIdRef.current !== requestedRoomId) return { ok: false }; // 방 전환됨 — 결과 폐기
      register(res.data); // upsert + 최신 복귀 + 폴링 시작
      // [씬당 1회] 이 턴은 소비됨 — 새 대화 턴(notifyNewTurn)까지 재요청 차단
      setAlreadyDrawn(true);
      if (autoRevealRef.current) {
        // [Scene-Polish B] 수동 요청 = 명시적 의사 — 숨김 상태였어도 무대 복귀 (홀드 일러 + 생성중 칩)
        setVisible(true);
        setDismissReason(null);
      } else if (totalDisplayableRef.current <= 0) {
        // 첫 그림: 표시 상태가 켜진 채로 두면 완성되는 순간 무대를 덮는다 — 닫아 두고 카드로 알린다.
        setVisible(false);
      }
      return { ok: true };
    } catch (e) {
      if (roomIdRef.current !== requestedRoomId) return { ok: false };
      const status = e?.response?.status;
      let msg = e?.response?.data?.message || "씬 일러 요청에 실패했어요.";
      if (status === 409) {
        msg = e?.response?.data?.message || "이미 씬 일러를 생성하고 있어요.";
        // 서버에 진행 중 렌더 존재(다른 탭/재입장 직후 등) — 목록 재동기화로 폴링 복구
        try {
          const listRes = await api.get("/illustrations/scenes", { params: { roomId: requestedRoomId } });
          if (roomIdRef.current === requestedRoomId && Array.isArray(listRes.data)) {
            listRes.data.forEach(upsert);
            const last = listRes.data[listRes.data.length - 1];
            if (last && !TERMINAL_STATUSES.has(last.status)) startPolling(last.id);
          }
        } catch {
          /* 무해 — 재입장 시 복원 */
        }
        // [씬당 1회] 409의 사유(인플라이트 vs 이미 소비)는 서버 availability가 권위 — 재조회로 동기화
        try {
          const availRes = await api.get("/illustrations/scenes/availability",
            { params: { roomId: requestedRoomId } });
          if (roomIdRef.current === requestedRoomId
            && typeof availRes.data?.alreadyDrawn === "boolean") {
            setAlreadyDrawn(availRes.data.alreadyDrawn);
          }
        } catch { /* 무해 */ }
      }
      setRequestError(msg);
      errorTimerRef.current = setTimeout(() => setRequestError(null), 4000);
      return { ok: false, error: msg };
    } finally {
      requestingRef.current = false;
      setRequesting(false);
    }
  }, [roomId, register, upsert, startPolling]);

  // 언마운트 시 에러 소거 타이머 정리
  useEffect(() => () => {
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
  }, []);

  // ── 파생 상태 ──
  const displayable = useMemo(() => scenes.filter((s) => !!s.imageUrl), [scenes]);
  const total = displayable.length;
  const latestIndex = total - 1;
  // 최신 추적(null)이면 마지막 완료본, 열람 중이면 해당 인덱스(축소 방어 clamp)
  const effectiveIndex = viewIndex == null ? latestIndex : Math.min(viewIndex, latestIndex);
  const current = effectiveIndex >= 0 ? displayable[effectiveIndex] : null;

  const lastScene = scenes.length > 0 ? scenes[scenes.length - 1] : null;
  const generating = !!lastScene && (lastScene.status === "PENDING" || lastScene.status === "GENERATING");
  const failed = !!lastScene && lastScene.status === "FAILED";
  const isViewingPast = viewIndex != null && effectiveIndex < latestIndex;

  // [씬당 1회 · 리뷰픽스] 렌더 실패 시 잠금 해제 — 백엔드 가드는 FAILED를 제외(환불 완료·
  // 같은 턴 재시도 허용)하므로 프론트 잠금도 동기 해제. 미해제 시 '일러 생성 실패' 칩과
  // '그려진 장면이에요' 잠금이 동시에 뜨는 모순 UI + 재시도 창 영구 소실이었다.
  useEffect(() => {
    if (failed) setAlreadyDrawn(false);
  }, [failed]);

  const canPrev = effectiveIndex > 0;
  const canNext = effectiveIndex >= 0 && effectiveIndex < latestIndex;

  const goPrev = useCallback(() => {
    setViewIndex((v) => {
      const cur = v == null ? latestIndex : Math.min(v, latestIndex);
      return cur > 0 ? cur - 1 : cur;
    });
  }, [latestIndex]);

  const goNext = useCallback(() => {
    setViewIndex((v) => {
      const cur = v == null ? latestIndex : Math.min(v, latestIndex);
      if (cur >= latestIndex) return v;
      const next = cur + 1;
      return next === latestIndex ? null : next; // 최신 도달 시 추적 모드 복귀
    });
  }, [latestIndex]);

  const goLatest = useCallback(() => setViewIndex(null), []);

  // ═══════════ [Scene-Polish B] 씬 일러 수명주기 ═══════════
  totalDisplayableRef.current = total;

  /** 자동 복귀(스탠딩 무대로) — 표시 중 + 완료 씬 존재 시에만 동작 (안정 콜백) */
  const autoDismiss = useCallback((reason) => {
    if (!visibleRef.current) return;
    if (totalDisplayableRef.current <= 0) return;
    setVisible(false);
    setDismissReason(reason || "AUTO");
  }, []);

  const show = useCallback(() => {
    setVisible(true);
    setDismissReason(null);
  }, []);

  const hide = useCallback(() => {
    setVisible(false);
    setDismissReason("MANUAL");
  }, []);

  const toggle = useCallback(() => {
    setVisible((v) => {
      setDismissReason(v ? "MANUAL" : null);
      return !v;
    });
  }, []);

  /**
   * 감정 변화 신호 — 페이지의 감정/스프라이트 갱신 지점에서 호출.
   * 씬이 표시된 시점의 감정 스냅샷과 *다른 태그*로 바뀌면 autoDismiss("EMOTION").
   * NEUTRAL↔RELAX 상호 전이는 미세 변화로 무시(MINOR_EMOTION_TRANSITIONS).
   * V2 멀티 히로인: speakerKey별 독립 추적 — 아무 히로인이든 변화 시 복귀.
   */
  const notifyEmotion = useCallback((speakerKey, emotionTag) => {
    if (!emotionTag) return;
    const key = (speakerKey && String(speakerKey).trim()) || "__MAIN__";
    const tag = String(emotionTag).trim().toUpperCase();
    if (!tag) return;
    lastEmotionsRef.current.set(key, tag);
    if (!visibleRef.current) return;
    const baseline = shownEmotionsRef.current;
    if (!baseline) return; // 아직 씬 미표시 — 비교 기준 없음
    if (!baseline.has(key)) {
      // 씬 표시 중 처음 등장한 화자 — 기준만 기록 (첫 등장을 '변화'로 오인하지 않음)
      baseline.set(key, tag);
      return;
    }
    const from = baseline.get(key);
    if (from === tag || isMinorEmotionShift(from, tag)) return;
    autoDismiss("EMOTION");
  }, [autoDismiss]);

  /** 장소 전환 신호 — 페이지의 장소 전환 핸들러에서 호출 */
  const notifyLocationChange = useCallback(() => {
    autoDismiss("LOCATION");
  }, [autoDismiss]);

  /**
   * [2026-08-07 씬당 1회] 새 대화 턴 신호 — 페이지의 유저 전송(메시지/액션) 지점에서 호출.
   * 새 로그가 쌓이면 서버 turnIndex가 달라져 재요청이 허용되므로 프론트 판정도 함께 해제.
   * ※ visible 해제 신호(notifyEmotion/notifyLocationChange)와 의미가 다름 — 분리 유지.
   */
  const notifyNewTurn = useCallback(() => {
    setAlreadyDrawn(false);
  }, []);

  /**
   * [Scene-Polish D] 방 로그 총수 통보 — 페이지 init의 로그 응답(Spring Page.totalElements)에서 호출.
   * 복원 배치가 이미 대기 중이면 이 시점에 K-윈도우 판정이 1회 실행된다. (안정 콜백)
   */
  const notifyLogTotal = useCallback((logTotal) => {
    const n = Number(logTotal);
    if (!Number.isFinite(n) || n < 0) return;
    logTotalRef.current = n;
    resolveRestoreVisibility();
  }, [resolveRestoreVisibility]);

  // 씬이 표시되거나 표시 씬이 바뀌면 그 시점의 감정을 기준선으로 스냅샷
  useEffect(() => {
    if (visible && current?.id != null) {
      shownEmotionsRef.current = new Map(lastEmotionsRef.current);
    }
  }, [visible, current?.id]);

  // 새 완료 씬 등록(SSE 폴링 완료·백필·타 탭 복구 포함) → 자동 표시 복귀
  // [Scene-Polish D] 재입장 복원 배치는 prevTotalRef 시드(복원 effect 참조)로 여기서 발화하지 않는다
  // — 복원 표시 여부는 오직 K-윈도우 판정(resolveRestoreVisibility)이 결정.
  useEffect(() => {
    if (total > prevTotalRef.current && autoRevealRef.current) {
      setVisible(true);
      setDismissReason(null);
    }
    prevTotalRef.current = total;
  }, [total]);

  // ═══════════ [Scene-Polish C] 히스토리 → 씬 점프 ═══════════
  /**
   * 로그 서수(ordinal)와 가장 가까운 씬으로 점프:
   * turnIndex ≤ ordinal 인 최대 씬 → 없으면 turnIndex ≥ ordinal 인 최소 씬 → 없으면 최신.
   * 점프 시 visible=true 복귀.
   */
  const goToTurn = useCallback((ordinal) => {
    const list = displayable;
    if (list.length === 0) return;
    const target = Number.isFinite(ordinal) || ordinal === Number.POSITIVE_INFINITY ? ordinal : Number.POSITIVE_INFINITY;
    let found = -1;
    for (let i = 0; i < list.length; i++) {
      const t = list[i].turnIndex;
      if (t != null && t <= target) found = i;
    }
    if (found === -1) {
      found = list.findIndex((s) => s.turnIndex != null && s.turnIndex >= target);
    }
    if (found === -1) found = list.length - 1;
    // 최신 씬이면 추적 모드(null) — 기존 viewIndex 계약과 정합
    setViewIndex(found >= list.length - 1 ? null : found);
    setVisible(true);
    setDismissReason(null);
  }, [displayable]);

  return {
    /** 완료 일러가 1장 이상 — 씬 일러가 주 비주얼로 상주 */
    active: total > 0,
    /** 씬 트랙 자체가 존재(생성 중 포함) — 첫 생성 중 인디케이터 노출용 */
    hasAnyScene: scenes.length > 0,
    /** 현재 표시할 일러 URL (홀드체인 적용: 최신 완료본 또는 열람 중 씬) */
    imageUrl: current?.imageUrl || null,
    /** 현재 표시 씬의 턴 번호 (있으면) */
    turnIndex: current?.turnIndex ?? null,
    /** 0-based 표시 인덱스 / 완료본 총 수 — "n / total" 인디케이터용 */
    index: effectiveIndex,
    total,
    canPrev,
    canNext,
    goPrev,
    goNext,
    goLatest,
    isViewingPast,
    /** [Scene-Polish B] 씬 일러 표시 여부 — false면 스탠딩 무대 + '씬 보기' 칩 */
    visible,
    show,
    hide,
    toggle,
    autoDismiss,
    /** 마지막 숨김 사유 — "MANUAL" | "EMOTION" | "LOCATION" | "STALE" | null */
    dismissReason,
    /** 감정 변화 신호 (화자 키, 감정 태그) — 페이지 감정 갱신 지점에서 호출 */
    notifyEmotion,
    /** 장소 전환 신호 — 페이지 장소 전환 핸들러에서 호출 */
    notifyLocationChange,
    /** [Scene-Polish D] 방 로그 총수 통보 — 재입장 복원 K-윈도우 판정 입력 (페이지 init에서 호출) */
    notifyLogTotal,
    /** [Scene-Polish C] 로그 ordinal 기준 씬 점프 (visible 복귀 포함) */
    goToTurn,
    /** [Scene-Polish C] 히스토리 마커용 완료 씬 목록 {id, turnIndex, imageUrl} */
    historyScenes: displayable,
    /** 마지막 씬이 PENDING/GENERATING — 직전 일러 홀드 위 스피너용 */
    generating,
    /** 마지막 씬이 FAILED */
    failed,
    register,
    /** [에픽 B] 수동 요청 — 성공 시 {ok:true}, 실패 시 {ok:false, error} */
    request,
    requesting,
    requestError,
    /** [리뷰픽스] 기능 가용성 — false면 FAB 미노출(백엔드 플래그 off/미배포) */
    featureEnabled: availability.featureEnabled,
    /** [리뷰픽스] 표기 비용 — 백엔드 illustration.scene.energy-cost의 단일 소스 */
    energyCost: availability.energyCost,
    /** [2026-08-07 씬당 1회] 현재 턴 수동 씬 소비 여부 — true면 FAB '이미 그렸어요' 비활성 */
    alreadyDrawn,
    /** [씬당 1회] 재요청 가능 여부 — FAB 활성 판정의 단일 소스 */
    canRequest: availability.featureEnabled && !alreadyDrawn,
    /** [씬당 1회] 새 대화 턴 신호 — 유저 전송 지점에서 호출(재요청 해제) */
    notifyNewTurn,
  };
}
