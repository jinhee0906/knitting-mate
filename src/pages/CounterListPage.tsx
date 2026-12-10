import { useLiveQuery } from 'dexie-react-hooks'
import { Copy, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ActionSheet } from '../components/ActionSheet'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { deleteCounter, duplicateCounter, getProgress } from '../db/counters'
import { db } from '../db/db'
import type { Counter } from '../db/types'
import { formatRelative } from '../lib/format'
import { useSettings } from '../db/settings'

export function CounterListPage() {
  const counters = useLiveQuery(() => db.counters.orderBy('lastUsedAt').reverse().toArray(), [])
  const navigate = useNavigate()
  const [menuFor, setMenuFor] = useState<Counter | null>(null)
  const [deleting, setDeleting] = useState<Counter | null>(null)
  const settings = useSettings()
  const [now] = useState(() => Date.now())
  const needBackup = !settings.lastBackupAt || now - settings.lastBackupAt > 7 * 86_400_000

  return (
    <div className="min-h-dvh pb-28">
      <PageHeader title="카운터" showSettings />
      <div className="mx-auto max-w-xl px-4">
        {counters === undefined ? null : counters.length === 0 ? (
          <div className="mt-16 flex flex-col items-center text-center">
            <p className="text-lg font-semibold">아직 카운터가 없어요</p>
            <p className="mt-2 text-sub">작품이나 구간(몸판, 소매 등)마다 카운터를 만들어 단수를 세어 보세요.</p>
            <Link to="/counter/new" className="mt-6 flex h-14 items-center gap-2 rounded-2xl bg-primary px-6 text-lg font-bold text-white">
              <Plus size={22} /> 첫 카운터 만들기
            </Link>
          </div>
        ) : (
          <ul className="space-y-3 pt-1">
            {counters.map((c) => {
              const p = getProgress(c.currentRow, c.targetRow)
              return (
                <li key={c.id} className="relative">
                  <Link
                    to={`/counter/${c.id}`}
                    className="relative block overflow-hidden rounded-3xl border border-line bg-card p-4 pl-6 active:bg-surface"
                  >
                    <span className="absolute inset-y-0 left-0 w-2" style={{ background: c.color }} aria-hidden />
                    <div className="flex items-start justify-between gap-3 pr-10">
                      <div className="min-w-0">
                        <p className="truncate text-[17px] font-bold">{c.name}</p>
                        <p className="mt-0.5 text-sm text-sub">{formatRelative(c.lastUsedAt)}</p>
                      </div>
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-3">
                      <p className="font-num text-5xl font-extrabold leading-none tabular-nums">
                        {c.currentRow}
                        <span className="ml-1 text-base font-bold text-sub">단</span>
                      </p>
                      {p && (
                        <p className={`text-sm font-semibold ${p.reached ? 'text-success' : 'text-sub'}`}>
                          {p.reached ? '목표 달성' : `${p.percent}%`} · 목표 {c.targetRow}단
                        </p>
                      )}
                    </div>
                    {p && <ProgressBar className="mt-3" percent={p.percent} color={c.color} reached={p.reached} />}
                  </Link>
                  <button
                    type="button"
                    aria-label={`${c.name} 메뉴`}
                    onClick={() => setMenuFor(c)}
                    className="absolute top-2 right-2 flex h-11 w-11 items-center justify-center rounded-full text-sub active:bg-surface"
                  >
                    <MoreHorizontal size={22} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {counters && counters.length > 0 && needBackup && (
          <Link to="/settings" className="mt-4 block rounded-2xl bg-surface px-4 py-3 text-sm text-sub" data-testid="backup-reminder">
            {settings.lastBackupAt ? '마지막 백업이 일주일 넘게 지났어요.' : '아직 백업한 적이 없어요.'} <b className="text-primary-strong">설정에서 백업하기 →</b>
          </Link>
        )}
      </div>

      {counters && counters.length > 0 && (
        <Link
          to="/counter/new"
          aria-label="새 카운터"
          className="fixed right-5 z-20 flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-bold text-white"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}
        >
          <Plus size={22} /> 새 카운터
        </Link>
      )}

      <ActionSheet
        open={menuFor !== null}
        title={menuFor?.name}
        onClose={() => setMenuFor(null)}
        actions={
          menuFor
            ? [
                { label: '수정', icon: <Pencil size={20} />, onSelect: () => navigate(`/counter/${menuFor.id}/edit`) },
                { label: '복제', icon: <Copy size={20} />, onSelect: () => void duplicateCounter(menuFor.id) },
                { label: '삭제', icon: <Trash2 size={20} />, danger: true, onSelect: () => setDeleting(menuFor) },
              ]
            : []
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        title={`'${deleting?.name}' 카운터를 삭제할까요?`}
        message="카운터와 변경 이력, 반복 구간이 삭제되고 되돌릴 수 없어요. 연결된 도안, 작업 일지, 타이머 기록, 실과 바늘 정보는 남아요."
        confirmLabel="삭제"
        danger
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await deleteCounter(deleting.id)
          setDeleting(null)
        }}
      />
    </div>
  )
}
