import { localDate } from '../lib/calc'
import { db, newId } from './db'
import type { ActiveTimer, WorkSession } from './types'

/** 진행 중 타이머의 경과 시간. 저장된 시작 시각과 누적 시간으로만 계산하므로 새로고침해도 정확하다. */
export function elapsedMs(t: ActiveTimer | null | undefined, now = Date.now()): number {
  if (!t) return 0
  return t.accumulatedMs + (t.runningSince != null ? Math.max(0, now - t.runningSince) : 0)
}

export async function getActiveTimer(): Promise<ActiveTimer | null> {
  return (await db.activeTimer.get('active')) ?? null
}

export class TimerError extends Error {}

export async function startTimer(counterId: string | null, now = Date.now()): Promise<ActiveTimer> {
  return db.transaction('rw', db.activeTimer, async () => {
    const existing = await db.activeTimer.get('active')
    if (existing) throw new TimerError('이미 진행 중인 타이머가 있어요.')
    const t: ActiveTimer = { id: 'active', counterId, firstStartedAt: now, runningSince: now, accumulatedMs: 0 }
    await db.activeTimer.put(t)
    return t
  })
}

export async function pauseTimer(now = Date.now()): Promise<void> {
  await db.transaction('rw', db.activeTimer, async () => {
    const t = await db.activeTimer.get('active')
    if (!t || t.runningSince == null) return
    await db.activeTimer.put({ ...t, accumulatedMs: elapsedMs(t, now), runningSince: null })
  })
}

export async function resumeTimer(now = Date.now()): Promise<void> {
  await db.transaction('rw', db.activeTimer, async () => {
    const t = await db.activeTimer.get('active')
    if (!t || t.runningSince != null) return
    await db.activeTimer.put({ ...t, runningSince: now })
  })
}

/** 종료: 작업 기록(WorkSession)을 남기고 진행 중 타이머를 지운다. 1초 미만은 기록하지 않는다. */
export async function stopTimer(now = Date.now()): Promise<WorkSession | null> {
  return db.transaction('rw', db.activeTimer, db.workSessions, db.counters, async () => {
    const t = await db.activeTimer.get('active')
    if (!t) return null
    const duration = elapsedMs(t, now)
    await db.activeTimer.delete('active')
    if (duration < 1000) return null
    const counter = t.counterId ? await db.counters.get(t.counterId) : undefined
    const session: WorkSession = {
      id: newId(),
      counterId: t.counterId,
      counterName: counter?.name ?? '',
      date: localDate(t.firstStartedAt),
      startTime: t.firstStartedAt,
      endTime: now,
      duration,
      auto: false,
      edited: false,
      createdAt: now,
      updatedAt: now,
    }
    await db.workSessions.add(session)
    return session
  })
}

export async function setTimerCounter(counterId: string | null): Promise<void> {
  await db.activeTimer.update('active', { counterId })
}

export interface DailyTotal {
  date: string
  totalMs: number
  count: number
}

/** 날짜별 누적 시간 (최근 날짜 먼저). counterId를 주면 그 카운터만. */
export function dailyTotals(sessions: Pick<WorkSession, 'date' | 'duration'>[]): DailyTotal[] {
  const map = new Map<string, DailyTotal>()
  for (const s of sessions) {
    const d = map.get(s.date) ?? { date: s.date, totalMs: 0, count: 0 }
    d.totalMs += s.duration
    d.count += 1
    map.set(s.date, d)
  }
  return [...map.values()].sort((a, b) => (a.date < b.date ? 1 : -1))
}
