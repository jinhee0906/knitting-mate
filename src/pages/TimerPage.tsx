import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { db } from '../db/db'
import { elapsedMs, stopTimer } from '../db/timer'
import type { WorkSession } from '../db/types'
import { deleteSession, updateSessionTimes, WorkTimeError } from '../db/worktime'
import { KnitIcon } from '../icons/knit'
import { formatDuration, localDate } from '../lib/calc'
import { safe } from '../lib/errors'
import { useNow } from '../lib/useNow'
import { computeStats, splitByDay } from '../lib/worktime'

const pad = (n: number) => String(n).padStart(2, '0')
const hm = (ts: number) => {
  const d = new Date(ts)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const dateLabel = (d: string) => {
  const today = localDate(Date.now())
  const yesterday = localDate(Date.now() - 86_400_000)
  const [y, m, day] = d.split('-')
  const thisYear = String(new Date().getFullYear()) === y
  return d === today ? '오늘' : d === yesterday ? '어제' : `${thisYear ? '' : `${y}년 `}${Number(m)}월 ${Number(day)}일`
}
/** 시간 표시: 1시간 미만이면 'N분', 1분 미만이면 '1분 미만' */
const dur = (ms: number) => (ms > 0 && ms < 60_000 ? '1분 미만' : formatDuration(ms, false))

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-surface px-4 py-3">
      <p className="text-sm text-sub">{label}</p>
      <p className="mt-0.5 font-num text-xl font-extrabold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs leading-snug text-sub">{sub}</p>}
    </div>
  )
}

