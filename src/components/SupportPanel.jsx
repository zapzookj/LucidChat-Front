import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, LifeBuoy, HelpCircle, MessageSquarePlus, Inbox, Bell,
  Search, ChevronDown, ChevronLeft, Send, MessageCircle, Bug, Lightbulb, HelpCircle as HelpIcon, Sparkles,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { sfx } from "../utils/sfx";
import {
  fetchFaq, createTicket, fetchMyTickets, fetchTicket, replyTicket,
  fetchNotifications, markAllNotificationsRead,
} from "../api/SupportApi";
import { TRANSITION } from "../design/motion";

// [로비 개편 R3] 새 로비 말씨 — 먹색 면·가는 테두리·강조색 하나·단색 주 버튼 (lc-* 토큰, 정본 aichat docs/71)
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent";
const FIELD = "w-full rounded-lc-1 border border-lc-line bg-lc-ink/40 text-lc-ui text-lc-tx0 placeholder:text-lc-tx2 outline-none focus:border-lc-accent transition-colors";
const CARD = "rounded-lc-1 border border-lc-line bg-lc-surface/50";
const LABEL = "mb-2 block text-lc-meta font-bold text-lc-tx1";
const MUTED = "py-10 text-center text-lc-ui text-lc-tx2";

/**
 * 도움말 / 문의 통합 창구 (Phase 6).
 *
 * 기존 LucidStore/SettingsModal 과 동일한 모달 디자인 언어(그라디언트 셸 · layoutId 탭 · sfx)로
 * 앱 분위기를 맞춘다. 3탭: QnA(FAQ) / 문의하기 / 내 문의(답변 확인).
 */

const TABS = [
  { key: "notify", label: "알림", icon: Bell },
  { key: "qna", label: "QnA", icon: HelpCircle },
  { key: "inquiry", label: "문의하기", icon: MessageSquarePlus },
  { key: "mine", label: "내 문의", icon: Inbox },
];

const INQUIRY_TYPES = [
  { key: "INQUIRY", label: "문의", icon: MessageCircle },
  { key: "FEEDBACK", label: "피드백", icon: Lightbulb },
  { key: "BUG", label: "버그 신고", icon: Bug },
];

const TICKET_STATUS = {
  OPEN: { label: "접수", cls: "bg-lc-warn/15 text-lc-warn" },
  IN_PROGRESS: { label: "처리 중", cls: "bg-lc-teal/15 text-lc-teal" },
  RESOLVED: { label: "완료", cls: "bg-emerald-500/15 text-emerald-300" },
};
const TICKET_TYPE = { INQUIRY: "문의", FEEDBACK: "피드백", BUG: "버그" };

const StatusChip = ({ status }) => {
  const s = TICKET_STATUS[status] || { label: status, cls: "bg-white/5 text-lc-tx1" };
  return <span className={`flex-none whitespace-nowrap px-2 py-0.5 rounded-full text-[12px] font-semibold ${s.cls}`}>{s.label}</span>;
};

