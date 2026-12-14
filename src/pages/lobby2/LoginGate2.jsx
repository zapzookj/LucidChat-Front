import { useRef } from "react";
import { motion as Motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { savePendingAction } from "../../utils/postLogin";
import useOverlayFocus from "../../components/mobile/useOverlayFocus";
import { Button, IconButton } from "../../design/ui";
import { SPRING, TRANSITION } from "../../design/motion";

/**
 * [로비 개편 R3] 로그인 안내 창 — 게스트가 '행동'을 시도했을 때 뜬다.
 * 계약은 종전 GuestLoginGate 그대로: gate = { action, title?, message?, hero?, bullets? }.
 * 저장한 action은 로그인 뒤 postLogin이 되살린다. 바뀐 것은 면·단추뿐이다.
 */
export default function LoginGate2({ gate, onClose }) {
  const navigate = useNavigate();
  const dialogRef = useRef(null);
  useOverlayFocus(Boolean(gate), dialogRef, onClose);
  if (!gate) return null;

  const title = gate.title || "로그인이 필요해요";
  const message = gate.message || "캐릭터와 대화하려면 로그인이 필요해요. 로그인하면 바로 이어서 시작돼요.";
  const handleLogin = () => {
    if (gate.action) savePendingAction(gate.action);
    navigate("/login");
  };

  return (
    <Motion.div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:px-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: TRANSITION.quick }}>
      <div className="absolute inset-0 bg-lc-veil backdrop-blur-sm" onClick={onClose} />
      <Motion.div
        ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="lobby-gate-title" aria-describedby="lobby-gate-message" tabIndex={-1}
        className="relative z-10 max-h-[calc(100dvh-24px)] w-full overflow-y-auto rounded-t-lc-3 border border-lc-line-strong bg-gradient-to-b from-lc-sheet-top to-lc-sheet-bottom shadow-lc-modal outline-none sm:max-w-[420px] sm:rounded-lc-3"
        initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16, transition: TRANSITION.sheetClose }}
        transition={SPRING.sheet}
      >
        <IconButton icon={X} label="닫기" onClick={onClose} className="!absolute right-3 top-3 z-10" />
        {gate.hero ? (
          <div aria-hidden="true">{gate.hero}</div>
        ) : (
          <div className="px-6 pt-7 sm:px-7">
            <span className="grid h-14 w-14 place-items-center rounded-lc-2 border border-lc-line-strong bg-lc-surface2/70 text-lc-accent" aria-hidden="true">
              <Sparkles size={24} strokeWidth={1.6} />
            </span>
          </div>
        )}
        <div className="px-6 pb-[calc(22px+env(safe-area-inset-bottom))] pt-5 sm:px-7 sm:pb-7">
          <h3 id="lobby-gate-title" className="break-keep text-[21px] font-extrabold leading-snug tracking-tight text-lc-tx0">{title}</h3>
          <p id="lobby-gate-message" className="mt-2 break-keep text-lc-ui leading-[1.75] text-lc-tx1">{message}</p>
          {gate.bullets?.length > 0 && (
            <ul className="mt-3 space-y-1 text-lc-chip font-normal text-lc-tx1">
              {gate.bullets.map((b) => (
                <li key={b} className="flex gap-1.5"><span className="text-lc-accent" aria-hidden="true">✦</span>{b}</li>
              ))}
            </ul>
          )}
          <Button variant="primary" block className="mt-5 min-h-[52px] text-[15.5px]" onClick={handleLogin}>
            로그인하고 계속하기 <ArrowRight size={17} aria-hidden="true" />
          </Button>
          <Button variant="ghost" block className="mt-1.5" onClick={onClose}>조금 더 둘러볼게요</Button>
        </div>
      </Motion.div>
    </Motion.div>
  );
}
