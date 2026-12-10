import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { TimerCard } from '../components/TimerCard'
import { db } from '../db/db'
import { dailyTotals, deleteSession, setTimerCounter } from '../db/timer'
import type { WorkSession } from '../db/types'
import { formatDuration, localDate } from '../lib/calc'

const pad = (n: number) => String(n).padStart(2, '0')
const hm = (ts: number) => {
  const d = new Date(ts)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const dateLabel = (d: string) => {
  const today = localDate(Date.now())
  const yesterday = localDate(Date.now() - 86_400_000)
  const [, m, day] = d.split('-')
  return d === today ? '오늘' : d === yesterday ? '어제' : `${Number(m)}월 ${Number(day)}일`
}

export function TimerPage() {
  const counters = useLiveQuery(() => db.counters.orderBy('lastUsedAt').reverse().toArray(), [])
  const timer = useLiveQuery(async () => (await db.activeTimer.get('active')) ?? null, [])
  const sessions = useLiveQuery(() => db.workSessions.orderBy('startTime').reverse().toArray(), [])
  const [selected, setSelected] = useState<string>('')
  const [deleting, setDeleting] = useState<WorkSession | null>(null)

  const counterName = (id: string | null) => (id ? (counters?.find((c) => c.id === id)?.name ?? '삭제된 카운터') : '연결 없음')
  const linkedId = timer ? (timer.counterId ?? '') : selected
  const totals = dailyTotals(sessions ?? [])

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="뜨개질 타이머" back="/tools" />
      <div className="mx-auto max-w-xl space-y-4 px-4">
        <section className="rounded-3xl border border-line bg-card p-5">
          <label className="block">
            <span className="text-sm font-semibold text-sub">연결할 카운터</span>
            <select
              value={linkedId}
              onChange={(e) => {
                const v = e.target.value
                if (timer) void setTimerCounter(v || null)
                else setSelected(v)
              }}
              className="mt-1.5 h-12 w-full rounded-2xl border border-line bg-bg px-3 font-semibold outline-none"
            >
              <option value="">연결 없음</option>
              {counters?.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <div className="mt-5">
            <TimerCard counterId={timer ? timer.counterId : selected || null} />
          </div>
        </section>
        <p className="px-1 text-sm leading-relaxed text-sub">
          시작 시각과 누적 시간이 기기에 저장돼서, 앱을 닫거나 새로고침해도 시간이 이어져요.
        </p>

        <section className="rounded-3xl border border-line bg-card p-5">
          <h2 className="font-bold">날짜별 작업 시간</h2>
          {totals.length === 0 ? (
            <p className="mt-3 text-sub">아직 기록이 없어요. 타이머를 종료하면 여기에 쌓여요.</p>
          ) : (
            <ul className="mt-3 space-y-4">
              {totals.map((t) => (
                <li key={t.date}>
                  <div className="flex items-baseline justify-between border-b border-line pb-1.5">
                    <span className="font-bold">{dateLabel(t.date)}</span>
                    <span className="font-num font-bold tabular-nums">{formatDuration(t.totalMs, false)} <span className="text-sm font-semibold text-sub">· {t.count}회</span></span>
                  </div>
                  <ul className="mt-1">
                    {sessions!
                      .filter((s) => s.date === t.date)
                      .map((s) => (
                        <li key={s.id} className="flex items-center gap-2 py-1.5 text-[15px]">
                          <span className="w-28 shrink-0 tabular-nums text-sub">{hm(s.startTime)}–{hm(s.endTime)}</span>
                          <span className="min-w-0 flex-1 truncate">{counterName(s.counterId)}</span>
                          <span className="font-num font-bold tabular-nums">{formatDuration(s.duration)}</span>
                          <button type="button" aria-label="기록 삭제" onClick={() => setDeleting(s)} className="flex h-9 w-9 items-center justify-center rounded-full text-sub active:bg-surface">
                            <Trash2 size={16} />
                          </button>
                        </li>
                      ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <ConfirmDialog
        open={deleting !== null}
        title="이 작업 기록을 삭제할까요?"
        message={deleting && <>{dateLabel(deleting.date)} {hm(deleting.startTime)}–{hm(deleting.endTime)} · {formatDuration(deleting.duration)} 기록이 삭제되고 되돌릴 수 없어요.</>}
        confirmLabel="삭제"
        danger
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await deleteSession(deleting.id)
          setDeleting(null)
        }}
      />
    </div>
  )
}
