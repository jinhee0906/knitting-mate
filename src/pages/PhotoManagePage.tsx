import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { CounterChip, PhotoThumb } from '../components/ui'
import { formatBytes } from '../db/backup'
import { db } from '../db/db'

/** 사진 용량 관리: 사진이 많은 일지부터 보여 주고 일지에서 정리할 수 있게 한다. */
export function PhotoManagePage() {
  const rows = useLiveQuery(async () => {
    const sizes = new Map<string, { bytes: number; count: number }>()
    await db.photos.each((p) => {
      const s = sizes.get(p.journalId) ?? { bytes: 0, count: 0 }
      s.bytes += (p.data?.byteLength ?? 0) + (p.thumb?.byteLength ?? 0)
      s.count += 1
      sizes.set(p.journalId, s)
    })
    const journals = await db.journals.bulkGet([...sizes.keys()])
    return journals
      .map((j, i) => (j ? { j, ...sizes.get([...sizes.keys()][i])! } : null))
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.bytes - a.bytes)
  }, [])
  const total = rows?.reduce((a, r) => a + r.bytes, 0) ?? 0
  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="사진 용량 관리" back />
      <div className="mx-auto max-w-xl px-4">
        <p className="px-1 text-sub">
          사진 {rows?.reduce((a, r) => a + r.count, 0) ?? 0}장 · 전체 {formatBytes(total)}. 용량이 큰 일지부터 보여 드려요. 일지를 열어 필요 없는 사진을 지울 수 있어요.
        </p>
        <ul className="mt-4 space-y-2">
          {rows?.map(({ j, bytes, count }) => (
            <li key={j.id}>
              <Link to={`/journal/${j.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3 active:bg-surface" data-testid="photo-usage">
                <PhotoThumb photoId={j.photos[0]} className="h-14 w-14 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{j.date.replaceAll('-', '.')}</span>
                  <span className="mt-0.5 flex items-center gap-2 text-sm text-sub">
                    사진 {count}장 · {formatBytes(bytes)}
                    <CounterChip counterId={j.counterId} />
                  </span>
                </span>
                <ChevronRight size={18} className="text-sub" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
