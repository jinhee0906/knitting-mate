import { localDate } from '../lib/calc'
import { db, newId } from './db'
import type { LiveSession, WorkSession } from './types'

/**
 * 자동 작업 시간 측정
 *
 * - 카운터 상세 화면에 들어가면 세션을 시작하고(startAutoSession), 나가거나 앱이 백그라운드로 가면 끝낸다(endAutoSession).
 * - 경과 시간은 인터벌 누적이 아니라 시작/종료 타임스탬프 차이로 계산한다.
 * - 화면에 보이는 동안 HEARTBEAT_MS마다 lastSeenAt을 저장한다. 앱이 강제 종료되거나 iOS가 이벤트 없이
 *   앱을 멈춘 경우, 다음에 이어 받을 때 lastSeenAt까지만 기록해서 백그라운드 시간이 들어가지 않게 한다.
 * - 진행 중 세션은 항상 하나(id 'live')뿐이고, 종료는 세션 id가 맞을 때만 한 번 저장된다(멱등).
 *   같은 id로 put 하므로 저장이 두 번 불려도 기록이 중복되지 않는다.
 */
export const HEARTBEAT_MS = 10_000
/** 마지막 확인 후 이 시간보다 오래 소식이 없었다면 그동안은 앱이 멈춰 있었다고 본다. */
export const STALE_MS = 30_000
/** 이보다 짧은 세션은 기록하지 않는다 (화면을 잠깐 지나간 경우). */
export const MIN_SESSION_MS = 10_000

const tables = () => [db.liveSession, db.workSessions, db.counters]

/** 진행 중 세션을 끝내고 기록한다. 호출하는 쪽의 트랜잭션 안에서 실행한다. */
async function finalize(live: LiveSession, now: number): Promise<WorkSession | null> {
  const fresh = now - live.lastSeenAt <= STALE_MS
  const end = Math.max(live.startedAt, fresh ? now : live.lastSeenAt)
  await db.liveSession.delete('live')
  const duration = end - live.startedAt
  if (duration < MIN_SESSION_MS) return null
  // 카운터가 그사이 삭제되었다면 연결 없이 남긴다
  const exists = await db.counters.get(live.counterId)
  const session: WorkSession = {
    id: live.sessionId,
    counterId: exists ? live.counterId : null,
    counterName: exists?.name ?? live.counterName,
    date: localDate(live.startedAt),
    startTime: live.startedAt,
    endTime: end,
    duration,
    auto: true,
    edited: false,
    createdAt: now,
    updatedAt: now,
  }
  await db.workSessions.put(session)
  return session
}

// 같은 탭 안의 호출 순서를 그대로 지키기 위한 직렬 큐
let queue: Promise<unknown> = Promise.resolve()
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn)
  queue = run.catch(() => undefined)
  return run
}

export function getLiveSession(): Promise<LiveSession | null> {
  return db.liveSession.get('live').then((l) => l ?? null)
}

/**
 * 카운터 측정 시작. 진행 중인 세션이 있으면(다른 카운터든 같은 카운터든) 먼저 끝내고 저장한 뒤 새로 시작한다.
 * 완료된 카운터나 없는 카운터는 측정하지 않는다(null).
 */
export function startAutoSession(counterId: string, now = Date.now()): Promise<string | null> {
  return serial(() =>
    db.transaction('rw', tables(), async () => {
      const counter = await db.counters.get(counterId)
      const live = await db.liveSession.get('live')
      if (live) await finalize(live, now)
      if (!counter || counter.completedAt) return null
      const sessionId = newId()
      await db.liveSession.put({ id: 'live', sessionId, counterId, counterName: counter.name, startedAt: now, lastSeenAt: now })
      return sessionId
    }),
  )
}

/** 측정 종료. 세션 id가 현재 진행 중인 세션과 같을 때만 저장한다. 여러 번 불려도 한 번만 저장된다. */
export function endAutoSession(sessionId: string, now = Date.now()): Promise<WorkSession | null> {
  return serial(() =>
    db.transaction('rw', tables(), async () => {
      const live = await db.liveSession.get('live')
      if (!live || live.sessionId !== sessionId) return null
      return finalize(live, now)
    }),
  )
}

/**
 * 화면에 보이는 동안 주기적으로 부른다. 지금 진행 중인 세션 id를 돌려준다.
 * - 오래 소식이 없었다면(앱이 멈춰 있었다면) 그 전까지를 저장하고 새 세션을 시작한다.
 * - 세션이 이미 끝났거나 다른 세션으로 바뀌었다면 null.
 */
export function heartbeat(sessionId: string, now = Date.now()): Promise<string | null> {
  return serial(() =>
    db.transaction('rw', tables(), async () => {
      const live = await db.liveSession.get('live')
      if (!live || live.sessionId !== sessionId) return null
      if (now - live.lastSeenAt > STALE_MS) {
        await finalize(live, now)
        const next = newId()
        await db.liveSession.put({ ...live, sessionId: next, startedAt: now, lastSeenAt: now })
        return next
      }
      await db.liveSession.update('live', { lastSeenAt: now })
      return sessionId
    }),
  )
}

/** 앱 시작 시: 지난번에 끝나지 않은 세션이 있으면 마지막 확인 시각까지만 기록하고 정리한다. */
export function recoverLiveSession(now = Date.now()): Promise<WorkSession | null> {
  return serial(() =>
    db.transaction('rw', tables(), async () => {
      const live = await db.liveSession.get('live')
      if (!live) return null
      return finalize(live, now)
    }),
  )
}

/** 특정 카운터의 진행 중 세션을 끝낸다 (완료 처리, 삭제 직전). */
export async function endLiveFor(counterId: string, now = Date.now()): Promise<void> {
  const live = await db.liveSession.get('live')
  if (live && live.counterId === counterId) await endAutoSession(live.sessionId, now)
}

// ───────────── 기록 수정, 삭제 ─────────────

export class WorkTimeError extends Error {}

/** 시작, 종료 시각을 고친다. 소요 시간은 종료 - 시작으로 다시 계산하고, 날짜는 시작 시각 기준으로 바뀐다. */
export async function updateSessionTimes(id: string, startTime: number, endTime: number): Promise<void> {
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) throw new WorkTimeError('시각을 확인해 주세요.')
  const duration = endTime - startTime
  if (duration <= 0) throw new WorkTimeError('종료 시각은 시작 시각보다 늦어야 해요.')
  if (duration > 24 * 3_600_000) throw new WorkTimeError('한 기록은 24시간을 넘을 수 없어요.')
  const now = Date.now()
  const n = await db.workSessions.update(id, { startTime, endTime, duration, date: localDate(startTime), edited: true, updatedAt: now })
  if (!n) throw new WorkTimeError('기록을 찾을 수 없어요.')
}

export async function deleteSession(id: string): Promise<void> {
  await db.workSessions.delete(id)
}
