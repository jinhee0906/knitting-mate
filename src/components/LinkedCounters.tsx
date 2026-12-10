import { useLiveQuery } from 'dexie-react-hooks'
import { Link2, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../db/db'
import { linkNeedle, linkYarn, unlinkNeedle, unlinkYarn } from '../db/records'
import { safe } from '../lib/errors'
import { ConfirmDialog } from './ConfirmDialog'
import { PickerSheet } from './ui'

/** 재료 상세에서 연결된 카운터(작품)를 보고 연결/해제한다. */
export function LinkedCounters({ kind, materialId, unit }: { kind: 'yarn' | 'needle'; materialId: string; unit?: string }) {
  const links = useLiveQuery(
    async (): Promise<{ id: string; counterId: string; usedAmount?: number | null }[]> =>
      kind === 'yarn' ? db.counterYarns.where('yarnId').equals(materialId).toArray() : db.counterNeedles.where('needleId').equals(materialId).toArray(),
    [kind, materialId],
  )
  const counters = useLiveQuery(() => db.counters.orderBy('lastUsedAt').reverse().toArray(), [])
  const [picking, setPicking] = useState(false)
  const [unlinking, setUnlinking] = useState<string | null>(null)
  const linkedIds = new Set(links?.map((l) => l.counterId))
  const nameOf = (id: string) => counters?.find((c) => c.id === id)

  return (
    <section className="rounded-3xl border border-line bg-card p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">연결된 카운터</h2>
        <button type="button" onClick={() => setPicking(true)} className="flex h-10 items-center gap-1 rounded-xl bg-surface px-3 text-sm font-semibold">
          <Link2 size={16} /> 연결
        </button>
      </div>
      {links && links.length === 0 && <p className="mt-3 text-sub">아직 연결된 카운터가 없어요.</p>}
      <ul className="mt-2 divide-y divide-line">
        {links?.map((l) => {
          const c = nameOf(l.counterId)
          return (
            <li key={l.id} className="flex items-center gap-2 py-2.5" data-testid="linked-counter">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c?.color ?? '#ccc' }} />
              <Link to={`/counter/${l.counterId}`} className="min-w-0 flex-1 truncate font-semibold">{c?.name ?? '삭제된 카운터'}</Link>
              {l.usedAmount != null && <span className="text-sm text-sub">사용 {l.usedAmount}{unit}</span>}
              <button type="button" aria-label="연결 해제" onClick={() => setUnlinking(l.id)} className="flex h-9 w-9 items-center justify-center text-sub"><X size={18} /></button>
            </li>
          )
        })}
      </ul>
      <PickerSheet
        open={picking}
        title="카운터에 연결"
        emptyText="연결할 카운터가 없어요. 카운터 탭에서 먼저 만들어 주세요."
        items={(counters ?? []).filter((c) => !linkedIds.has(c.id)).map((c) => ({ id: c.id, title: c.name, subtitle: `현재 ${c.currentRow}단` }))}
        onClose={() => setPicking(false)}
        onPick={async (cid) => {
          setPicking(false)
          await safe(() => (kind === 'yarn' ? linkYarn(cid, materialId) : linkNeedle(cid, materialId)))
        }}
      />
      <ConfirmDialog
        open={unlinking !== null}
        title="연결을 해제할까요?"
        message="카운터와 이 재료의 연결만 해제돼요. 카운터와 재료 정보는 그대로예요."
        confirmLabel="해제"
        onCancel={() => setUnlinking(null)}
        onConfirm={async () => {
          const id = unlinking!
          setUnlinking(null)
          await safe(() => (kind === 'yarn' ? unlinkYarn(id) : unlinkNeedle(id)))
        }}
      />
    </section>
  )
}
