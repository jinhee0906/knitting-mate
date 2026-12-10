import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { usePhotoUrl } from './ui'

/** 전체 화면 사진 보기. 좌우로 밀어서 넘길 수 있다. */
export function PhotoViewer({ ids, index, onClose }: { ids: string[]; index: number; onClose: () => void }) {
  const [i, setI] = useState(index)
  const url = usePhotoUrl(ids[i] ?? null, 'full')
  const startX = useRef<number | null>(null)
  const prev = () => setI((v) => Math.max(0, v - 1))
  const next = () => setI((v) => Math.min(ids.length - 1, v + 1))
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') prev()
      if (e.key === 'ArrowRight') next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  useEffect(() => {
    if (i >= ids.length) setI(Math.max(0, ids.length - 1))
  }, [ids.length, i])

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
      role="dialog"
      aria-label="사진 보기"
      onTouchStart={(e) => (startX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (startX.current == null) return
        const dx = e.changedTouches[0].clientX - startX.current
        if (dx > 50) prev()
        if (dx < -50) next()
        startX.current = null
      }}
    >
      <div className="flex items-center justify-between px-3 pt-safe">
        <span className="px-2 py-4 text-sm font-semibold">{i + 1} / {ids.length}</span>
        <button type="button" aria-label="닫기" onClick={onClose} className="flex h-12 w-12 items-center justify-center rounded-full">
          <X size={26} />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        {url ? <img src={url} alt={`작업 사진 ${i + 1}`} className="max-h-full max-w-full object-contain" /> : null}
        {i > 0 && (
          <button type="button" aria-label="이전 사진" onClick={prev} className="absolute left-2 flex h-12 w-12 items-center justify-center rounded-full bg-white/15">
            <ChevronLeft size={28} />
          </button>
        )}
        {i < ids.length - 1 && (
          <button type="button" aria-label="다음 사진" onClick={next} className="absolute right-2 flex h-12 w-12 items-center justify-center rounded-full bg-white/15">
            <ChevronRight size={28} />
          </button>
        )}
      </div>
      <div className="pb-safe h-6" />
    </div>
  )
}
