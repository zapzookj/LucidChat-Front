import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
// [로컬 에셋 폴백] dev 전용 — CDN 실패 이미지를 로컬 미러/플레이스홀더로 (프로드 no-op)
import { installLocalAssetFallback } from './utils/localAssetFallback'
import { isSimEnabled } from './components/story-sim/flags'
import { isNovelEnabled } from './components/novel/flags'

installLocalAssetFallback()

// [스토리 시뮬레이터] 숨은 입구 ?sim=1 은 페이지가 열리는 순간 읽어 저장한다.
// 방 화면에서만 읽으면 로비(/?sim=1)로 들어와 방으로 이동할 때 주소의 값이 이미 사라져 켜지지 않는다.
isSimEnabled()
// [이야기] ?novel=1 도 같은 이유로 여기서 읽는다 (aichat docs/76)
isNovelEnabled()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
