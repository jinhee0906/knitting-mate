import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { ACTION_LABEL, getHistory, restoreToHistory } from '../db/counters'
import { db } from '../db/db'
import type { CounterHistory } from '../db/types'
import { formatDateTime } from '../lib/format'

const badge: Record<string, string> = {
  increment: 'bg-surface',
  decrement: 'bg-surface',
  reset: 'bg-danger/15 text-danger',
  restore: 'bg-success/15 text-success',
  edit: 'bg-surface',
}

export function HistoryPage() {
  const { id = '' } = useParams()
  const counter = useLiveQuery(async () => (await db.counters.get(id)) ?? null, [id])
  const history = useLiveQuery(() => getHistory(id), [id])
  const [target, setTarget] = useState<CounterHistory | null>(null)
  const [done, setDone] = useState('')

  if (counter === null) return <PageHeader title="카운터를 찾을 수 없어요" back="/" />

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="변경 이력" back />
      <div className="mx-auto max-w-xl px-4">
        {counter && (
          <p className="px-1 pb-3 text-sub">
            {counter.name} · 현재 <b className="font-num text-ink">{counter.currentRow}</b>단 · 총 {history?.length ?? 0}건
          </p>
        )}
        <p className="mb-3 rounded-2xl bg-surface px-4 py-3 text-sm leading-relaxed text-sub">
          항목의 "이 시점으로"를 누르면 그 변경 직후의 단수로 돌아가요. 복구해도 기존 이력은 지워지지 않고 새 이력이 추가돼요.
        </p>
        {done && <p className="mb-3 rounded-2xl bg-success/15 px-4 py-3 font-semibold text-success" role="status">{done}</p>}
        {history && history.length === 0 && <p className="mt-10 text-center text-sub">아직 변경 이력이 없어요.</p>}
        <ul className="space-y-2">
          {history?.map((h) => (
            <li key={h.id} className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3">
              <span className={`w-14 shrink-0 rounded-lg py-1 text-center text-sm font-bold ${badge[h.actionType]}`}>{ACTION_LABEL[h.actionType]}</span>
              <div className="min-w-0 flex-1">
                <p className="font-num text-lg font-bold tabular-nums">{h.previousRow} → {h.currentRow}단</p>
                <p className="text-sm text-sub tabular-nums">{formatDateTime(h.createdAt)}</p>
              </div>
              <button
                type="button"
                onClick={() => setTarget(h)}
                disabled={counter?.currentRow === h.currentRow}
                className="h-11 shrink-0 rounded-xl bg-surface px-3 text-sm font-semibold disabled:opacity-40"
              >
                이 시점으로
              </button>
            </li>
          ))}
        </ul>
      </div>
      <ConfirmDialog
        open={target !== null}
        title={`${target?.currentRow}단으로 복구할까요?`}
        message={<>{target && formatDateTime(target.createdAt)} 시점의 단수로 돌아가요. 현재 {counter?.currentRow}단 기록도 이력에 남아요.</>}
        confirmLabel="복구"
        onCancel={() => setTarget(null)}
        onConfirm={async () => {
          if (!target) return
          const t = target
          setTarget(null)
          await restoreToHistory(id, t.id)
          setDone(`${t.currentRow}단으로 복구했어요.`)
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
      />
    </div>
  )
}
