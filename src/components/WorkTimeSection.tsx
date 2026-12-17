import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { db } from '../db/db'
import { KnitIcon } from '../icons/knit'
import { formatDuration, localDate } from '../lib/calc'
import { useNow } from '../lib/useNow'
import { msOnDate } from '../lib/worktime'

/** 카운터 상세: 자동 작업 시간 (시작 버튼 없음) */
export function WorkTimeSection({ counterId, completed }: { counterId: string; completed: boolean }) {
  const sessions = useLiveQuery(() => db.workSessions.where('counterId').equals(counterId).toArray(), [counterId])
  const live = useLiveQuery(async () => {
    const l = await db.liveSession.get('live')
    return l && l.counterId === counterId ? l : null
  }, [counterId])
  const now = useNow(Boolean(live))
  if (!sessions) return null
  const liveMs = live ? Math.max(0, now - live.startedAt) : 0
  const today = localDate(now)
  const todayMs = msOnDate(sessions, today) + (live ? msOnDate([{ startTime: live.startedAt, endTime: now, duration: liveMs }], today) : 0)
  const totalMs = sessions.reduce((a, s) => a + s.duration, 0) + liveMs

  return (
    <section className="rounded-3xl border border-line bg-card p-5" data-testid="worktime-section">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-bold">
          <KnitIcon name="worktime" size={20} /> 작업 시간
        </h2>
        {live ? (
          <span className="flex items-center gap-1.5 text-sm font-semibold text-success" role="status">
            <span className="h-2 w-2 animate-pulse rounded-full bg-success" aria-hidden /> 자동 측정 중 {formatDuration(liveMs)}
          </span>
        ) : (
          <span className="text-sm text-sub">{completed ? '완료한 작품은 재지 않아요' : '측정 준비 중'}</span>
        )}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-surface px-4 py-3">
          <dt className="text-sm text-sub">오늘</dt>
          <dd className="mt-0.5 font-num text-xl font-extrabold tabular-nums">{formatDuration(todayMs, false)}</dd>
        </div>
        <div className="rounded-2xl bg-surface px-4 py-3">
          <dt className="text-sm text-sub">누적</dt>
          <dd className="mt-0.5 font-num text-xl font-extrabold tabular-nums">{formatDuration(totalMs, false)}</dd>
        </div>
      </dl>
      {!completed && <p className="mt-3 text-sm leading-relaxed text-sub">이 화면을 보는 동안 자동으로 재요. 다른 화면으로 가거나, 앱을 닫거나, 화면이 잠기면 그때까지 저장돼요.</p>}
      <Link to={`/tools/timer?counter=${counterId}`} className="mt-3 flex h-12 items-center justify-center gap-1 rounded-2xl bg-surface font-semibold">
        기록 보기 · 수정 ({sessions.length}) <ChevronRight size={18} />
      </Link>
    </section>
  )
}