/** 작업 시간: 자동 측정 기록과 통계, 기록 수정·삭제 (도구 > 작업 시간) */
export function TimerPage() {
  const [params, setParams] = useSearchParams()
  const filter = params.get('counter')
  const counters = useLiveQuery(() => db.counters.toArray(), [])
  const allSessions = useLiveQuery(() => db.workSessions.orderBy('startTime').reverse().toArray(), [])
  const live = useLiveQuery(async () => (await db.liveSession.get('live')) ?? null, [])
  const legacy = useLiveQuery(async () => (await db.activeTimer.get('active')) ?? null, [])
  const now = useNow(Boolean(live || legacy?.runningSince))
  const [editing, setEditing] = useState<WorkSession | null>(null)
  const [deleting, setDeleting] = useState<WorkSession | null>(null)

  if (!counters || !allSessions) return <div className="min-h-dvh" />
  const sessions = filter ? allSessions.filter((s) => s.counterId === filter) : allSessions
  const stats = computeStats(sessions, counters, now)
  const filterCounter = filter ? counters.find((c) => c.id === filter) : undefined
  const counterName = (s: WorkSession) => counters.find((c) => c.id === s.counterId)?.name ?? (s.counterName || '연결 없음')

  // 날짜별 묶음: 자정을 넘긴 세션은 두 날짜에 모두 보이고, 각 날짜에는 그날 몫의 시간만 더한다
  const days = new Map<string, { ms: number; items: WorkSession[] }>()
  for (const s of sessions) {
    for (const p of splitByDay(s)) {
      const d = days.get(p.date) ?? { ms: 0, items: [] }
      d.ms += p.ms
      if (!d.items.includes(s)) d.items.push(s)
      days.set(p.date, d)
    }
  }
  const dayList = [...days.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1))

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="작업 시간" back="/tools" />
      <div className="mx-auto max-w-xl space-y-4 px-4">
        {filter && (
          <div className="flex items-center gap-2 rounded-2xl bg-surface px-4 py-2.5">
            <span className="min-w-0 flex-1 truncate font-semibold">{filterCounter?.name ?? '삭제된 카운터'}의 기록만 보는 중</span>
            <button type="button" onClick={() => setParams({})} className="flex h-9 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-primary-strong">
              <X size={16} /> 전체 보기
            </button>
          </div>
        )}

        {live && (!filter || live.counterId === filter) && (
          <Link to={`/counter/${live.counterId}`} className="flex items-center gap-3 rounded-3xl border border-line bg-card p-4" data-testid="live-card">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-success" aria-hidden />
            <span className="min-w-0 flex-1 truncate font-semibold">{live.counterName} 자동 측정 중</span>
            <span className="font-num font-bold tabular-nums">{formatDuration(Math.max(0, now - live.startedAt))}</span>
          </Link>
        )}

        {legacy && !filter && (
          <section className="rounded-3xl border border-line bg-card p-5">
            <p className="font-semibold">이전 방식 타이머가 진행 중이에요 · {formatDuration(elapsedMs(legacy, now))}</p>
            <p className="mt-1 text-sm leading-relaxed text-sub">이제 작업 시간은 카운터 화면에서 자동으로 재요. 시간이 두 번 더해지지 않도록 이 타이머를 종료해 기록으로 저장해 주세요.</p>
            <button type="button" onClick={() => void safe(() => stopTimer())} className="mt-3 h-12 w-full rounded-2xl bg-primary font-bold text-white">
              종료하고 기록으로 저장
            </button>
          </section>
        )}

        <section className="rounded-3xl border border-line bg-card p-5" data-testid="stats">
          <h2 className="flex items-center gap-2 font-bold">
            <KnitIcon name="worktime" size={20} /> 요약
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Stat label="오늘" value={dur(stats.todayMs)} />
            <Stat label="전체 누적" value={dur(stats.totalMs)} />
            <Stat label="이번 주" value={dur(stats.weekMs)} sub="월요일부터" />
            <Stat label="이번 달" value={dur(stats.monthMs)} />
            <Stat label="하루 평균" value={dur(stats.avgPerDayMs)} sub={`기록이 있는 ${stats.activeDays}일 기준`} />
            {!filter && <Stat label="가장 오래 작업한 작품" value={stats.top ? stats.top.name : '-'} sub={stats.top ? `${dur(stats.top.ms)}${stats.top.completed ? ' · 완료' : ''}` : undefined} />}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-sub">진행 중인 측정은 저장된 뒤에 더해져요. 완료 작품의 시간도 포함되고, 자정을 넘긴 기록은 날짜별로 나눠 계산해요.</p>
        </section>

        {!filter && stats.byCounter.length > 0 && (
          <section className="rounded-3xl border border-line bg-card p-5">
            <h2 className="font-bold">작품별 누적</h2>
            <ul className="mt-2 divide-y divide-line">
              {stats.byCounter.map((c) => (
                <li key={`${c.counterId ?? 'x'}-${c.name}`}>
                  {c.counterId ? (
                    <button type="button" onClick={() => setParams({ counter: c.counterId! })} className="flex w-full items-center gap-2 py-2.5 text-left">
                      <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
                      {c.completed && <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-sub">완료</span>}
                      <span className="font-num font-bold tabular-nums">{dur(c.ms)}</span>
                      <ChevronRight size={16} className="text-sub" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 py-2.5">
                      <span className="min-w-0 flex-1 truncate text-sub">{c.name} <span className="text-xs">(카운터 없음)</span></span>
                      <span className="font-num font-bold tabular-nums">{dur(c.ms)}</span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-3xl border border-line bg-card p-5">
          <h2 className="font-bold">날짜별 기록</h2>
          {dayList.length === 0 ? (
            <p className="mt-3 text-sub">아직 기록이 없어요. 카운터 화면을 열어 두면 자동으로 쌓여요.</p>
          ) : (
            <ul className="mt-3 space-y-4">
              {dayList.map(([date, d]) => (
                <li key={date}>
                  <div className="flex items-baseline justify-between border-b border-line pb-1.5">
                    <span className="font-bold">{dateLabel(date)}</span>
                    <span className="font-num font-bold tabular-nums">{dur(d.ms)}</span>
                  </div>
                  <ul className="mt-1">
                    {d.items.map((s) => (
                      <li key={s.id}>
                        <button type="button" onClick={() => setEditing(s)} className="flex w-full items-center gap-2 py-2 text-left text-[15px] active:bg-surface">
                          <span className="w-[6.5rem] shrink-0 tabular-nums text-sub">
                            {hm(s.startTime)}–{hm(s.endTime)}
                            {localDate(s.startTime) !== localDate(s.endTime) && <sup className="ml-0.5 text-[10px]">+1</sup>}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{counterName(s)}</span>
                            <span className="block text-xs text-sub">{s.edited ? '직접 수정함' : s.auto ? '자동 기록' : '이전 타이머'}</span>
                          </span>
                          <span className="font-num font-bold tabular-nums">{dur(s.duration)}</span>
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

      {editing && (
        <EditSessionSheet
          session={editing}
          name={counterName(editing)}
          onClose={() => setEditing(null)}
          onDelete={() => {
            setDeleting(editing)
            setEditing(null)
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="이 작업 기록을 삭제할까요?"
        message={deleting && <>{dateLabel(localDate(deleting.startTime))} {hm(deleting.startTime)}–{hm(deleting.endTime)} · {dur(deleting.duration)} 기록이 삭제되고 되돌릴 수 없어요. 통계도 다시 계산돼요.</>}
        confirmLabel="삭제"
        danger
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await safe(() => deleteSession(deleting.id))
          setDeleting(null)
        }}
      />
    </div>
  )
}

const toTime = (ts: number) => hm(ts)
function combine(date: string, time: string): number {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm).getTime()
}

/** 기록 수정: 날짜, 시작·종료 시각, 총 소요 시간. 종료가 시작보다 이르면 다음 날로 본다. */
function EditSessionSheet({ session, name, onClose, onDelete }: { session: WorkSession; name: string; onClose: () => void; onDelete: () => void }) {
  const [date, setDate] = useState(localDate(session.startTime))
  const [start, setStart] = useState(toTime(session.startTime))
  const [end, setEnd] = useState(toTime(session.endTime))
  const [error, setError] = useState('')

  const startTs = date && start ? combine(date, start) : NaN
  let endTs = date && end ? combine(date, end) : NaN
  if (endTs <= startTs) endTs = combine(localDate(startTs + 86_400_000), end)
  const minutes = Number.isFinite(endTs - startTs) ? Math.round((endTs - startTs) / 60_000) : 0
  const setMinutes = (total: number) => {
    if (!Number.isFinite(startTs) || total <= 0) return
    setEnd(toTime(startTs + total * 60_000))
  }
  const field = 'h-12 w-full rounded-2xl border border-line bg-bg px-3 font-semibold outline-none focus:border-primary'

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30" onClick={onClose}>
      <div className="w-full max-w-xl rounded-t-3xl border-t border-line bg-card p-5" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="작업 기록 수정">
        <div className="flex items-center justify-between">
          <h2 className="min-w-0 truncate text-lg font-bold">{name}</h2>
          <button type="button" aria-label="닫기" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full active:bg-surface">
            <X size={22} />
          </button>
        </div>
        <p className="text-sm text-sub">{session.edited ? '직접 수정한 기록' : session.auto ? '자동으로 기록됨' : '이전 타이머 기록'}</p>
        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="text-sm font-semibold text-sub">날짜</span>
            <input type="date" className={`${field} mt-1`} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-semibold text-sub">시작</span>
              <input type="time" className={`${field} mt-1`} value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-sub">종료{minutes > 0 && localDate(endTs) !== date ? ' (다음 날)' : ''}</span>
              <input type="time" className={`${field} mt-1`} value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm font-semibold text-sub">총 소요 시간 (시간)</span>
              <input type="number" inputMode="numeric" min={0} max={23} className={`${field} mt-1`} value={Math.floor(minutes / 60)} onChange={(e) => setMinutes(Number(e.target.value || 0) * 60 + (minutes % 60))} />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-sub">(분)</span>
              <input type="number" inputMode="numeric" min={0} max={59} className={`${field} mt-1`} value={minutes % 60} onChange={(e) => setMinutes(Math.floor(minutes / 60) * 60 + Number(e.target.value || 0))} />
            </label>
          </div>
          <p className="text-xs text-sub">소요 시간을 바꾸면 종료 시각이 맞춰 바뀌어요.</p>
        </div>
        {error && <p className="mt-3 rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">{error}</p>}
        <div className="mt-5 grid grid-cols-[auto_1fr] gap-3">
          <button type="button" onClick={onDelete} aria-label="기록 삭제" className="flex h-13 w-13 items-center justify-center rounded-2xl bg-surface text-danger">
            <Trash2 size={20} />
          </button>
          <button
            type="button"
            onClick={async () => {
              setError('')
              try {
                await updateSessionTimes(session.id, startTs, endTs)
                onClose()
              } catch (err) {
                setError(err instanceof WorkTimeError ? err.message : '저장하지 못했어요.')
              }
            }}
            className="h-13 rounded-2xl bg-primary font-bold text-white"
          >
            저장
          </button>
        </div>
      </div>
    </div>
  )
}
