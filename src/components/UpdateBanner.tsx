import { RefreshCw, X } from 'lucide-react'
import { useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** 새 버전이 준비되면 안내만 하고, 사용자가 누를 때 업데이트한다 (입력 중 자동 새로고침 방지). */
export function UpdateBanner() {
  const [dismissed, setDismissed] = useState(false)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // 앱을 오래 켜 두어도 하루 한 번 새 버전을 확인한다
      if (reg) setInterval(() => void reg.update().catch(() => {}), 24 * 60 * 60 * 1000)
    },
  })
  if (!needRefresh || dismissed) return null
  return (
    <div className="fixed inset-x-0 z-50 flex justify-center px-4" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}>
      <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3" role="status">
        <RefreshCw size={20} className="shrink-0 text-primary-strong" />
        <span className="flex-1 text-[15px] font-semibold">새 버전이 있어요</span>
        <button type="button" onClick={() => void updateServiceWorker(true)} className="h-10 rounded-xl bg-primary px-4 font-bold text-white">
          업데이트
        </button>
        <button type="button" aria-label="나중에" onClick={() => setDismissed(true)} className="flex h-10 w-8 items-center justify-center text-sub">
          <X size={18} />
        </button>
      </div>
    </div>
  )
}
