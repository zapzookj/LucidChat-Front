import { useCallback, useEffect, useId, useState } from "react";
import { Award, ChevronRight, Gem, Heart, Image as ImageIcon, LifeBuoy, Lock, LogOut, MessageSquare, Music, RotateCcw, User, Volume2, AudioLines } from "lucide-react";
import { Button, Overlay, Switch } from "../ui";
import BoostToggle from "../../BoostToggle";
import SupportPanel from "../../SupportPanel";
import { fetchUnreadCount } from "../../../api/SupportApi";

/**
 * [채팅 무대 3단계] 메뉴 — 모바일은 바텀 시트, 데스크톱은 오른쪽 패널.
 *
 * 종전에 흩어져 있던 것을 한곳에 모은다: 우상단 아이콘 7개, 모바일 ⋯ 시트, 영어 설정 패널.
 * 이 컴포넌트는 상태를 갖지 않는다 — 페이지의 기존 상태·핸들러를 그대로 받아 부른다.
 * 넘기지 않은 항목은 그리지 않는다(스토리 방에는 프로필 입구가 아직 없다 등).
 * 정본: aichat docs/70 M-4 3단계 · 목업 menuPanel()
 *
 * Props
 *   open, onClose
 *   nav         { onProfile, onRelation, relationValue, relationTitle, relationHint, onHistory, onGallery, onAchievements, characterName }
 *   voice       보이스 훅 값(mode.available/enabled/energyCost, toggle, busy, volume, setVolume)
 *   bgm         { playing, onToggle, volume, onVolume }
 *   boost       { on, isSubscriber, onToggle, onOpenStore }
 *   store       { energy, freeEnergy, paidEnergy, onOpen(tab) } — free/paid가 오면 내역을 한 줄로 보인다
 *   secret      { active, onToggle }
 *   account     { nickname, onNickname, onSave, saving, locked, callName, persona, personaEmpty, personaNote, onRefreshPersona, refreshing }
 *   (도움말 · 문의는 늘 들어간다 — 읽지 않은 답변 수를 함께 보인다)
 *   footer      { onLogout, onRestart }  onRestart가 있으면 "이야기 다시 시작"을 보인다
 */
const CARD = "rounded-st-2 border border-stage-line bg-stage-ink/35 px-3";
const HEAD = "px-1 pt-4 pb-1.5 text-st-meta font-semibold text-stage-tx2";

function Row({ icon: Icon, title, hint, value, onClick, first = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "flex items-center gap-3 w-full min-h-[56px] py-2 text-left rounded-st-1 " +
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent hover:bg-white/[0.04] active:bg-white/[0.07] " +
        (first ? "" : "border-t border-stage-line")
      }
    >
      <Icon size={19} strokeWidth={1.8} aria-hidden="true" className="flex-none text-stage-tx1" />
      <span className="flex-1 min-w-0">
        <b className="block text-[15px] font-bold text-stage-tx0">{title}</b>
        {hint ? <small className="block text-st-meta text-stage-tx2">{hint}</small> : null}
      </span>
      {value ? <span className="flex-none text-[13px] text-stage-tx1">{value}</span> : null}
      <ChevronRight size={15} aria-hidden="true" className="flex-none text-stage-tx2" />
    </button>
  );
}

function ToggleRow({ icon: Icon, title, hint, checked, onChange, disabled, tone, first = false }) {
  return (
    <div className={`flex items-center gap-3 min-h-[56px] py-2 ${first ? "" : "border-t border-stage-line"}`}>
      <Icon size={19} strokeWidth={1.8} aria-hidden="true" className="flex-none text-stage-tx1" />
      <span className="flex-1 min-w-0">
        <b className="block text-[15px] font-bold text-stage-tx0">{title}</b>
        {hint ? <small className="block text-st-meta text-stage-tx2">{hint}</small> : null}
      </span>
      <Switch checked={checked} onChange={onChange} disabled={disabled} tone={tone} label={title} />
    </div>
  );
}

function VolumeRow({ label, value, onChange }) {
  const id = useId();
  const pct = Math.round((value ?? 0) * 100);
  return (
    <div className="flex items-center gap-3 min-h-st-tap pb-2 pl-[31px]">
      <label htmlFor={id} className="flex-none whitespace-nowrap text-st-meta text-stage-tx1">{label}</label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        value={pct}
        onChange={(e) => onChange?.(Number(e.target.value) / 100)}
        className="flex-1 min-w-0 h-11 accent-[#d2c3fa]"
      />
      <span className="flex-none w-[3em] text-right text-st-meta tabular-nums text-stage-tx1">{pct}%</span>
    </div>
  );
}

