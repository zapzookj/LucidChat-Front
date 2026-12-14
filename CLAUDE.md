# LucidChat-Front — 작업 지침

## UI/UX 작업 원칙 (2026-08-14 로비 재설계에서 확립 — 종원 승인)

이 원칙은 화면(UI)을 만들거나 고치는 모든 작업에 적용된다. 재설계 1차 반려의 원인이
"지시·와이어프레임의 수동적 이행"이었고, 아래 방식으로 전환한 뒤 결과물이 승인됐다.

1. **역할**: 시니어 UX/UI 디자이너로 행동한다. 최대 퀄리티가 목표다. 기존 스펙·와이어프레임·
   지시보다 나은 안이 있으면 **근거와 함께 제안하고 구현한다**. 수동적 이행 금지.
2. **와이어프레임·레퍼런스는 구조 힌트일 뿐 시각 스펙이 아니다.** 그대로 옮기지 않는다.
3. **디자인 아티팩트 먼저**: 화면 신규·개편은 인터랙티브 HTML 목업 제작 → 종원 컨펌 → 구현.
   텍스트 설명만으로 디자인을 추천하지 않는다(목업 없이 추천했다 번복한 전례 있음).
4. **디자인 크리틱 필수**: 목업과 구현 각각에 다관점 검수(초심자 이해도 / 시각 시스템·토큰 /
   한국어 카피 / 반응형·상태·접근성)를 돌려 확정 결함을 수정한다.
5. **항상 설계할 것**: 디자인 토큰(타입 스케일·간격 리듬·대비 규칙) · 로딩/빈/오류 상태 ·
   게스트/멤버 분기 · 데스크톱+모바일 양쪽(데스크톱 제1 캔버스) · 콘텐츠 가변성(긴 이름·0개·
   부분 실패) · 한국어 카피(조사 와/과 처리 = `src/utils/josa.js`, 어미 톤 통일, 기능어 1순위 +
   감성 1겹).

## 로비(블록 A) 정본

- 디자인 정본: `aichat` 저장소 `docs/15_assets/lobby_redesign_mockup.html` — 토큰·카피·상태
  매트릭스·브레이크포인트·구현 계약이 화면 '설계 문서'에 있다. 구현과 어긋나면 목업이 정본.
- 탭 4(기능형 확정): 홈 `/` · 스토리 `/story` · 스튜디오 `/studio` · 보관함 `/archive`.
- 게스트 게이트: 탐색 전부 열림, **행동 시점에만** 로그인 시트(GuestLoginGate). 버튼에
  자물쇠·비활성 표시 금지. 보관함·스튜디오 탭은 게스트 클릭 시 시트.
- 보존 로직(수정 금지 주의): `src/utils/postLogin.js` 딥링크 복원 전 체계,
  ChatPage/ChatPageV2 인트로 페이드 게이트, 사운드 정책(BGM 옵트인 · 호버/클릭 SFX 금지 ·
  결정적 순간만 `sfx.chime`).

## 공용 디자인 토큰 (2026-12-14 — 채팅 무대의 값을 화면 전체의 기준으로)

- **단일 출처: `src/design/tokens.js`** (색·글자·모서리·그림자·유리 면·모션 숫자). 정본 문서: `aichat` 저장소 `docs/71`.
- 쓰는 이름은 `lc-*` — 색 `bg-lc-surface`·`text-lc-tx1`·`border-lc-line`, 글자 `text-lc-ui`, 모서리 `rounded-lc-2`,
  그림자 `shadow-lc-pop`, 유리 면 `bg-lc-glass backdrop-blur-lc`, 터치 `min-h-lc-tap`. CSS에서는 `var(--lc-*)`.
- 채팅 무대의 `stage-*`·`st-*`는 **같은 객체를 가리키는 옛 이름**이다. 무대 파일에서는 그대로 두고, 새 화면에는 쓰지 않는다.
- 모션은 `src/design/motion.js`(전이 묶음·`riseIn`·`pressable`·`useLcMotion`). 기본 부품은 `src/design/ui.js`.
- 토큰 이름을 지을 때: **그림자·글자 이름이 색 이름과 겹치면 안 된다**(`shadow-lc-thought`가 그림자 색 규칙까지 만든 적이 있다).
  `tokens.js` 주석에 클래스 이름을 그대로 적지 않는다(Tailwind가 주워 빌드에 넣는다).
- 로비의 `lobby.*`·`lb-*`·`aurora-*`는 개편 전 로비의 것이다. 새 코드에 쓰지 않는다.

## 채팅 무대 정본 (2026-12-10 착수 — 종원 승인)

- 설계·결정 정본: `aichat` 저장소 `docs/70_Chat_Stage_Redesign_2026-12-10.md`(구현 계획은 M절),
  화면 정본은 `docs/70_assets/chat_stage_mockup_r2.html`, 결정은 `docs/19_assets/decisions_confirmed.md` O절.
- 토큰: `stage.*` 색 · `st-*` 글자 크기 · `z-st-*` 층 순서(tailwind.config.js). 12px 미만 글자 금지, 터치 44px.
- 기본 부품은 `src/components/stage/ui`(Button · IconButton · Chip · Notice · JobCard · Overlay)만 쓴다.
- **모션 값은 `src/components/stage/motion.js`만 쓴다.** 길이·이징·스프링 숫자를 컴포넌트에 직접 적지 않는다.
  아래 "framer-motion은 절제" 항목은 로비 규약이다. 채팅 무대는 종원 지시("게임답게 다소 화려하고 풍성하게")로
  방향이 다르고, 자리별 모션은 `docs/70_assets/transition_matrix.md`의 후보 A를 따른다.
- 미리보기: `/__design/stage`(DEV 전용).

## 스타일 규약

- Tailwind 단일 체계(tailwind.config.js의 `lobby.*` 색·`lb-*` 타입 토큰 사용). 인라인 style은
  그라데이션 등 토큰화 불가 값에만.
- framer-motion은 절제: 탭 전환 enter-only 1회, 카드 호버 변형 정도. 이중 페이드 금지.
  - **새 로비(`src/pages/lobby2`, `?lobby=1`)에는 이 항목이 적용되지 않는다** — 2026-12-14 종원 확정(aichat `docs/19_assets/decisions_confirmed.md` P-5: "로비 모션을 무대 수준으로 올린다"). 새 로비는 등장·눌림·전환에 `src/design/motion.js` 값을 쓴다. 숫자를 컴포넌트에 직접 적지 않는 규칙과 "이중 페이드 금지"는 그대로다.
  - 새 로비의 그림은 전부 `src/design/LcImage.jsx`로 그린다(다 받은 뒤에만 나타난다 — 위에서부터 그려지는 모습을 보이지 않는다). 주소는 `src/design/image.js`의 `imageSrc()`로 고른다.
- 모든 클릭 요소는 button 또는 href 있는 a(div+onClick 금지). 동적 Tailwind 클래스 합성 금지
  (JIT — 전체 클래스 문자열만).
