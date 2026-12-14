import { useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Zap, Lock, Unlock, Crown, CheckCircle, Sparkles,
  Coffee, CakeSlice, Wine, Moon, Key, Shield, Star, ArrowRight, ChevronRight
} from "lucide-react";
import api from "../api/axios";
import { sfx } from "../utils/sfx";
import { portOneBlockReason } from "../utils/portone";   // [C-2.j] 결제 초기화 게이트
import { Button, IconButton } from "../design/ui";
import { SPRING, STAGGER, TRANSITION } from "../design/motion";

/**
 * Lucid Store — 루시드 부띠끄
 *
 * [3 Tabs]
 * 1. 에너지  — 커피/디저트/애프터눈 티
 * 2. 시크릿 해금 — 24h 패스 / 영구 해금
 * 3. 루시드 패스 — Standard(14,900) / Premium(24,900)
 *
 * [Payment Flow]
 * 상품 선택 → POST /payments/ready → PortOne SDK → POST /payments/confirm
 */

const TABS = [
  { key: "energy", label: "에너지", icon: Zap },
  { key: "secret", label: "시크릿 해금", icon: Lock },
  { key: "pass", label: "루시드 패스", icon: Crown },
];

const ENERGY_PRODUCTS = [
  {
    type: "ENERGY_T1", name: "커피 한 잔", price: 1500, energy: 30,
    icon: Coffee, color: "amber",
    desc: "가벼운 한 모금으로 대화를 이어가세요",
    perUnit: "50원/에너지",
  },
  {
    type: "ENERGY_T2", name: "달콤한 디저트 세트", price: 4500, energy: 100,
    icon: CakeSlice, color: "pink",
    desc: "달콤한 간식과 함께하는 넉넉한 시간",
    perUnit: "45원/에너지",
  },
  {
    type: "ENERGY_T3", name: "프리미엄 애프터눈 티", price: 9900, energy: 250,
    icon: Wine, color: "purple", badge: "BEST",
    desc: "여유롭고 우아한 대화를 위한 최적의 선택",
    perUnit: "39.6원/에너지",
  },
];

const SECRET_PRODUCTS = [
  {
    type: "SECRET_PASS_24H", name: "시크릿 나이트 패스", price: 2900,
    icon: Moon, color: "indigo",
    desc: "모든 캐릭터의 시크릿 모드를\n24시간 동안 자유롭게 즐길 수 있습니다",
    tag: "단기 소모권",
  },
  {
    type: "SECRET_UNLOCK_PERMANENT", name: "캐릭터 시크릿 영구 해금", price: 14900,
    icon: Key, color: "amber",
    desc: "모든 캐릭터의 시크릿 모드를\n영구적으로 제한 없이 이용할 수 있습니다",
    tag: "영구 소유권",
  },
];

const PASS_PRODUCTS = [
  {
    type: "LUCID_PASS", name: "루시드 패스", price: 14900, adultOnly: false,
    color: "indigo", tier: "Standard",
    benefits: [
      "에너지 부스트 모드 무제한 (Pro 모델 대화)",
      "에너지 회복 속도 2배 (10분→5분)",
      "최대 에너지 보유량 증가 (30→100)",
      "My Persona 설정 해금 (나만의 캐릭터 설정)",
    ],
  },
  {
    type: "LUCID_MIDNIGHT_PASS", name: "루시드 미드나잇 패스", price: 24900, adultOnly: true,
    color: "rose", tier: "Premium",
    benefits: [
      "루시드 패스의 모든 혜택 포함",
      "모든 캐릭터 시크릿 모드 상시 개방",
      "프리미엄 전용 이벤트 (예정)",
    ],
  },
];

/**
 * [C-2.i 후속 · 적대적 리뷰] 상점 탭 키 정규화.
 *
 * 호출부마다 탭 키 어휘가 갈려 있었다 — 구 PaymentModal 시절의 `packages`,
 * 로비/극장 업셀의 `subscription`. LucidStore의 실제 탭은 `energy|secret|pass` 셋뿐이고
 * 본문 패널도 그 세 조건으로만 렌더되므로, 모르는 키가 들어오면 **탭 바만 있고 상품이
 * 하나도 없는 빈 상점**이 뜬다(무료 유저의 구독 업셀 CTA 2곳이 정확히 그랬다).
 * 호출부를 고치는 것과 별개로, 여기서 한 번 더 접어 두어야 같은 사고가 재발하지 않는다.
 */
