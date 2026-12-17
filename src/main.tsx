import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { snapshotBeforeUpgrade } from './db/migration'
import { recoverLiveSession } from './db/worktime'

// 브라우저가 저장 공간 부족 시 데이터를 먼저 지우지 않도록 영구 저장을 요청한다.
navigator.storage?.persist?.().catch(() => {})

async function boot() {
  // 1) DB 구조가 바뀌는 업데이트라면 바꾸기 전에 기존 데이터를 보관해 둔다
  await snapshotBeforeUpgrade()
  // 2) 지난번에 강제 종료 등으로 끝나지 않은 작업 시간 측정이 있으면 마지막 확인 시각까지만 기록한다
  await recoverLiveSession().catch((err) => console.warn(err))
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
void boot()
