import { Component } from "react";

/**
 * [채팅 무대 1단계] 화면 조각(지연 로딩)을 받지 못했을 때의 안전망.
 *
 * 배포 직후 옛 파일 이름을 찾거나 네트워크가 끊기면 import()가 실패한다. 경계가 없으면
 * 앱 전체가 빈 화면이 된다. 여기서 받아 "다시 불러오기"를 보여 준다.
 */
export default class RouteErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error("[route] 화면을 불러오지 못했습니다", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="fixed inset-0 grid place-items-center bg-lobby-bg px-6 text-center">
        <div>
          <p className="text-lb-card font-semibold text-lobby-tx0">화면을 불러오지 못했어요</p>
          <p className="mt-1 text-lb-meta text-lobby-tx1">연결이 잠시 끊겼거나 새 버전이 올라왔을 수 있어요.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 min-h-[44px] rounded-xl bg-lobby-accent px-5 font-semibold text-[#231d38]"
          >
            다시 불러오기
          </button>
        </div>
      </div>
    );
  }
}
