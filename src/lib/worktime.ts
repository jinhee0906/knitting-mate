import type { Counter, WorkSession } from '../db/types'
import { localDate } from './calc'

type SessionLike = Pick<WorkSession, 'startTime' | 'endTime' | 'duration'>

/** 다음 날 자정(기기 시간대) */
function nextMidnight(ts: number): number {
  const d = new Date(ts)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime()
}

/**
 * 세션을 날짜별로 나눈다. 자정을 넘긴 세션은 실제 경과 시간 비율대로 각 날짜에 나눠 넣는다.
 * (이전 수동 타이머 기록처럼 일시정지가 있어 소요 시간 < 종료-시작 인 경우도 비율로 나눈다.)
 */
export function splitByDay(s: SessionLike): { date: string; ms: number }[] {
  const span = s.endTime - s.startTime
  if (span <= 0 || s.duration <= 0) return s.duration > 0 ? [{ date: localDate(s.startTime), ms: s.duration }] : []
  const ratio = s.duration / span
  const out: { date: string; ms: number }[] = []
  let cur = s.startTime
  let assigned = 0
  while (cur < s.endTime) {
    const stop = Math.min(nextMidnight(cur), s.endTime)
    const isLast = stop >= s.endTime
    const ms = isLast ? s.duration - assigned : Math.round((stop - cur) * ratio)
    assigned += ms
    if (ms > 0) out.push({ date: localDate(cur), ms })
    cur = stop
  }
  return out
}

/** 이번 주 월요일 0시 */
export function startOfWeek(now: number): number {
  const d = new Date(now)
  const diff = (d.getDay() + 6) % 7 // 월=0
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff).getTime()
}

export function startOfMonth(now: number): number {
  const d = new Date(now)
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}

export interface CounterTotal {
  counterId: string | null
  name: string
  ms: number
  completed: boolean
  exists: boolean
}

export interface WorkStats {
  totalMs: number
  todayMs: number
  weekMs: number
  monthMs: number
  /** 기록이 있는 날짜 수 (평균 계산 기준) */
  activeDays: number
  avgPerDayMs: number
  /** 날짜별 합계, 최근 날짜 먼저 */
  byDate: { date: string; ms: number }[]
  /** 작품별 합계, 오래 작업한 순 */
  byCounter: CounterTotal[]
  /** 가장 오래 작업한 작품 (카운터에 연결된 기록 중) */
  top: CounterTotal | null
}

export function computeStats(sessions: WorkSession[], counters: Pick<Counter, 'id' | 'name' | 'completedAt'>[], now = Date.now()): WorkStats {
  const today = localDate(now)
  const weekStart = localDate(startOfWeek(now))
  const monthStart = localDate(startOfMonth(now))
  const byDate = new Map<string, number>()
  const byCounter = new Map<string, CounterTotal>()
  const counterMap = new Map(counters.map((c) => [c.id, c]))
  let totalMs = 0

  for (const s of sessions) {
    for (const part of splitByDay(s)) byDate.set(part.date, (byDate.get(part.date) ?? 0) + part.ms)
    totalMs += s.duration
    const key = s.counterId ?? `name:${s.counterName ?? ''}`
    const c = s.counterId ? counterMap.get(s.counterId) : undefined
    const cur =
      byCounter.get(key) ??
      ({
        counterId: c ? c.id : null,
        name: c?.name ?? (s.counterName || '연결 없음'),
        ms: 0,
        completed: Boolean(c?.completedAt),
        exists: Boolean(c),
      } satisfies CounterTotal)
    cur.ms += s.duration
    byCounter.set(key, cur)
  }

  let todayMs = 0
  let weekMs = 0
  let monthMs = 0
  for (const [date, ms] of byDate) {
    if (date === today) todayMs += ms
    if (date >= weekStart && date <= today) weekMs += ms
    if (date >= monthStart && date <= today) monthMs += ms
  }
  const activeDays = [...byDate.values()].filter((ms) => ms > 0).length
  const list = [...byCounter.values()].sort((a, b) => b.ms - a.ms)
  return {
    totalMs,
    todayMs,
    weekMs,
    monthMs,
    activeDays,
    avgPerDayMs: activeDays ? Math.round(totalMs / activeDays) : 0,
    byDate: [...byDate.entries()].map(([date, ms]) => ({ date, ms })).sort((a, b) => (a.date < b.date ? 1 : -1)),
    byCounter: list,
    top: list.find((c) => c.exists) ?? null,
  }
}

/** 특정 날짜에 들어가는 시간(자정 분할 반영) */
export function msOnDate(sessions: SessionLike[], date: string): number {
  let ms = 0
  for (const s of sessions) for (const p of splitByDay(s)) if (p.date === date) ms += p.ms
  return ms
}