const normalizeTab = (t) => {
  if (t === "secret") return "secret";
  if (t === "pass" || t === "packages" || t === "subscription") return "pass";
  return "energy";
};

const formatPrice = (n) => n.toLocaleString("ko-KR") + "원";

/* ── [로비 개편 R3] 공용 톤 — 표현만. 상품·가격·결제 흐름은 위 상수와 아래 핸들러 그대로다. ── */
// 카드 전체가 하나의 구매 버튼이다(종전 구조 유지). 강조(가장 알뜰한 상품·상위 구독)는 색을 바꾸지 않고 라벤더 테두리 하나로만.
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent";
const CARD_MOTION =
  "transition-[transform,border-color,background-color] duration-[var(--lc-dur-quick)] ease-[var(--lc-ease-out)] motion-reduce:transition-none";
const CARD_BASE = `relative w-full text-left rounded-lc-2 border hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 ${CARD_MOTION} ${FOCUS}`;
const CARD_PLAIN = "border-lc-line bg-lc-ink/40 hover:border-lc-line-strong hover:bg-lc-surface/60";
const CARD_EMPHASIS = "border-lc-accent bg-lc-surface hover:bg-lc-surface2";
const ICON_TILE = "w-10 h-10 flex-none rounded-lc-1 border border-lc-line bg-lc-surface2 flex items-center justify-center";
const PRICE = "text-lc-h2 text-lc-tx0 tabular-nums";

