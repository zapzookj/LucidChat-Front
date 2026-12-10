/**
 * [채팅 무대 3단계] 스위치 — 켜짐/꺼짐. 줄 전체가 아니라 이 버튼이 role="switch"다.
 * label은 필수(화면 읽기용 이름). 눌리는 영역은 44px 높이를 지킨다.
 */
export default function Switch({ checked, onChange, label, disabled = false, tone = "accent" }) {
  const on = tone === "danger" ? "bg-stage-danger" : "bg-stage-accent";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={
        "relative flex-none inline-flex items-center min-h-st-tap px-0.5 " +
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent rounded-full " +
        "disabled:opacity-40 disabled:cursor-not-allowed"
      }
    >
      <span className={`block w-[46px] h-[28px] rounded-full transition-colors duration-150 ${checked ? on : "bg-white/15"}`}>
        <span
          className={`block w-[22px] h-[22px] mt-[3px] rounded-full shadow transition-transform duration-150 ${checked ? "translate-x-[21px] bg-stage-accent-ink" : "translate-x-[3px] bg-stage-tx0"}`}
        />
      </span>
    </button>
  );
}
