import { FONT } from "../../../design/tokens";
import { useEffect, useState } from "react";
import { ChevronRight, Heart, User } from "lucide-react";
import { Button, Notice, Overlay } from "../ui";
import { fetchCharacterProfile } from "../../../api/ProfileApi";
import { DIFFICULTY_META } from "../../../utils/difficultyMeta";

/**
 * [채팅 무대 5단계] 캐릭터 프로필 패널 — 운영 CharacterProfileView(variant="panel")의 무대판.
 *
 * 정본: aichat docs/70 (M-12), 목업 chat_stage_mockup_r2.html profPanel
 * 보여 주는 값은 운영과 같은 프로필 조회(`fetchCharacterProfile`) 그대로다. 비어 있는 칸은 "기록 없음".
 * 달라진 것
 *  - 불러오지 못하면 1.8초 뒤 저절로 닫히던 것 → 안내 카드와 "다시 시도" 버튼.
 *  - 영어 표지("PROFILE") 없음, 글자 크기 9~11px → 12.5px 이상.
 *  - 순서: 그림 → 꼬리표 → 한마디 → 기록 → 외형 · 복장(접힘). "지금 우리 사이 보기"로 관계 보기에 건너간다.
 *  - 아래 "대화로 돌아가기" 버튼은 없앴다(닫기와 같은 일).
 *
 * 로비 · 스튜디오가 쓰는 다른 모양(immersive · card · dossier)은 건드리지 않는다.
 */
const SERIF = { fontFamily: FONT.serif };
const FAIL = "잠시 뒤에 다시 시도해 주세요.";

function Rec({ label, value }) {
  return (
    <div className="flex gap-3 py-2.5 border-b border-stage-line last:border-b-0">
      <dt className="flex-none w-[84px] text-st-meta text-stage-tx1 pt-px">{label}</dt>
      <dd className={`min-w-0 flex-1 break-words text-st-ui ${value ? "font-semibold text-stage-tx0" : "text-stage-tx2"}`}>{value || "기록 없음"}</dd>
    </div>
  );
}

