import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo } from 'react'
import { db } from '../db/db'

/** PDF 첫 페이지 미리보기. 원본이 없거나 미리보기가 없으면 PDF 표시만 보여 준다. */
export function PdfThumb({ patternId, className = '' }: { patternId: string; className?: string }) {
  const thumb = useLiveQuery(async () => (await db.pdfThumbs.get(patternId)) ?? null, [patternId])
  const url = useMemo(() => (thumb ? URL.createObjectURL(new Blob([thumb.data], { type: thumb.mimeType })) : null), [thumb])
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url)
  }, [url])
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-xl border border-line bg-white ${className}`}>
      {url ? <img src={url} alt="" className="h-full w-full object-cover object-top" /> : <span className="flex h-full w-full items-center justify-center text-xs font-bold text-sub">PDF</span>}
      <span className="absolute bottom-1 left-1 rounded-md bg-ink/80 px-1.5 py-0.5 text-[10px] font-bold text-bg">PDF</span>
    </span>
  )
}

export const formatSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`)