const LucidStore = ({
  isOpen,
  onClose,
  initialTab = "energy",
  userInfo,
  // [안건 8 확정] characters prop 폐기 — 대상 캐릭터 선택 UI를 없앴다(시크릿은 계정 단위 해금).
  //   호출부의 characters={...} 전달은 무해하므로 그대로 두되, 여기서는 받지 않는다.
  currentCharacterId = null,
  onPaymentComplete,
  onRequestAdultVerify,
}) => {
  const [activeTab, setActiveTab] = useState(normalizeTab(initialTab));
  const [selectedCharId, setSelectedCharId] = useState(currentCharacterId);
  const [status, setStatus] = useState("idle"); // idle | processing | success | error | pending
  const [errorMsg, setErrorMsg] = useState("");
  const [successProduct, setSuccessProduct] = useState(null);
  // [안건 4 · 적대적 리뷰 P1] 결제는 확정됐는데 지급이 지연된 주문 — '결제 실패'로 그리면 유저가 재구매해 이중 결제가 난다.
  //   impUid/merchantUid를 들고 있다가 '지급 다시 시도'가 같은 값으로 /confirm을 재호출한다(서버는 PAID_UNDELIVERED를
  //   보고 PortOne 재검증 없이 지급만 다시 한다). 이 상태에서는 상품 카드를 숨긴다.
  const [pendingOrder, setPendingOrder] = useState(null); // { product, impUid, merchantUid }
  const [retrying, setRetrying] = useState(false);

  const confirmAndSettle = useCallback(async (product, impUid, merchantUid) => {
    try {
      const confirm = await api.post("/payments/confirm", { impUid, merchantUid });
      if (confirm.data.status === "PAID") {
        setPendingOrder(null);
        setSuccessProduct(product);
        setStatus("success");
        setTimeout(() => {
          onPaymentComplete?.(confirm.data);
        }, 2500);
      } else {
        setStatus("error");
        setErrorMsg(confirm.data.message || "결제 검증에 실패했습니다.");
      }
    } catch (e) {
      if (e.response?.data?.errorCode === "PAYMENT_DELIVERY_PENDING") {
        setPendingOrder({ product, impUid, merchantUid });
        setErrorMsg(e.response.data.message || "결제는 완료됐고 지급이 지연되고 있어요.");
        setStatus("pending");
        return;
      }
      setStatus("error");
      setErrorMsg(e.response?.data?.message || "서버 검증 실패");
    }
  }, [onPaymentComplete]);

  const retryDelivery = useCallback(async () => {
    if (!pendingOrder || retrying) return;
    setRetrying(true);
    try {
      await confirmAndSettle(pendingOrder.product, pendingOrder.impUid, pendingOrder.merchantUid);
    } finally {
      // 레이트리밋(결제 검증 5초)을 고려한 쿨다운
      setTimeout(() => setRetrying(false), 5000);
    }
  }, [pendingOrder, retrying, confirmAndSettle]);
  // [안건 7(b) 확정 · decisions_confirmed §A #7] 시크릿 상품 노출 롤아웃 토글.
  //   서버 노브 `bm.secret-products-enabled`(기본 off)가 GET /users/secret-status의
  //   secretProductsEnabled로 내려온다. docs/18 §1-D D2가 'PG 심사에 시크릿을 완전 게이팅된
  //   상태로 제출'을 요구하는데, 상품 카드가 남아 있으면 그 주장과 화면이 어긋난다.
  //   ⚠ 이건 **UX일 뿐 게이트가 아니다** — 서버가 /payments/ready에서 독립적으로 400을 던진다(§2-4).
  //   기본값을 false로 두어 조회 실패 시 '노출하지 않는' 쪽으로 안전하게 닫힌다.
  const [secretProductsEnabled, setSecretProductsEnabled] = useState(false);

  // [aichat E-1.13b] 시크릿 탭 가시성 술어를 **한 곳에서만** 정의한다.
  //
  //   종전엔 조건이 두 갈래로 갈려 있었다 — 탭 렌더는
  //   `!!currentCharacterId && secretProductsEnabled`를 보는데, initialTab 폴백은
  //   `secretProductsEnabled`만 봤다. 그래서 **노브를 켜는 날**(SECRET_PRODUCTS_ENABLED=true)
  //   캐릭터 문맥이 없는 진입점(로비 · 극장 포털)에서 initialTab="secret"으로 열면
  //   탭 줄에는 시크릿이 없는데 본문만 시크릿으로 남는 깨진 화면이 됐다.
  //   지금은 노브가 꺼져 있어 도달하지 않지만, G-4(로비·극장 시크릿 개방)가
  //   정확히 그 진입점을 여는 결정이라 먼저 닫아 둔다.
  //
  //   ⚠ 이건 표시 정합일 뿐 구매 게이트가 아니다 — 서버가 독립적으로 막는다
  //   (`PaymentService`: `product.isSecretGated() && !secretModeService.isSecretProductsEnabled()`).
  const canShowSecretTab = (enabled) => !!currentCharacterId && enabled;

  useEffect(() => {
    if (isOpen) {
      sfx.wooshLight();
      // 캐릭터 문맥은 동기적으로 알 수 있으므로 그 절반은 왕복 없이 먼저 적용한다
      // (노브 절반은 /users/secret-status 응답을 기다려야 한다 — 아래 then).
      const wanted = normalizeTab(initialTab);
      setActiveTab(wanted === "secret" && !currentCharacterId ? "pass" : wanted);
      setStatus("idle");
      setErrorMsg("");
      if (currentCharacterId) setSelectedCharId(currentCharacterId);
      // [안건 7(b)] 열릴 때마다 서버 롤아웃 상태를 다시 읽는다 — env 토글이 재배포 없이 바뀔 수 있고,
      //   심사 통과 직후 캐시된 false로 상품이 계속 안 보이면 매출이 막힌다. 실패 시 false 유지(닫힘).
      api.get("/users/secret-status")
        .then((res) => {
          const on = !!res.data?.secretProductsEnabled;
          setSecretProductsEnabled(on);
          // 시크릿 탭이 숨겨진 상태에서 initialTab="secret"으로 열리면(상태창 업셀·SecretModeFlow 경로)
          // 탭은 없고 본문만 비는 화면이 된다. 가장 가까운 상위 상품 탭으로 떨어뜨린다.
          // ★ 탭 렌더와 **같은 술어**를 쓴다 — 종전엔 여기만 `on`을 봐서 캐릭터 문맥이 없는
          //   진입점에서 조건이 어긋났다(E-1.13b).
          if (!canShowSecretTab(on) && initialTab === "secret") setActiveTab("pass");
        })
        .catch(() => {
          setSecretProductsEnabled(false);
          if (initialTab === "secret") setActiveTab("pass");
        });
    }
  }, [isOpen, initialTab, currentCharacterId]);

  useEffect(() => {
    if (status === 'error') sfx.thud();
    else if (status === 'success') sfx.chime();
  }, [status]);

  /* ── Payment Flow ── */
  const handlePurchase = useCallback(async (product) => {
    setStatus("processing");
    setErrorMsg("");

    try {
      const payload = { productType: product.type };
      if (product.type === "SECRET_PASS_24H" || product.type === "SECRET_UNLOCK_PERMANENT") {
        if (!selectedCharId) {
          setStatus("error");
          setErrorMsg("캐릭터를 선택해주세요.");
          return;
        }
        payload.targetCharacterId = selectedCharId;
      }

      // [C-2.j · docs/19 §F] 결제 게이트를 주문 생성 **앞**으로 옮겼다.
      //   종전에는 /payments/ready로 PENDING 주문을 만든 뒤에야 window.IMP를 확인해서,
      //   SDK가 없으면 결제되지 않은 고아 주문만 쌓였다. 그리고 LucidStore는 IMP.init을
      //   한 번도 부르지 않아 실제로는 request_pay가 성립하지 않았다(초기화는 폐기 예정
      //   PaymentModal 안에만 있었다). 이제 초기화·가맹점 코드 확인이 여기서 끝난다.
      const blockReason = portOneBlockReason();
      if (blockReason) {
        setStatus("error");
        setErrorMsg(blockReason);
        return;
      }

      const { data: order } = await api.post("/payments/ready", payload);

      window.IMP.request_pay(
        {
          pg: "tosspayments",
          pay_method: "card",
          merchant_uid: order.merchantUid,
          name: order.productName,
          amount: order.amount,
          buyer_name: "Lucid User",
          // [적대적 리뷰 P0] 모바일은 팝업이 아니라 **전체 페이지 리다이렉트**다 —
          //   SPA가 언마운트되므로 아래 콜백이 실행되지 않고 /payments/confirm이 영영 안 불린다.
          //   이 값이 없으면 모바일 결제는 100% '돈은 빠지고 재화 미지급'으로 끝난다.
          m_redirect_url: `${window.location.origin}/payment/callback`,
        },
        async (res) => {
          if (res.success) {
            await confirmAndSettle(product, res.imp_uid, order.merchantUid);
          } else {
            setStatus("idle");
          }
        }
      );
    } catch (e) {
      setStatus("error");
      setErrorMsg(e.response?.data?.message || "결제 준비 실패");
    }
  }, [selectedCharId, confirmAndSettle]);

  if (!isOpen) return null;

  const energy = (userInfo?.freeEnergy ?? 0) + (userInfo?.paidEnergy ?? 0);

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center sm:px-6"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: TRANSITION.quick }}
      >
        {/* Backdrop */}
        <motion.div
          className="absolute inset-0 bg-lc-veil backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Modal — 모바일(<640px)은 아래에서 올라오는 시트, 데스크톱은 가운데 창 */}
        <motion.div
          className="relative z-10 flex w-full max-h-[90dvh] flex-col overflow-hidden rounded-t-lc-3 border border-lc-line-strong bg-gradient-to-b from-lc-sheet-top to-lc-sheet-bottom shadow-lc-modal sm:max-w-3xl sm:rounded-lc-3"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 14, transition: TRANSITION.sheetClose }}
          transition={SPRING.sheet}
        >
          {/* ─── Header ─── */}
          <div className="relative flex flex-none items-center gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
            <h2 className="flex min-w-0 items-center gap-2 text-lc-h2 tracking-tight text-lc-tx0">
              <Sparkles size={18} aria-hidden="true" className="flex-none text-lc-accent" />
              <span className="truncate">루시드 부띠끄</span>
            </h2>

            <div className="ml-auto flex flex-none items-center gap-2 sm:gap-3">
              <div className="inline-flex h-10 items-center gap-1.5 rounded-full border border-lc-warn/40 px-3.5 text-lc-warn">
                <Zap size={15} aria-hidden="true" fill="currentColor" />
                <span className="text-lc-ui font-extrabold tabular-nums">{energy}</span>
                <span className="text-lc-meta font-semibold">에너지</span>
              </div>
              <IconButton
                icon={X}
                label="닫기"
                tone="solid"
                onClick={() => { sfx.click(); onClose?.(); }}
              />
            </div>
          </div>

          {/* ─── Tabs ─── */}
          <div className="relative mt-3 flex-none px-4 sm:mt-4 sm:px-6">
            <div className="flex gap-1 border-b border-lc-line">
              {/* [안건 8 확정 (b)] 대상 캐릭터 문맥이 없는 진입점(극장 포털 등)에서는 시크릿 탭을 숨긴다.
                  서버가 지급 트래킹용으로 targetCharacterId를 요구하는데 극장에는 '현재 화자' 개념이 없어
                  탭을 열어 두면 구매가 복구 불가 에러로 끝난다(레지스터 E-1.13a). */}
              {/* [안건 7(b)] 시크릿 상품 롤아웃 토글이 off면 탭 자체를 숨긴다(PG 심사용 완전 게이팅). */}
              {TABS.filter((t) => t.key !== "secret" || canShowSecretTab(secretProductsEnabled)).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    onClick={() => { sfx.click(); setActiveTab(tab.key); setStatus("idle"); }}
                    className={`relative -mb-px flex min-h-lc-tap flex-1 items-center justify-center gap-2 px-2 text-lc-ui font-bold transition-colors sm:flex-none sm:px-4 ${FOCUS} ${
                      isActive ? "text-lc-tx0" : "text-lc-tx2 hover:text-lc-tx1"
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="store-tab-bg"
                        className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-lc-accent"
                        transition={TRANSITION.line}
                      />
                    )}
                    <span className="relative flex items-center gap-2">
                      <Icon size={16} aria-hidden="true" />
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ─── Content ─── (시트 안에서만 스크롤) */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-5 pb-[calc(20px+env(safe-area-inset-bottom))] sm:px-6 sm:pb-6 custom-scrollbar">

            {/* Processing / Success / Error overlays */}
            <AnimatePresence mode="wait">
              {status === "processing" && (
                <motion.div
                  key="processing"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center justify-center py-16"
                >
                  <div
                    aria-hidden="true"
                    className="w-12 h-12 rounded-full border-2 border-lc-accent/30 border-t-lc-accent animate-spin motion-reduce:animate-none"
                  />
                  <p role="status" className="text-lc-ui text-lc-tx0 mt-4">결제를 진행하고 있습니다...</p>
                  <p className="text-lc-meta text-lc-tx2 mt-1">결제창을 완료해주세요</p>
                </motion.div>
              )}

              {status === "success" && successProduct && (
                <motion.div
                  key="success"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center justify-center py-12"
                >
                  {/* Confetti particles (optimized) */}
                  <div className="absolute inset-0 overflow-hidden pointer-events-none">
                    {[...Array(12)].map((_, i) => (
                      <motion.div
                        key={i}
                        className={`absolute w-2 h-2 rounded-full ${
                          ["bg-lc-accent", "bg-lc-teal", "bg-lc-warn", "bg-lc-tx0"][i % 4]
                        }`}
                        style={{ willChange: "transform, opacity" }}
                        initial={{
                          x: "50%", y: "40%", opacity: 0, scale: 0,
                        }}
                        animate={{
                          x: `${15 + Math.random() * 70}%`,
                          y: `${Math.random() * 100}%`,
                          opacity: [0, 1, 0],
                          scale: [0, 1.5, 0],
                          rotate: Math.random() * 360,
                        }}
                        transition={{
                          duration: 1.5 + Math.random(),
                          delay: Math.random() * 0.5,
                        }}
                      />
                    ))}
                  </div>

                  <motion.div
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ ...SPRING.reward, delay: STAGGER.reward }}
                    className="w-20 h-20 rounded-full border border-lc-teal/40 bg-lc-teal/15 flex items-center justify-center mb-5"
                  >
                    <CheckCircle size={40} aria-hidden="true" className="text-lc-teal" />
                  </motion.div>
                  <motion.h3
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...TRANSITION.line, delay: STAGGER.reward * 2 }}
                    className="text-lc-h2 text-lc-tx0 mb-1"
                  >
                    결제 완료!
                  </motion.h3>
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ ...TRANSITION.line, delay: STAGGER.reward * 3 }}
                    className="text-lc-ui text-lc-tx1"
                  >
                    {successProduct.energy
                      ? `+${successProduct.energy} 에너지가 충전되었습니다`
                      : successProduct.name}
                  </motion.p>
                </motion.div>
              )}

              {status === "pending" && (
                <motion.div
                  key="pending"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center py-8"
                >
                  <div className="w-14 h-14 rounded-full border border-lc-warn/40 bg-lc-warn/10 flex items-center justify-center mb-3">
                    <CheckCircle size={28} aria-hidden="true" className="text-lc-warn" />
                  </div>
                  <p className="text-lc-name text-lc-warn mb-1">결제 완료 · 지급 대기</p>
                  <p className="text-lc-ui text-lc-tx1 text-center max-w-md">{errorMsg}</p>
                  <p className="text-lc-meta font-semibold text-lc-tx0 text-center mt-2">다시 결제하지 마세요 — 결제는 이미 완료됐어요.</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <Button
                      variant="primary"
                      onClick={retryDelivery}
                      disabled={retrying}
                      className="px-6"
                    >
                      {retrying ? "확인 중…" : "지급 다시 시도"}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={onClose}
                      className="px-6"
                    >
                      닫기
                    </Button>
                  </div>
                </motion.div>
              )}

              {status === "error" && (
                <motion.div
                  key="error"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center py-8"
                >
                  <div className="w-14 h-14 rounded-full border border-lc-danger/40 bg-lc-danger/10 flex items-center justify-center mb-3">
                    <X size={28} aria-hidden="true" className="text-lc-danger" />
                  </div>
                  <p className="text-lc-name text-lc-danger mb-1">결제 실패</p>
                  <p className="text-lc-ui text-lc-tx1 text-center max-w-md">{errorMsg}</p>
                  <Button
                    variant="secondary"
                    onClick={() => setStatus("idle")}
                    className="mt-5 px-6"
                  >
                    돌아가기
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ═══ ENERGY TAB ═══ */}
            {status === "idle" && activeTab === "energy" && (
              <motion.div
                key="energy"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                {ENERGY_PRODUCTS.map((p) => {
                  const Icon = p.icon;

                  const CardContent = (
                    <button
                      onClick={() => { sfx.click(); handlePurchase(p); }}
                      className={`${CARD_BASE} h-full p-4 flex flex-col justify-between ${p.badge ? CARD_EMPHASIS : CARD_PLAIN}`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div className={ICON_TILE}>
                            <Icon size={20} aria-hidden="true" className={p.badge ? "text-lc-accent" : "text-lc-tx1"} />
                          </div>
                          {p.badge && (
                            <span className="inline-flex h-6 items-center rounded-full bg-lc-accent px-2.5 text-lc-meta font-extrabold text-lc-accent-ink whitespace-nowrap">
                              가장 알뜰해요
                            </span>
                          )}
                        </div>
                        <h4 className="text-lc-name text-lc-tx0 mb-1">{p.name}</h4>
                        <p className="text-lc-meta text-lc-tx1 mb-4">{p.desc}</p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-1.5 text-lc-warn">
                            <Zap size={15} aria-hidden="true" fill="currentColor" />
                            <span className="text-lc-chip tabular-nums">+{p.energy}</span>
                          </div>
                          <span className="text-lc-meta text-lc-tx2">{p.perUnit}</span>
                        </div>
                        <span className={`block ${PRICE}`}>{formatPrice(p.price)}</span>
                      </div>
                    </button>
                  );

                  return <div key={p.type}>{CardContent}</div>;
                })}
              </motion.div>
            )}

            {/* ═══ SECRET TAB ═══ */}
            {/* [aichat E-1.13b] 본문에도 같은 술어를 건다 — 탭 필터만으로는 부족하다.
                activeTab이 "secret"으로 남는 경로가 하나라도 생기면(초기값·비동기 폴백 경합)
                탭 없이 본문만 뜨는 화면이 재현되기 때문이다. 대조군: PASS 탭은
                `PASS_PRODUCTS.filter((p) => !p.adultOnly || secretProductsEnabled)`로 이미 본문을 거른다. */}
            {status === "idle" && activeTab === "secret" && canShowSecretTab(secretProductsEnabled) && (
              <motion.div
                key="secret"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-5"
              >
                {/* [안건 8 확정 · docs/19_assets/decisions_confirmed.md §A #8] 대상 캐릭터 선택 UI 제거.
                    시크릿 접근 판정은 서버에서 **user-global**이다(SecretModeService.canAccessSecretMode —
                    영구해금 1건이면 전 캐릭터에 적용). 그런데 이 셀렉터가 캐릭터별 상품인 것처럼 오표시해
                    ① V2에서는 characters=[]라 셀렉터가 안 뜨는데 currentCharacterId 폴백으로 구매가 성립해
                       '첫 히로인에 조용히 귀속'되고 ② 극장 포털에서는 characters={[]} + currentCharacterId
                       미전달이라 "캐릭터를 선택해주세요"로 구매 자체가 막혔다.
                    targetCharacterId는 서버가 **지급 트래킹용**으로 계속 요구하므로 전송은 유지하되
                    (현재 화자 자동 첨부), 유저에게 고르게 하지 않는다. */}
                {/* Adult verification status banner */}
                {!userInfo?.isAdultVerified ? (
                  <button
                    onClick={() => { sfx.click(); onRequestAdultVerify?.(); }}
                    className={`w-full min-h-lc-tap flex items-center gap-3 px-4 py-3 rounded-lc-1 border border-lc-line bg-lc-surface/60 hover:border-lc-line-strong hover:bg-lc-surface2 transition-colors group ${FOCUS}`}
                  >
                    <Shield size={18} aria-hidden="true" className="text-lc-warn flex-shrink-0" />
                    <span className="text-lc-ui text-lc-tx0 text-left flex-1">성인 인증을 완료하면 시크릿 상품을 구매할 수 있습니다.</span>
                    <span className="text-lc-chip text-lc-accent whitespace-nowrap">
                      인증하기 →
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2 px-4 py-2.5 rounded-lc-1 border border-lc-line bg-lc-surface/60">
                    <CheckCircle size={16} aria-hidden="true" className="text-lc-teal flex-shrink-0" />
                    <span className="text-lc-meta text-lc-tx1">성인 인증 완료</span>
                  </div>
                )}

                {/* Product cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SECRET_PRODUCTS.map((p) => {
                    const Icon = p.icon;
                    const isPermanent = p.type === "SECRET_UNLOCK_PERMANENT";
                    const isVerified = !!userInfo?.isAdultVerified;
                    return (
                      <button
                        key={p.type}
                        onClick={() => {
                          sfx.click();
                          if (!isVerified) {
                            onRequestAdultVerify?.();
                          } else {
                            handlePurchase(p);
                          }
                        }}
                        className={`${CARD_BASE} p-5 group ${CARD_PLAIN}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span className={`text-lc-meta font-bold ${isPermanent ? "text-lc-accent" : "text-lc-tx1"}`}>
                            {p.tag}
                          </span>
                          {/* 미인증 시 잠금 뱃지 */}
                          {!isVerified && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-lc-line px-2.5 py-0.5 text-lc-meta text-lc-tx1">
                              <Lock size={12} aria-hidden="true" />
                              인증 필요
                            </span>
                          )}
                        </div>

                        <div className={`${ICON_TILE} mb-3`}>
                          <Icon size={20} aria-hidden="true" className="text-lc-accent" />
                        </div>

                        <h4 className="text-lc-name text-lc-tx0 mb-1.5">{p.name}</h4>
                        <p className="text-lc-meta text-lc-tx1 whitespace-pre-line mb-5">{p.desc}</p>

                        <div className="flex items-end justify-between gap-3">
                          <span className={PRICE}>{formatPrice(p.price)}</span>
                          <span className="flex items-center gap-1 text-lc-chip text-lc-accent whitespace-nowrap">
                            {isVerified ? "구매하기" : "인증 후 구매"} <ArrowRight size={14} aria-hidden="true" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {/* ═══ PASS TAB ═══ */}
            {status === "idle" && activeTab === "pass" && (
              <motion.div
                key="pass"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-5"
              >
                {/* [안건 7(b)] 미드나잇 패스(성인 전용 구독)도 같은 토글에 묶는다 — 종원 확정 (b).
                    시크릿 콘텐츠 진입만 가리고 상품 카드를 남기면 심사자가 상품 설명에서
                    '성인 콘텐츠 포함 구독'을 보게 되어 '완전 게이팅' 주장과 어긋난다. */}
                {PASS_PRODUCTS.filter((p) => !p.adultOnly || secretProductsEnabled).map((p) => {
                  const isPremium = p.type === "LUCID_MIDNIGHT_PASS";
                  const isCurrentTier = userInfo?.subscriptionTier === p.type;
                  const needsAdult = p.adultOnly && !userInfo?.isAdultVerified;
                  // [적대적 리뷰 P2] 상위 구독 활성 중 하위 카드 — 서버가 400으로 거부한다(잔여 기간 소각 방지). 카드도 잠근다.
                  const isDowngrade = userInfo?.subscriptionTier === "LUCID_MIDNIGHT_PASS" && p.type === "LUCID_PASS";

                  const PassCard = (
                    <button
                      onClick={() => {
                        if (isCurrentTier || isDowngrade) return;
                        sfx.click();
                        if (needsAdult) { onRequestAdultVerify?.(); return; }
                        handlePurchase(p);
                      }}
                      className={`${CARD_BASE} p-5 sm:p-6 ${isPremium ? CARD_EMPHASIS : CARD_PLAIN} ${
                        isCurrentTier ? "ring-2 ring-lc-teal/60" : ""
                      }`}
                    >
                      {(isCurrentTier || isDowngrade) && (
                        <div className="mb-3 flex">
                          {isCurrentTier && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-lc-teal/40 bg-lc-teal/10 px-3 py-0.5 text-lc-meta font-bold text-lc-teal">
                              <CheckCircle size={14} aria-hidden="true" /> 구독 중
                            </span>
                          )}
                          {isDowngrade && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-lc-line px-3 py-0.5 text-lc-meta font-bold text-lc-tx1">
                              <Lock size={14} aria-hidden="true" /> 미드나잇 만료 후 변경 가능
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-3 mb-4">
                        <div className={ICON_TILE}>
                          {isPremium ? <Crown size={20} aria-hidden="true" className="text-lc-accent" /> : <Star size={20} aria-hidden="true" className="text-lc-accent" />}
                        </div>
                        <h4 className="text-lc-card text-lc-tx0">{p.name}</h4>
                      </div>

                      <ul className="space-y-2 mb-5">
                        {p.benefits.map((b, i) => (
                          <li key={i} className="flex items-start gap-2.5 text-lc-ui text-lc-tx1">
                            <CheckCircle size={16} aria-hidden="true" className="mt-0.5 flex-shrink-0 text-lc-teal" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>

                      {p.adultOnly && (
                        <div className={`flex items-center gap-1.5 mb-4 text-lc-meta font-semibold ${
                          needsAdult ? "text-lc-warn" : "text-lc-teal"
                        }`}>
                          {needsAdult ? <Lock size={14} aria-hidden="true" /> : <CheckCircle size={14} aria-hidden="true" />}
                          {needsAdult ? "성인 인증 필요" : "성인 인증 완료"}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-baseline gap-1">
                          <span className={PRICE}>{formatPrice(p.price)}</span>
                          <span className="text-lc-meta text-lc-tx2">/월</span>
                        </div>
                        {!isCurrentTier && (
                          <span className="inline-flex min-h-lc-tap items-center gap-1 rounded-lc-1 bg-lc-accent px-5 text-lc-ui font-bold text-lc-accent-ink">
                            {needsAdult ? "인증 후 구독" : "구독하기"} <ChevronRight size={16} aria-hidden="true" />
                          </span>
                        )}
                      </div>
                    </button>
                  );

                  return <div key={p.type}>{PassCard}</div>;
                })}

                <p className="text-center text-lc-meta text-lc-tx2 mt-2">
                  구독은 결제일로부터 30일간 유효합니다
                </p>
              </motion.div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default LucidStore;