// ─────────────────────────────────────────────
//  QnA (FAQ) 탭
// ─────────────────────────────────────────────
function QnaTab({ onAskHelper }) {
  const [faq, setFaq] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    fetchFaq().then(setFaq).catch(() => setFaq([])).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return faq;
    return faq.filter(
      (f) => f.question.toLowerCase().includes(q) || f.answer.toLowerCase().includes(q) || f.category.toLowerCase().includes(q)
    );
  }, [faq, query]);

  const grouped = useMemo(() => {
    const map = new Map();
    filtered.forEach((f) => {
      if (!map.has(f.category)) map.set(f.category, []);
      map.get(f.category).push(f);
    });
    return [...map.entries()];
  }, [filtered]);

  return (
    <div>
      {/* [docs/69 D-4 공존+연결] 반대 방향 연결 — 로비에서만(도우미가 켜져 있을 때) 보인다 */}
      {onAskHelper && (
        <button
          onClick={onAskHelper}
          className={`w-full mb-3 min-h-lc-tap flex items-center justify-between gap-2 px-4 py-2.5 rounded-lc-1 border border-lc-line-strong bg-lc-surface/60 hover:bg-lc-surface2 text-left transition-colors ${FOCUS}`}
        >
          <span className="text-lc-ui text-lc-tx1">찾는 답이 없나요?</span>
          <span className="flex items-center gap-1.5 text-lc-chip text-lc-accent">
            <Sparkles size={14} aria-hidden="true" />노아에게 물어보기
          </span>
        </button>
      )}
      <div className="relative mb-4">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lc-tx2" size={16} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="궁금한 점을 검색하세요"
          className={`${FIELD} min-h-lc-tap pl-10 pr-3 py-2.5`}
        />
      </div>

      {loading ? (
        <div className={MUTED}>불러오는 중…</div>
      ) : grouped.length === 0 ? (
        <div className={MUTED}>검색 결과가 없습니다.</div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([category, items]) => (
            <div key={category}>
              <div className="mb-2 text-lc-meta font-bold tracking-wide text-lc-tx2">{category}</div>
              <div className="space-y-1.5">
                {items.map((f) => {
                  const isOpen = openId === f.id;
                  return (
                    <div key={f.id} className={`${CARD} overflow-hidden`}>
                      <button
                        onClick={() => { sfx.click(); setOpenId(isOpen ? null : f.id); }}
                        className="w-full min-h-lc-tap flex items-center justify-between gap-3 px-4 py-3 text-left rounded-lc-1 hover:bg-white/[0.03] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-lc-accent"
                      >
                        <span className="text-lc-ui text-lc-tx0">{f.question}</span>
                        <ChevronDown
                          size={16}
                          className={`text-lc-tx2 flex-shrink-0 transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={TRANSITION.quick}
                          >
                            <div className="px-4 pb-4 pt-0.5 text-lc-ui text-lc-tx1 leading-relaxed whitespace-pre-wrap">
                              {f.answer}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
//  문의하기 탭
// ─────────────────────────────────────────────
/**
 * draft — [docs/69 S5] 도우미가 적어 둔 초안 { body, subject?, type?, hint? } | null.
 * 채운 채로 열고, 유저가 고쳐서 **직접** 보낸다(도우미가 대신 접수하지 않는다).
 */
function InquiryTab({ onSubmitted, draft = null }) {
  const [type, setType] = useState(draft?.type || "INQUIRY");
  const [subject, setSubject] = useState(draft?.subject || "");
  const [body, setBody] = useState(draft?.body || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!subject.trim() || !body.trim()) return;
    setBusy(true); setError("");
    try {
      await createTicket({ type, subject: subject.trim(), body: body.trim() });
      sfx.chime();
      setSubject(""); setBody(""); setType("INQUIRY");
      onSubmitted?.();
    } catch (e) {
      sfx.thud();
      setError(e.response?.data?.message || "제출에 실패했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label className={LABEL}>유형</label>
        <div className="flex gap-2">
          {INQUIRY_TYPES.map((t) => {
            const Icon = t.icon;
            const active = type === t.key;
            return (
              <button
                key={t.key}
                onClick={() => { sfx.click(); setType(t.key); }}
                className={`flex-1 min-h-lc-tap flex items-center justify-center gap-1.5 px-1 rounded-lc-1 border text-lc-ui font-bold transition-colors ${FOCUS} ${
                  active
                    ? "border-transparent bg-lc-accent text-lc-accent-ink"
                    : "border-lc-line bg-transparent text-lc-tx1 hover:text-lc-tx0 hover:bg-lc-surface/60"
                }`}
              >
                <Icon size={15} className="flex-none" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className={LABEL}>제목</label>
        <input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          maxLength={200}
          placeholder="한 줄로 요약해주세요"
          className={`${FIELD} min-h-lc-tap px-3.5 py-2.5`}
        />
      </div>

      <div>
        <label className={LABEL}>내용</label>
        {draft?.body && (
          <span className="inline-flex items-center gap-1 mb-2 px-2 py-0.5 rounded-md border border-lc-accent/40 text-[12px] text-lc-accent">
            <Sparkles size={12} aria-hidden="true" />노아가 적어 둔 초안 — 고쳐서 보내세요
          </span>
        )}
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={6}
          placeholder="자세한 내용을 알려주시면 더 빠르게 도와드릴 수 있어요."
          className={`${FIELD} px-3.5 py-3 resize-none`}
        />
        {draft?.hint && (
          <p className="mt-1.5 text-lc-meta text-lc-tx2">결제 일시·주문번호를 적어 주시면 더 빨리 확인할 수 있어요.</p>
        )}
      </div>

      {error && <div className="text-lc-ui text-lc-danger">{error}</div>}

      <p className="text-lc-meta text-lc-tx2 leading-relaxed">
        원활한 응대를 위해 계정 정보(에너지·구독·인증 상태)가 함께 전달됩니다.
        답변은 <span className="text-lc-tx1">내 문의</span> 탭과 알림으로 확인할 수 있어요.
      </p>

      <button
        onClick={submit}
        disabled={busy || !subject.trim() || !body.trim()}
        className={`w-full min-h-lc-tap py-3 rounded-lc-1 bg-lc-accent text-lc-accent-ink font-bold text-lc-ui transition-colors enabled:hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed ${FOCUS}`}
      >
        {busy ? "제출 중…" : "문의 보내기"}
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────
//  내 문의 탭 (목록 + 상세/스레드)
// ─────────────────────────────────────────────
function MineTab() {
  const [tickets, setTickets] = useState(null);
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(async () => {
    try { setTickets(await fetchMyTickets()); } catch { setTickets([]); }
  }, []);

  useEffect(() => { loadList(); }, [loadList]);

  const openTicket = async (id) => {
    sfx.pageTurn();
    try { setSelected(await fetchTicket(id)); } catch { /* ignore */ }
  };

  const sendReply = async () => {
    if (!reply.trim()) return;
    setBusy(true);
    try {
      const updated = await replyTicket(selected.id, reply.trim());
      setSelected(updated);
      setReply("");
      loadList();
    } catch { sfx.thud(); } finally { setBusy(false); }
  };

  // ── 상세 ──
  if (selected) {
    return (
      <div>
        <button
          onClick={() => { sfx.click(); setSelected(null); loadList(); }}
          className={`-ml-1.5 mb-2 min-h-lc-tap inline-flex items-center gap-1.5 rounded-lc-1 px-1.5 text-lc-ui text-lc-tx1 hover:text-lc-tx0 transition-colors ${FOCUS}`}
        >
          <ChevronLeft size={16} /> 목록
        </button>

        <div className={`${CARD} p-4 mb-3`}>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[12px] px-2 py-0.5 rounded bg-white/5 text-lc-tx1">{TICKET_TYPE[selected.type] || selected.type}</span>
            <StatusChip status={selected.status} />
          </div>
          <h4 className="text-lc-name text-lc-tx0 mb-2">{selected.subject}</h4>
          <p className="text-lc-ui text-lc-tx1 whitespace-pre-wrap">{selected.body}</p>
        </div>

        {/* 스레드 */}
        <div className="space-y-2 mb-3">
          {selected.replies?.map((r) => (
            <div
              key={r.id}
              className={`rounded-lc-1 border p-3 ${
                r.authorType === "ADMIN"
                  ? "border-lc-accent/30 bg-lc-accent/[0.07] ml-5"
                  : "border-lc-line bg-lc-surface/40 mr-5"
              }`}
            >
              <div className="text-lc-meta text-lc-tx2 mb-1">
                {r.authorType === "ADMIN" ? "운영팀" : "나"} · {r.createdAt?.replace("T", " ").slice(5, 16)}
              </div>
              <p className="text-lc-ui text-lc-tx0 whitespace-pre-wrap">{r.body}</p>
            </div>
          ))}
        </div>

        {selected.status !== "RESOLVED" && (
          <div className="flex gap-2">
            <input
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendReply()}
              placeholder="답변에 이어서 문의하기"
              className={`${FIELD} flex-1 min-w-0 min-h-lc-tap px-3.5 py-2.5`}
            />
            <button
              onClick={sendReply}
              disabled={busy || !reply.trim()}
              className={`min-w-lc-tap min-h-lc-tap grid place-items-center px-4 rounded-lc-1 bg-lc-accent text-lc-accent-ink enabled:hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${FOCUS}`}
            >
              <Send size={16} />
            </button>
          </div>
        )}
      </div>
    );
  }

  // ── 목록 ──
  return (
    <div>
      {tickets === null ? (
        <div className={MUTED}>불러오는 중…</div>
      ) : tickets.length === 0 ? (
        <div className="flex flex-col items-center text-center py-12">
          <span className="mb-3 grid h-14 w-14 place-items-center rounded-lc-2 border border-lc-line bg-lc-surface2/70 text-lc-tx2" aria-hidden="true">
            <Inbox size={26} strokeWidth={1.7} />
          </span>
          <p className="text-lc-ui text-lc-tx1">아직 문의 내역이 없어요.</p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {tickets.map((t) => (
            <button
              key={t.id}
              onClick={() => openTicket(t.id)}
              className={`w-full text-left ${CARD} hover:bg-lc-surface2/70 px-4 py-3 transition-colors ${FOCUS}`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-lc-ui text-lc-tx0 truncate">{t.subject}</span>
                <StatusChip status={t.status} />
              </div>
              <div className="text-lc-meta text-lc-tx2">
                {TICKET_TYPE[t.type] || t.type} · {t.updatedAt?.replace("T", " ").slice(0, 16)}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
//  알림 탭 (인앱 알림 목록 + 딥링크)
// ─────────────────────────────────────────────
function NotificationsTab({ onClose, onGoTickets, onSeen }) {
  const [items, setItems] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    let alive = true;
    fetchNotifications(0, 30)
      .then((page) => {
        if (!alive) return;
        setItems(page?.content ?? []);
        // 목록을 본 시점에 읽음 처리 → 도움말 배지 클리어. 미읽음 하이라이트는 이 스냅샷 기준 유지.
        markAllNotificationsRead().then(() => onSeen?.()).catch(() => {});
      })
      .catch(() => { if (alive) setItems([]); });
    return () => { alive = false; };
  }, [onSeen]);

  const clickableTypes = ["TICKET", "UGC_CHARACTER", "UGC_WORLD"];
  const handleClick = (n) => {
    if (!clickableTypes.includes(n.linkType)) return;
    sfx.click();
    if (n.linkType === "TICKET") { onGoTickets?.(); return; }
    onClose?.();
    if (n.linkType === "UGC_CHARACTER") navigate("/studio");
    else if (n.linkType === "UGC_WORLD") navigate("/studio/world");
  };

  if (items === null) {
    return <div className={MUTED}>불러오는 중…</div>;
  }
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center text-center py-12">
        <span className="mb-3 grid h-14 w-14 place-items-center rounded-lc-2 border border-lc-line bg-lc-surface2/70 text-lc-tx2" aria-hidden="true">
          <Bell size={26} strokeWidth={1.7} />
        </span>
        <p className="text-lc-ui text-lc-tx1">새로운 알림이 없어요.</p>
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      {items.map((n) => {
        const clickable = clickableTypes.includes(n.linkType);
        return (
          <button
            key={n.id}
            onClick={() => handleClick(n)}
            className={`w-full text-left rounded-lc-1 border px-4 py-3 transition-colors ${FOCUS} ${
              n.read ? "border-lc-line bg-lc-surface/40" : "border-lc-accent/30 bg-lc-accent/[0.06]"
            } ${clickable ? "hover:bg-lc-surface2/70 cursor-pointer" : "cursor-default"}`}
          >
            <div className="flex items-center gap-2 mb-1">
              {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-lc-danger flex-shrink-0" />}
              <span className="text-lc-ui text-lc-tx0 font-semibold truncate">{n.title}</span>
            </div>
            {n.body && (
              <p className="text-lc-ui text-lc-tx1 leading-relaxed whitespace-pre-wrap">{n.body}</p>
            )}
            <div className="text-lc-meta text-lc-tx2 mt-1">
              {n.createdAt?.replace("T", " ").slice(0, 16)}
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────
//  Panel Shell
// ─────────────────────────────────────────────
/**
 * initialDraft — [docs/69] 도우미 문의 초안 { body, subject?, type?, hint? } | null. initialTab과 같이
 *   **열리는 순간에만** 적용하고, 제출되면 비운다(다시 문의하기 탭으로 와도 같은 초안이 재주입되지 않게).
 * onAskHelper  — [docs/69 D-4] 있으면 QnA 탭 상단에 "노아에게 물어보기" 링크. 누르면 이 패널을 닫고 호출.
 */
export default function SupportPanel({ open, onClose, onSeen, initialTab = "qna", initialDraft = null, onAskHelper = null }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [draft, setDraft] = useState(null);
  const wasOpenRef = useRef(false);

  /**
   * [aichat E-1.14] initialTab은 **열리는 순간에만** 적용한다.
   *
   * 종전엔 deps에 initialTab이 있어서, 열린 채로 그 값이 바뀌면 탭이 유저 손에서 튕겼다.
   * 그리고 실제로 바뀐다 — 호출부가 `initialTab={unread > 0 ? "notify" : "qna"}`인데
   * 알림 탭이 열리면서 읽음 처리를 하면 unread가 0이 되어 initialTab이 "qna"로 변한다.
   * 즉 **알림을 보려고 열면 알림을 읽자마자 QnA로 쫓겨나는** 자기파괴 루프였다.
   */
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      sfx.wooshLight();
      setActiveTab(initialTab);
      setDraft(initialDraft);
    }
    wasOpenRef.current = open;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[200] flex items-center justify-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.div className="absolute inset-0 bg-lc-veil backdrop-blur-sm" onClick={onClose} />

        <motion.div
          className="relative z-10 w-[95vw] max-w-xl max-h-[88vh] overflow-hidden rounded-lc-3 border border-lc-line-strong bg-gradient-to-b from-lc-sheet-top to-lc-sheet-bottom shadow-lc-modal flex flex-col"
          initial={{ scale: 0.92, y: 30, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          exit={{ scale: 0.92, y: 30, opacity: 0 }}
          transition={TRANSITION.sheetOpen}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 pt-5 pb-3 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lc-1 border border-lc-line bg-lc-surface2 flex items-center justify-center text-lc-accent">
                <LifeBuoy size={19} />
              </div>
              <div>
                <h2 className="text-lc-title text-lc-tx0 tracking-tight">도움말 · 문의</h2>
                <p className="text-lc-meta text-lc-tx2 tracking-[0.12em] uppercase">Help &amp; Support</p>
              </div>
            </div>
            <button
              onClick={() => { sfx.click(); onClose?.(); }}
              className={`w-11 h-11 flex-none grid place-items-center rounded-full border border-lc-line-strong bg-lc-surface text-lc-tx0 hover:bg-lc-surface2 transition-colors ${FOCUS}`}
            >
              <X size={18} />
            </button>
          </div>

          {/* Tabs */}
          <div className="px-5 mb-4 sm:px-6">
            <div className="flex gap-1 bg-lc-ink/40 rounded-lc-1 p-1 border border-lc-line">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    onClick={() => { sfx.click(); setActiveTab(tab.key); }}
                    className={`relative flex-1 min-w-0 min-h-lc-tap flex items-center justify-center gap-1.5 px-1 rounded-[9px] text-lc-chip transition-colors ${FOCUS} ${
                      isActive ? "text-lc-tx0" : "text-lc-tx1 hover:text-lc-tx0"
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="support-tab-bg"
                        className="absolute inset-0 bg-lc-surface2 rounded-[9px] border border-lc-line-strong"
                        transition={{ type: "spring", stiffness: 400, damping: 30 }}
                      />
                    )}
                    <span className="relative flex items-center gap-1.5 whitespace-nowrap">
                      <Icon size={15} className="hidden flex-none sm:block" />
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Content */}
          <div className="px-5 pb-6 overflow-y-auto custom-scrollbar sm:px-6">
            {activeTab === "notify" && (
              <NotificationsTab
                onClose={onClose}
                onGoTickets={() => setActiveTab("mine")}
                onSeen={onSeen}
              />
            )}
            {activeTab === "qna" && (
              <QnaTab onAskHelper={onAskHelper ? () => { onClose?.(); onAskHelper(); } : null} />
            )}
            {activeTab === "inquiry" && (
              // key: 초안은 열린 직후 이펙트에서 들어오므로, 들어오는 순간 탭을 새로 띄워 useState 초기값에 싣는다
              <InquiryTab key={draft?.body || "blank"} draft={draft} onSubmitted={() => { setDraft(null); setActiveTab("mine"); }} />
            )}
            {activeTab === "mine" && <MineTab />}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
