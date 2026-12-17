import { useCallback, useEffect, useRef, useState } from 'react'
import { reportError } from './errors'

export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

/**
 * 입력이 멈추면(delay ms) 자동 저장한다. 화면을 벗어나거나 앱이 백그라운드로 가면 즉시 저장한다.
 * shouldSave가 false면(빈 새 기록 등) 저장하지 않는다.
 */
export function useAutoSave<T>(value: T, save: (v: T) => Promise<void>, opts: { delay?: number; shouldSave?: (v: T) => boolean; ready?: boolean } = {}) {
  const { delay = 600, shouldSave = () => true, ready = true } = opts
  const [state, setState] = useState<SaveState>('idle')
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const latest = useRef(value)
  const dirty = useRef(false)
  const first = useRef(true)
  const cancelled = useRef(false)
  const saveRef = useRef(save)
  const shouldRef = useRef(shouldSave)
  saveRef.current = save
  shouldRef.current = shouldSave
  latest.current = value

  const flush = useCallback(async () => {
    if (!dirty.current || cancelled.current) return
    if (!shouldRef.current(latest.current)) {
      // 저장할 변경이 없으면(처음 값 그대로) '저장 중'으로 남지 않게 되돌린다
      dirty.current = false
      setState((s) => (s === 'pending' ? 'idle' : s))
      return
    }
    dirty.current = false
    setState('saving')
    try {
      await saveRef.current(latest.current)
      setState('saved')
      setSavedAt(Date.now())
    } catch (err) {
      dirty.current = true
      setState('error')
      reportError(err)
    }
  }, [])

  const serialized = JSON.stringify(value)
  useEffect(() => {
    if (!ready) return
    if (first.current) {
      first.current = false
      return
    }
    dirty.current = true
    setState('pending')
    const t = setTimeout(() => void flush(), delay)
    return () => clearTimeout(t)
  }, [serialized, ready, delay, flush])

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide)
      void flush() // 화면을 떠날 때 남은 변경 저장
    }
  }, [flush])

  /** 삭제 직전 호출: 남은 자동 저장을 모두 취소한다. */
  const cancel = useCallback(() => {
    cancelled.current = true
    dirty.current = false
  }, [])

  return { state, savedAt, flush, cancel }
}
