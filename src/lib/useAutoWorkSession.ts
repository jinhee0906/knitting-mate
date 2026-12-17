import { useEffect } from 'react'
import { endAutoSession, heartbeat, HEARTBEAT_MS, startAutoSession } from '../db/worktime'
import { reportError } from './errors'

/**
 * 카운터 상세 화면에 붙여 쓰는 자동 작업 시간 측정.
 * - 화면에 들어오면 시작, 떠나면(언마운트) 종료·저장
 * - 앱이 백그라운드로 가거나 화면이 잠기면(visibilitychange hidden, pagehide) 종료·저장
 * - 다시 보이면(visible, pageshow) 새 세션 시작
 * - 보이는 동안 HEARTBEAT_MS마다 마지막 확인 시각을 저장 (강제 종료 대비)
 * 종료는 세션 id 기준이라 이벤트가 여러 번 와도 한 번만 저장된다.
 */
export function useAutoWorkSession(counterId: string | null, enabled: boolean) {
  useEffect(() => {
    if (!counterId || !enabled) return
    let alive = true
    let session: string | null = null
    let starting: Promise<void> | null = null

    const start = () => {
      if (!alive || document.visibilityState !== 'visible' || session || starting) return
      starting = startAutoSession(counterId)
        .then((id) => {
          session = id
        })
        .catch(reportError)
        .finally(() => {
          starting = null
        })
    }
    const finish = () => {
      const id = session
      session = null
      if (id) void endAutoSession(id).catch(reportError)
    }
    const stop = () => {
      if (starting) void starting.then(finish)
      else finish()
    }
    const beat = () => {
      const id = session
      if (!id || document.visibilityState !== 'visible') return
      void heartbeat(id)
        .then((next) => {
          if (session !== id) return
          session = next
          if (!next) start() // 다른 곳에서 세션이 끝났다면 다시 시작
        })
        .catch(reportError)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        beat()
        start()
      } else stop()
    }

    start()
    const timer = setInterval(beat, HEARTBEAT_MS)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', stop)
    window.addEventListener('pageshow', start)
    return () => {
      alive = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', stop)
      window.removeEventListener('pageshow', start)
      stop()
    }
  }, [counterId, enabled])
}