export default function MenuSheet({ open, onClose, nav = {}, voice, bgm, boost, store, secret, account, footer = {}, forceMode }) {
  const nickId = useId();
  // 도움말 창은 시트 밖에 둔다 — 시트는 transform으로 움직여서 그 안의 fixed 창은 자리가 틀어진다.
  const [helpOpen, setHelpOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const poll = useCallback(async () => {
    try { setUnread(await fetchUnreadCount()); } catch { /* 비로그인·네트워크 오류는 무시 */ }
  }, []);
  useEffect(() => {
    const first = setTimeout(poll, 0);
    const t = setInterval(poll, 60000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [poll]);
  const go = (fn) => () => { onClose?.(); fn?.(); };
  const navRows = [
    nav.onProfile && { icon: User, title: "캐릭터 프로필", hint: nav.characterName ? `${nav.characterName}에 대해` : "어떤 사람인지", onClick: go(nav.onProfile) },
    nav.onRelation && { icon: Heart, title: nav.relationTitle || "관계 보기", hint: nav.relationHint || "지금 우리 사이", value: nav.relationValue, onClick: go(nav.onRelation) },
    nav.onHistory && { icon: MessageSquare, title: "지난 대화", hint: "이전 대사 다시 읽기", onClick: go(nav.onHistory) },
    nav.onGallery && { icon: ImageIcon, title: "그림 보관함", hint: "그린 그림 모아 보기", onClick: go(nav.onGallery) },
    nav.onAchievements && { icon: Award, title: "업적", hint: "모은 업적과 숨은 이야기", onClick: go(nav.onAchievements) },
    { icon: LifeBuoy, title: "도움말 · 문의", hint: "궁금한 점과 답변 알림", value: unread > 0 ? `새 알림 ${unread > 9 ? "9+" : unread}` : undefined, onClick: go(() => setHelpOpen(true)) },
  ].filter(Boolean);
  const voiceOn = !!voice?.mode?.available;

  return (
    <>
    <SupportPanel open={helpOpen} onClose={() => { setHelpOpen(false); poll(); }} onSeen={poll} initialTab={unread > 0 ? "notify" : "qna"} />
    <Overlay
      open={open}
      onClose={onClose}
      title="메뉴"
      side="right"
      forceMode={forceMode}
      footer={
        footer.onRestart || footer.onLogout ? (
          <div className="flex gap-2">
            {footer.onRestart ? <Button block icon={RotateCcw} onClick={go(footer.onRestart)}>이야기 다시 시작</Button> : null}
            {footer.onLogout ? <Button block variant="ghost" icon={LogOut} onClick={footer.onLogout}>로그아웃</Button> : null}
          </div>
        ) : null
      }
    >
      {navRows.length ? (
        <Overlay.Item className={CARD}>
          {navRows.map((r, i) => <Row key={r.title} {...r} first={i === 0} />)}
        </Overlay.Item>
      ) : null}

      {voice || bgm ? <Overlay.Item>
        <h3 className={HEAD}>소리</h3>
        <div className={CARD}>
          {voiceOn ? (
              <ToggleRow
                first
                icon={AudioLines}
                title="목소리 자동 재생"
                hint={`대사마다 에너지 ${voice.mode.energyCost}를 더 써요`}
                checked={!!voice.mode.enabled}
                disabled={voice.busy}
                onChange={() => voice.toggle()}
              />
          ) : null}
          {voice ? <VolumeRow label="목소리 음량" value={voice.volume} onChange={voice.setVolume} /> : null}
          {bgm ? (
            <>
              <ToggleRow first={!voice} icon={bgm.playing ? Music : Volume2} title="배경 음악" hint="목소리가 나오는 동안은 잠시 작아져요" checked={!!bgm.playing} onChange={() => bgm.onToggle?.()} />
              <VolumeRow label="음악 음량" value={bgm.volume} onChange={bgm.onVolume} />
            </>
          ) : null}
        </div>
      </Overlay.Item> : null}

      {boost || store ? (
        <Overlay.Item>
          <h3 className={HEAD}>에너지</h3>
          {store ? (
            <div className={CARD}>
              <Row first icon={Gem} title="상점" hint="에너지 충전 · 구독" value={store.energy != null ? `에너지 ${store.energy}` : undefined} onClick={go(() => store.onOpen?.("energy"))} />
              {store.freeEnergy != null ? (
                <div className="pb-3 pt-1" data-stage="energy-detail">
                  {store.freeEnergyMax ? (
                    <div aria-hidden="true" className="flex h-1.5 overflow-hidden rounded-full bg-white/10">
                      <i className="block bg-stage-warn" style={{ width: `${Math.min(100, (store.freeEnergy / store.freeEnergyMax) * 100)}%` }} />
                    </div>
                  ) : null}
                  <p className="mt-1.5 text-st-meta text-stage-tx1 tabular-nums">
                    자연 에너지 <b className="text-stage-tx0">{store.freeEnergy}{store.freeEnergyMax ? ` / ${store.freeEnergyMax}` : ""}</b>
                    {" · "}충전 에너지 <b className="text-stage-tx0">{store.paidEnergy || 0}</b>
                  </p>
                  <p className="mt-0.5 text-st-meta text-stage-tx2">자연 에너지부터 쓰고, 다 쓰면 충전 에너지를 써요.</p>
                </div>
              ) : null}
            </div>
          ) : null}
          {boost ? (
            <div className="mt-2">
              <BoostToggle boostMode={boost.on} isSubscriber={boost.isSubscriber} onToggle={boost.onToggle} onOpenStore={go(boost.onOpenStore)} />
            </div>
          ) : null}
        </Overlay.Item>
      ) : null}

      {secret ? (
        <Overlay.Item>
          <h3 className={HEAD}>시크릿</h3>
          <div className={CARD}>
            <ToggleRow
              first
              icon={Lock}
              tone="danger"
              title="시크릿 모드"
              hint={secret.active ? "대화의 수위 제한이 풀려 있어요" : "대화의 수위 제한을 풀어요 · 성인 인증과 해금권이 필요해요"}
              checked={!!secret.active}
              onChange={() => secret.onToggle?.()}
            />
          </div>
        </Overlay.Item>
      ) : null}

      {account ? (
        <Overlay.Item>
          <h3 className={HEAD}>내 정보</h3>
          <div className={`${CARD} py-3 space-y-3`}>
            <div>
              {account.locked
                ? <p className="mb-1 text-st-meta text-stage-tx1">이 이야기에서 쓰는 이름</p>
                : <label htmlFor={nickId} className="block mb-1 text-st-meta text-stage-tx1">계정 닉네임 (로비에 보이는 이름)</label>}
              {account.locked ? (
                <p className="min-h-st-tap flex items-center justify-between gap-2 px-3 rounded-st-1 border border-stage-line bg-white/[0.03] text-st-ui text-stage-tx0">
                  <span className="truncate">{account.nickname || "(이름 없음)"}</span>
                  <span className="flex-none text-st-meta text-stage-warn">진행 중에는 바꿀 수 없어요</span>
                </p>
              ) : (
                <div className="flex gap-2">
                  <input
                    id={nickId}
                    type="text"
                    value={account.nickname ?? ""}
                    maxLength={20}
                    onChange={(e) => account.onNickname?.(e.target.value.slice(0, 20))}
                    placeholder="닉네임을 입력하세요"
                    className="flex-1 min-w-0 min-h-st-tap px-3 rounded-st-1 border border-stage-line bg-white/[0.04] text-st-ui text-stage-tx0 placeholder:text-stage-tx2 outline-none focus:border-stage-accent"
                  />
                  <span aria-hidden="true" className={`self-center flex-none text-st-meta tabular-nums ${(account.nickname ?? "").length >= 20 ? "text-stage-danger" : "text-stage-tx2"}`}>{(account.nickname ?? "").length}/20</span>
                  <Button variant="primary" onClick={account.onSave} disabled={account.saving}>{account.saving ? "저장 중…" : "저장"}</Button>
                </div>
              )}
            </div>
            <div>
              <p className="mb-1 text-st-meta text-stage-tx1">{account.locked ? "이 이야기의 내 페르소나" : "이 대화의 내 페르소나"}</p>
              {account.callName ? (
                <p className="mb-1.5 text-st-meta text-stage-tx2">캐릭터가 부르는 이름 · <span className="font-semibold text-stage-tx0">{account.callName}</span></p>
              ) : null}
              <div tabIndex={0} className="max-h-32 overflow-y-auto custom-scrollbar px-3 py-2.5 rounded-st-1 border border-stage-line bg-white/[0.03] text-st-ui leading-relaxed whitespace-pre-wrap text-stage-tx1">
                {account.persona || account.personaEmpty}
              </div>
              {account.onRefreshPersona ? (
                <Button block className="mt-2" onClick={account.onRefreshPersona} disabled={account.refreshing}>
                  {account.refreshing ? "적용 중…" : "지금 프로필 적용"}
                </Button>
              ) : null}
              {account.personaNote ? <p className="mt-1.5 text-st-meta text-stage-tx2">{account.personaNote}</p> : null}
            </div>
          </div>
        </Overlay.Item>
      ) : null}
    </Overlay>
    </>
  );
}
