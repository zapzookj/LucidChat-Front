import { useNavigate } from "react-router-dom";
import { Gamepad2 } from "lucide-react";
import { Container, PageHead, EmptyState } from "./lobby2Ui";

/**
 * [로비 개편 R3] 플레이그라운드 탭 자리 — 지금은 "준비 중" 화면뿐이다. (결정 P-4)
 *
 * 스테이지 카드 목록을 여기에 잇는 것은 플레이그라운드 세션의 몫이다(src/components/playground).
 * 이을 때: 아래 EmptyState 자리에 스테이지 카드 그리드를 놓는다 — 카드는 16:9 그림 + 이름 + 한 줄 + 칩,
 * 데스크톱 3열·모바일 1열(목업 '스테이지 있음(예시)' 참조). 탭 노출 스위치는 flags.js.
 */
export default function PlaygroundTab() {
  const navigate = useNavigate();
  return (
    <Container>
      <PageHead title="플레이그라운드" desc="캐릭터와 가볍게 즐기는 놀이가 이곳에 열려요." />
      <EmptyState
        icon={Gamepad2}
        title="첫 스테이지를 준비하고 있어요"
        desc="곧 이곳에 스테이지가 열려요. 그동안 캐릭터와 이야기를 나눠 보세요."
        ctaLabel="캐릭터 만나러 가기"
        onCta={() => navigate("/")}
      />
    </Container>
  );
}
