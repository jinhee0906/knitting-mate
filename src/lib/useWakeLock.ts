import { useEffect, useState } from 'react'

export const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator

/** 화면 꺼짐 방지. 지원하지 않는 환경에서는 아무것도 하지 않고 active=false를 돌려준다. */
export function useWakeLock(enabled: boolean) {
  const [active, setActive] = useState(false)

  useEffect(() => {
    if (!enabled || !wakeLockSupported) return
    let sentinel: WakeLockSentinel | null = null
    let cancelled = false

    const acquire = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        sentinel = await navigator.wakeLock.request('screen')
        if (cancelled) {
          void sentinel.release()
          return
        }
        setActive(true)
        sentinel.addEventListener('release', () => setActive(false))
      } catch {
        setActive(false)
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void acquire()
    }
    void acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void sentinel?.release()
      setActive(false)
    }
  }, [enabled])

  return active
}