export default function ProfilePanel({ open, onClose, characterId, onOpenRelation, side = "left", forceMode, preset = null }) {
  // preset: 미리보기에서 서버 없이 그릴 때 넣는 프로필 값.
  const [st, setSt] = useState({ id: null, profile: null, error: null });
  const [tryN, setTryN] = useState(0);

  useEffect(() => {
    if (!open || preset || characterId == null) return undefined;
    let cancelled = false;
    fetchCharacterProfile(characterId)
      .then((data) => {
        if (cancelled) return;
        setSt(data ? { id: characterId, profile: data, error: null } : { id: characterId, profile: null, error: FAIL });
      })
      .catch((e) => {
        if (cancelled) return;
        // 이미 받아 둔 프로필이 있으면 다시 열 때의 실패로 지우지 않는다.
        setSt((p) => (p.id === characterId && p.profile ? p : { id: characterId, profile: null, error: e?.response?.data?.message || FAIL }));
      });
    return () => { cancelled = true; };
  }, [open, characterId, tryN, preset]);

  const mine = st.id === characterId;
  const profile = preset || (mine ? st.profile : null);
  const error = preset ? null : mine ? st.error : null;
  const loading = !profile && !error;
  // 실패한 채 닫았다가 다시 열면 지난 실패 카드가 아니라 새로 불러온다.
  if (!open && st.error) setSt({ id: null, profile: null, error: null });

  const retry = () => {
    setSt({ id: null, profile: null, error: null });
    setTryN((n) => n + 1);
  };

  const img = profile?.defaultImageUrl || profile?.thumbnailUrl;
  const ageRole = profile ? [profile.age != null ? `${profile.age}세` : null, profile.role].filter(Boolean).join(" · ") : "";
  const diff = profile ? DIFFICULTY_META[profile.difficulty] : null;
  const quote = profile?.profileQuote || profile?.introTeaser;
  const tags = profile?.moodTags || [];

  return (
    <Overlay open={open} onClose={onClose} title="프로필" side={side} forceMode={forceMode}>
      {loading ? (
        <div role="status" aria-label="프로필을 불러오는 중" className="space-y-3 animate-pulse motion-reduce:animate-none">
          <div className="h-48 rounded-st-2 bg-white/[0.06]" />
          <div className="h-5 w-2/3 rounded bg-white/[0.06]" />
          <div className="h-24 rounded-st-2 bg-white/[0.06]" />
        </div>
      ) : null}

      {error ? (
        <Notice tone="error" title="프로필을 불러오지 못했어요" actions={<Button onClick={retry}>다시 시도</Button>}>
          {error}
        </Notice>
      ) : null}

      {profile ? (
        <>
          <Overlay.Item>
            <div className="relative h-52 overflow-hidden rounded-st-2 border border-stage-line bg-stage-surface">
              {img ? (
                <img src={img} alt="" draggable={false} className="w-full h-full object-cover object-top" />
              ) : (
                <div className="w-full h-full grid place-items-center text-stage-tx2"><User size={40} aria-hidden="true" /></div>
              )}
              <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent via-45% to-[rgba(18,21,36,0.94)]" />
              <div className="absolute inset-x-0 bottom-0 px-3.5 pb-3">
                <b className="block text-[21px] leading-tight font-extrabold text-stage-tx0">{profile.name}</b>
                {ageRole ? <span className="block mt-0.5 text-st-meta text-stage-tx1">{ageRole}</span> : null}
              </div>
            </div>
          </Overlay.Item>

          {diff || tags.length > 0 || profile.worldName ? (
            <Overlay.Item className="mt-3">
              <ul className="flex flex-wrap gap-1.5" aria-label="특징">
                {diff ? (
                  <li className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-st-meta font-bold ${diff.badgeCls}`}>
                    공략 {diff.label} <span aria-hidden="true">{diff.stars}</span>
                  </li>
                ) : null}
                {tags.map((t) => (
                  <li key={t} className="rounded-full border border-stage-warn/35 bg-stage-warn/10 px-2.5 py-1 text-st-meta font-bold text-stage-warn">{t}</li>
                ))}
                {profile.worldName ? (
                  <li className="rounded-full border border-stage-accent/35 bg-stage-accent/10 px-2.5 py-1 text-st-meta font-bold text-stage-accent">
                    <span aria-hidden="true">🌙 </span>{profile.worldName}
                  </li>
                ) : null}
              </ul>
            </Overlay.Item>
          ) : null}

          {quote ? (
            <Overlay.Item className="mt-4">
              <blockquote className="border-l-2 border-stage-warn/70 pl-3 text-[15px] italic leading-[1.7] text-stage-tx0" style={SERIF}>{quote}</blockquote>
            </Overlay.Item>
          ) : null}

          <Overlay.Item className="mt-4">
            <h3 className="px-1 mb-2 text-st-chip text-stage-tx1">기록</h3>
            <dl className="rounded-st-2 border border-stage-line bg-white/[0.03] px-3.5">
              <Rec label="키" value={profile.height} />
              <Rec label="좋아하는 것" value={profile.likes} />
              <Rec label="싫어하는 것" value={profile.dislikes} />
              <Rec label="취미" value={profile.hobby} />
            </dl>
            {profile.ugc && profile.creatorNickname ? <p className="mt-2 px-1 text-st-meta text-stage-tx2">만든 사람 · {profile.creatorNickname}</p> : null}
          </Overlay.Item>

          {profile.appearance || profile.clothing ? (
            <Overlay.Item className="mt-3">
              <details className="group rounded-st-2 border border-stage-line bg-white/[0.03] px-3.5">
                <summary className="flex items-center min-h-st-tap cursor-pointer list-none text-st-chip text-stage-tx1 [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">외형 · 복장 자세히 보기</span>
                  <ChevronRight size={16} aria-hidden="true" className="transition-transform group-open:rotate-90" />
                </summary>
                <div className="pb-3.5 space-y-3">
                  {profile.appearance ? (
                    <div>
                      <b className="block mb-1 text-st-meta text-stage-tx1">외형</b>
                      <p className="whitespace-pre-line text-st-ui leading-[1.7] text-stage-tx1">{profile.appearance}</p>
                    </div>
                  ) : null}
                  {profile.clothing ? (
                    <div>
                      <b className="block mb-1 text-st-meta text-stage-tx1">복장</b>
                      <p className="whitespace-pre-line text-st-ui leading-[1.7] text-stage-tx1">{profile.clothing}</p>
                    </div>
                  ) : null}
                </div>
              </details>
            </Overlay.Item>
          ) : null}

          {onOpenRelation ? (
            <Overlay.Item className="mt-4">
              <button
                type="button"
                onClick={onOpenRelation}
                className="w-full min-h-st-tap flex items-center gap-2.5 rounded-st-2 border border-stage-line bg-white/[0.03] px-3.5 text-st-ui font-bold text-stage-tx0 transition-colors hover:bg-white/[0.07] focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent"
              >
                <Heart size={17} aria-hidden="true" className="text-stage-tx1" />
                <span className="flex-1 text-left">지금 우리 사이 보기</span>
                <ChevronRight size={17} aria-hidden="true" className="text-stage-tx2" />
              </button>
            </Overlay.Item>
          ) : null}
        </>
      ) : null}
    </Overlay>
  );
}
