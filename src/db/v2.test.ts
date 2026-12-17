import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { localDate } from '../lib/calc'
import { computeStats, splitByDay } from '../lib/worktime'
import { createBackup, restoreBackup, validateBackup } from './backup'
import {
  completeCounter,
  createCounter,
  deleteCounter,
  increment,
  moveCounters,
  reorderCounters,
  sortCounters,
  uncompleteCounter,
} from './counters'
import { db, KnittingDB } from './db'
import { createFolder, deleteFolder, folderCounts, updateFolder } from './folders'
import { listUpgradeSnapshots, snapshotBeforeUpgrade, upgradeBackupDb } from './migration'
import { linkPattern } from './records'
import type { WorkSession } from './types'
import {
  endAutoSession,
  heartbeat,
  HEARTBEAT_MS,
  MIN_SESSION_MS,
  recoverLiveSession,
  STALE_MS,
  startAutoSession,
  updateSessionTimes,
  deleteSession,
} from './worktime'

/** 화면에 보이는 동안처럼 from~to 사이에 heartbeat를 보낸다. 바뀐 세션 id를 돌려준다. */
async function alive(sid: string, from: number, to: number): Promise<string> {
  let id = sid
  for (let t = from + HEARTBEAT_MS; t <= to; t += HEARTBEAT_MS) id = (await heartbeat(id, t)) ?? id
  return id
}

const base = { name: '겨울 목도리', targetRow: 10, startRow: 0, memo: '', color: '#A28D75' }
const MIN = 60_000
const T0 = new Date(2026, 11, 17, 10, 0, 0).getTime() // 2026-12-17 10:00 (기기 시간대)

const V1_SCHEMA = {
  counters: 'id, lastUsedAt, createdAt',
  counterHistory: 'id, counterId, createdAt, [counterId+createdAt]',
  repeatRules: 'id, counterId',
  patterns: 'id, counterId, updatedAt',
  yarns: 'id, updatedAt',
  counterYarns: 'id, counterId, yarnId',
  needles: 'id, type, updatedAt',
  counterNeedles: 'id, counterId, needleId',
  workSessions: 'id, counterId, date, startTime',
  activeTimer: 'id',
  journals: 'id, counterId, date',
  photos: 'id, journalId',
  settings: 'id',
}

describe('DB 업그레이드 v1 → v2', () => {
  it('기존 카운터와 기록을 보존하고 새 필드를 채운다 (폴더 미지정, 진행 중)', async () => {
    const name = `mig-${Math.random()}`
    const old = new Dexie(name)
    old.version(1).stores(V1_SCHEMA)
    await old.open()
    await old.table('counters').add({ id: 'c1', name: '스웨터', targetRow: 100, startRow: 0, currentRow: 42, memo: 'm', color: '#A28D75', createdAt: 1, updatedAt: 2, lastUsedAt: 3 })
    await old.table('counterHistory').add({ id: 'h1', counterId: 'c1', previousRow: 41, currentRow: 42, actionType: 'increment', createdAt: 5 })
    await old.table('workSessions').add({ id: 's1', counterId: 'c1', date: '2026-01-01', startTime: 100, endTime: 700, duration: 500 })
    await old.table('patterns').add({ id: 'p1', counterId: 'c1', title: '도안', content: '', steps: [], sections: [], createdAt: 1, updatedAt: 1 })
    old.close()

    const fresh = new KnittingDB(name)
    const c = (await fresh.counters.get('c1'))!
    expect(c.currentRow).toBe(42)
    expect(c.folderId).toBeNull()
    expect(c.completedAt).toBeNull()
    expect(c.sortOrder).toBeNull()
    expect(await fresh.counterHistory.count()).toBe(1)
    expect((await fresh.patterns.get('p1'))!.counterId).toBe('c1')
    const s = (await fresh.workSessions.get('s1'))!
    expect(s).toMatchObject({ duration: 500, counterName: '스웨터', auto: false, edited: false, createdAt: 700 })
    expect(await fresh.folders.count()).toBe(0)
    fresh.close()
  })

  it('업그레이드 전 보관본을 백업 파일 형식으로 남기고, 이미 최신이면 만들지 않는다', async () => {
    await upgradeBackupDb.snapshots.clear()
    const name = `snap-${Math.random()}`
    const old = new Dexie(name)
    old.version(1).stores(V1_SCHEMA)
    await old.open()
    await old.table('counters').add({ id: 'c1', name: '스웨터', targetRow: null, startRow: 0, currentRow: 3, memo: '', color: '#A28D75', createdAt: 1, updatedAt: 1, lastUsedAt: 1 })
    old.close()
    expect(await snapshotBeforeUpgrade(2, new Date(), name)).toBe(true)
    const [snap] = await listUpgradeSnapshots()
    const v = validateBackup(snap.json)
    expect(v.ok).toBe(true)
    expect(v.available.counters).toBe(true)
    expect(v.backup!.data.counters![0]).toMatchObject({ id: 'c1', currentRow: 3 })
    // 업그레이드 후에는 다시 만들지 않는다
    const upgraded = new KnittingDB(name)
    await upgraded.open()
    upgraded.close()
    expect(await snapshotBeforeUpgrade(2, new Date(), name)).toBe(false)
  })
})

describe('자동 작업 시간', () => {
  it('진입하면 시작, 이탈하면 종료하고 타임스탬프 차이로 저장한다', async () => {
    const c = await createCounter(base)
    const sid = (await startAutoSession(c.id, T0))!
    expect(sid).toBeTruthy()
    expect((await db.liveSession.get('live'))!.counterId).toBe(c.id)
    await alive(sid, T0, T0 + 5 * MIN)
    const s = (await endAutoSession(sid, T0 + 5 * MIN))!
    expect(s).toMatchObject({ id: sid, counterId: c.id, counterName: '겨울 목도리', duration: 5 * MIN, auto: true, edited: false, date: localDate(T0) })
    expect(await db.liveSession.count()).toBe(0)
  })

  it('종료가 여러 번 불려도 한 번만 저장된다 (멱등)', async () => {
    const c = await createCounter(base)
    const sid = (await startAutoSession(c.id, T0))!
    await alive(sid, T0, T0 + MIN)
    await Promise.all([endAutoSession(sid, T0 + MIN), endAutoSession(sid, T0 + MIN), endAutoSession(sid, T0 + 2 * MIN)])
    expect(await db.workSessions.count()).toBe(1)
    expect((await db.workSessions.get(sid))!.duration).toBe(MIN)
  })

  it('다시 들어오면 새 세션을 만들고 누적 시간에 합산된다', async () => {
    const c = await createCounter(base)
    const a = (await startAutoSession(c.id, T0))!
    await alive(a, T0, T0 + MIN)
    await endAutoSession(a, T0 + MIN)
    const b = (await startAutoSession(c.id, T0 + 10 * MIN))!
    await alive(b, T0 + 10 * MIN, T0 + 13 * MIN)
    await endAutoSession(b, T0 + 13 * MIN)
    expect(a).not.toBe(b)
    const stats = computeStats(await db.workSessions.toArray(), await db.counters.toArray(), T0 + 20 * MIN)
    expect(stats.totalMs).toBe(4 * MIN)
    expect(stats.byCounter[0].ms).toBe(4 * MIN)
  })

  it('다른 카운터로 바꾸면 이전 세션을 먼저 저장하고 하나만 측정한다', async () => {
    const a = await createCounter(base)
    const b = await createCounter({ ...base, name: '모자' })
    const sa = (await startAutoSession(a.id, T0))!
    await alive(sa, T0, T0 + 2 * MIN)
    const sb = (await startAutoSession(b.id, T0 + 2 * MIN))!
    expect((await db.liveSession.toArray()).map((l) => l.counterId)).toEqual([b.id])
    expect((await db.workSessions.get(sa))!.duration).toBe(2 * MIN)
    // 이전 화면의 늦은 종료 호출은 새 세션에 영향을 주지 않는다
    expect(await endAutoSession(sa, T0 + 3 * MIN)).toBeNull()
    expect((await db.liveSession.get('live'))!.sessionId).toBe(sb)
  })

  it('같은 카운터를 연달아 시작해도 진행 중 세션은 하나뿐이고, 이전 화면의 종료 호출은 무시된다', async () => {
    const c = await createCounter(base)
    const a = (await startAutoSession(c.id, T0))!
    const b = (await startAutoSession(c.id, T0 + 1000))!
    expect(await db.liveSession.count()).toBe(1)
    expect(await endAutoSession(a, T0 + 2000)).toBeNull()
    expect((await db.liveSession.get('live'))!.sessionId).toBe(b)
  })

  it('너무 짧은 세션은 기록하지 않는다', async () => {
    const c = await createCounter(base)
    const sid = (await startAutoSession(c.id, T0))!
    expect(await endAutoSession(sid, T0 + MIN_SESSION_MS - 1)).toBeNull()
    expect(await db.workSessions.count()).toBe(0)
  })

  it('완료된 카운터는 측정하지 않는다', async () => {
    const c = await createCounter(base)
    await completeCounter(c.id)
    expect(await startAutoSession(c.id, T0)).toBeNull()
  })

  it('강제 종료 후 다음 실행: 마지막 확인 시각까지만 기록한다 (백그라운드 시간 제외)', async () => {
    const c = await createCounter(base)
    const sid = (await startAutoSession(c.id, T0))!
    await heartbeat(sid, T0 + HEARTBEAT_MS)
    await heartbeat(sid, T0 + 2 * HEARTBEAT_MS) // 20초 뒤 앱이 죽었다고 가정
    const s = (await recoverLiveSession(T0 + 3 * 3_600_000))! // 3시간 뒤 다시 실행
    expect(s.duration).toBe(2 * HEARTBEAT_MS)
    expect(s.endTime).toBe(T0 + 2 * HEARTBEAT_MS)
    expect(await db.liveSession.count()).toBe(0)
    expect(await recoverLiveSession()).toBeNull()
  })

  it('이벤트 없이 앱이 멈췄다가 돌아오면 멈춘 시간을 빼고 새 세션으로 이어 간다', async () => {
    const c = await createCounter(base)
    const sid = (await startAutoSession(c.id, T0))!
    await alive(sid, T0, T0 + MIN)
    const next = (await heartbeat(sid, T0 + MIN + STALE_MS + 60_000))!
    expect(next).not.toBe(sid)
    expect((await db.workSessions.get(sid))!.duration).toBe(MIN)
    const live = (await db.liveSession.get('live'))!
    expect(live.startedAt).toBe(T0 + MIN + STALE_MS + 60_000)
  })

  it('백그라운드 전환(종료) 후 복귀(시작)해도 중복 집계되지 않는다', async () => {
    const c = await createCounter(base)
    const a = (await startAutoSession(c.id, T0))!
    await alive(a, T0, T0 + 3 * MIN)
    await endAutoSession(a, T0 + 3 * MIN) // 화면 잠금
    await endAutoSession(a, T0 + 3 * MIN) // pagehide도 이어서 옴
    const b = (await startAutoSession(c.id, T0 + 60 * MIN))! // 1시간 뒤 복귀
    await alive(b, T0 + 60 * MIN, T0 + 62 * MIN)
    await endAutoSession(b, T0 + 62 * MIN)
    const all = await db.workSessions.toArray()
    expect(all.reduce((s, x) => s + x.duration, 0)).toBe(5 * MIN)
  })

  it('측정 중에 카운터를 삭제해도 기록은 연결 없이 남는다', async () => {
    const c = await createCounter(base)
    const t = Date.now() - 2 * MIN
    const sid = (await startAutoSession(c.id, t))!
    await alive(sid, t, Date.now())
    await deleteCounter(c.id)
    const s = (await db.workSessions.get(sid))!
    expect(s.counterId).toBeNull()
    expect(s.counterName).toBe('겨울 목도리')
  })

  it('기록 수정: 시각을 바꾸면 소요 시간과 날짜가 다시 계산되고 수정 표시가 붙는다', async () => {
    const c = await createCounter(base)
    const sid = (await startAutoSession(c.id, T0))!
    await alive(sid, T0, T0 + 10 * MIN)
    await endAutoSession(sid, T0 + 10 * MIN)
    const newStart = T0 - 86_400_000
    await updateSessionTimes(sid, newStart, newStart + 30 * MIN)
    const s = (await db.workSessions.get(sid))!
    expect(s).toMatchObject({ duration: 30 * MIN, edited: true, auto: true, date: localDate(newStart) })
    await expect(updateSessionTimes(sid, T0, T0 - 1)).rejects.toThrow()
    const stats = computeStats(await db.workSessions.toArray(), await db.counters.toArray(), T0)
    expect(stats.todayMs).toBe(0)
    expect(stats.totalMs).toBe(30 * MIN)
    await deleteSession(sid)
    expect(computeStats(await db.workSessions.toArray(), [], T0).totalMs).toBe(0)
  })
})

describe('작업 시간 통계', () => {
  const sess = (start: number, minutes: number, counterId: string | null = 'c1', extra: Partial<WorkSession> = {}): WorkSession => ({
    id: `${start}`,
    counterId,
    counterName: '',
    date: localDate(start),
    startTime: start,
    endTime: start + minutes * MIN,
    duration: minutes * MIN,
    auto: true,
    edited: false,
    createdAt: 0,
    updatedAt: 0,
    ...extra,
  })

  it('자정을 넘긴 세션은 날짜별로 나눈다', () => {
    const start = new Date(2026, 11, 16, 23, 30).getTime()
    const parts = splitByDay(sess(start, 90))
    expect(parts).toEqual([
      { date: '2026-12-16', ms: 30 * MIN },
      { date: '2026-12-17', ms: 60 * MIN },
    ])
  })

  it('일시정지가 있던 이전 타이머 기록은 비율대로 나눈다', () => {
    const start = new Date(2026, 11, 16, 23, 0).getTime()
    const parts = splitByDay({ startTime: start, endTime: start + 120 * MIN, duration: 60 * MIN })
    expect(parts.map((p) => p.ms)).toEqual([30 * MIN, 30 * MIN])
  })

  it('오늘, 주간, 월간, 평균, 가장 오래 작업한 작품 (완료 작품 포함)', () => {
    const now = new Date(2026, 11, 17, 21, 0).getTime() // 목요일
    const sessions = [
      sess(new Date(2026, 11, 17, 9, 0).getTime(), 30, 'c1'), // 오늘
      sess(new Date(2026, 11, 14, 9, 0).getTime(), 60, 'c2'), // 이번 주 월요일
      sess(new Date(2026, 11, 13, 9, 0).getTime(), 45, 'c2'), // 지난 일요일 (이번 달)
      sess(new Date(2026, 10, 30, 9, 0).getTime(), 15, null, { counterName: '' }), // 지난달
    ]
    const counters = [
      { id: 'c1', name: '목도리', completedAt: null },
      { id: 'c2', name: '스웨터', completedAt: 123 },
    ]
    const st = computeStats(sessions, counters, now)
    expect(st.totalMs).toBe(150 * MIN)
    expect(st.todayMs).toBe(30 * MIN)
    expect(st.weekMs).toBe(90 * MIN)
    expect(st.monthMs).toBe(135 * MIN)
    expect(st.activeDays).toBe(4)
    expect(st.avgPerDayMs).toBe(Math.round((150 * MIN) / 4))
    expect(st.top).toMatchObject({ name: '스웨터', ms: 105 * MIN, completed: true })
    expect(st.byDate[0]).toEqual({ date: '2026-12-17', ms: 30 * MIN })
    // 날짜별 합 = 전체
    expect(st.byDate.reduce((a, d) => a + d.ms, 0)).toBe(st.totalMs)
  })
})

describe('폴더', () => {
  it('만들고, 이름·색상·아이콘을 바꿀 수 있다', async () => {
    const f = await createFolder({ name: ' 겨울 소품 ', color: '#9AA58A', icon: 'mitten' })
    expect(f.name).toBe('겨울 소품')
    await updateFolder(f.id, { name: '선물', color: '#C08F87', icon: 'hat' })
    expect(await db.folders.get(f.id)).toMatchObject({ name: '선물', color: '#C08F87', icon: 'hat' })
    await expect(createFolder({ name: '  ', color: '', icon: '' })).rejects.toThrow()
  })

  it('하나씩, 여러 개 한꺼번에, 폴더 사이, 전체 목록으로 옮겨도 데이터가 그대로다', async () => {
    const a = await createCounter(base)
    const b = await createCounter({ ...base, name: '모자' })
    await increment(a.id)
    await linkPattern('p-none', a.id).catch(() => undefined)
    const f1 = await createFolder({ name: 'A', color: '', icon: 'basket' })
    const f2 = await createFolder({ name: 'B', color: '', icon: 'basket' })
    await moveCounters([a.id], f1.id)
    expect((await db.counters.get(a.id))!.folderId).toBe(f1.id)
    await moveCounters([a.id, b.id], f2.id)
    expect((await db.counters.where('folderId').equals(f2.id).count())).toBe(2)
    await moveCounters([b.id], null)
    const moved = (await db.counters.get(a.id))!
    expect(moved.currentRow).toBe(1)
    expect(moved.targetRow).toBe(10)
    expect((await db.counters.get(b.id))!.folderId).toBeNull()
    await expect(moveCounters([a.id], 'nope')).rejects.toThrow()
  })

  it('폴더를 지우면 안의 카운터는 폴더 미지정으로 남고 연결 데이터도 그대로다', async () => {
    const a = await createCounter(base)
    await increment(a.id)
    await db.patterns.add({ id: 'p1', counterId: a.id, title: '도안', content: '', steps: [], sections: [], createdAt: 1, updatedAt: 1 })
    const f = await createFolder({ name: 'A', color: '', icon: 'basket' })
    await moveCounters([a.id], f.id)
    await completeCounter(a.id)
    expect(await folderCounts(f.id)).toEqual({ active: 0, completed: 1 })
    expect(await deleteFolder(f.id)).toBe(1)
    const c = (await db.counters.get(a.id))!
    expect(c.folderId).toBeNull()
    expect(c.currentRow).toBe(1)
    expect((await db.patterns.get('p1'))!.counterId).toBe(a.id)
    expect(await db.counterHistory.where('counterId').equals(a.id).count()).toBe(1)
  })

  it('새 카운터를 폴더 안에 만들 수 있다', async () => {
    const f = await createFolder({ name: 'A', color: '', icon: 'basket' })
    const c = await createCounter({ ...base, folderId: f.id })
    expect(c.folderId).toBe(f.id)
    const d = await createCounter({ ...base, folderId: 'gone' })
    expect(d.folderId).toBeNull()
  })
})

describe('완료 작품', () => {
  it('완료 처리하면 데이터는 그대로이고, 복구하면 같은 카운터가 진행 중으로 돌아온다', async () => {
    const c = await createCounter(base)
    await increment(c.id)
    await increment(c.id)
    const t = Date.now() - 3 * MIN
    const sid = (await startAutoSession(c.id, t))!
    await alive(sid, t, Date.now())
    await completeCounter(c.id)
    // 완료 처리할 때 진행 중 측정이 저장된다
    expect((await db.workSessions.get(sid))!.counterId).toBe(c.id)
    expect(await db.liveSession.count()).toBe(0)
    const done = (await db.counters.get(c.id))!
    expect(done.completedAt).not.toBeNull()
    expect(done.currentRow).toBe(2)
    // 완료 작품 시간도 전체 통계에 들어간다
    const st = computeStats(await db.workSessions.toArray(), await db.counters.toArray())
    expect(st.totalMs).toBeGreaterThanOrEqual(3 * MIN - 1000)
    expect(st.byCounter[0].completed).toBe(true)

    await uncompleteCounter(c.id)
    const back = (await db.counters.get(c.id))!
    expect(back.completedAt).toBeNull()
    expect(back.currentRow).toBe(2)
    expect(await db.counters.count()).toBe(1)
    expect(await db.counterHistory.where('counterId').equals(c.id).count()).toBe(2)
  })

  it('복구할 때 폴더가 사라졌으면 폴더 미지정으로 돌아온다', async () => {
    const c = await createCounter(base)
    const f = await createFolder({ name: 'A', color: '', icon: 'basket' })
    await moveCounters([c.id], f.id)
    await completeCounter(c.id)
    await db.folders.delete(f.id)
    await uncompleteCounter(c.id)
    expect((await db.counters.get(c.id))!.folderId).toBeNull()
  })
})

describe('정렬', () => {
  it('최근 사용순과 직접 정렬', async () => {
    const list = [
      { id: 'a', lastUsedAt: 1, sortOrder: null },
      { id: 'b', lastUsedAt: 3, sortOrder: null },
      { id: 'c', lastUsedAt: 2, sortOrder: null },
    ]
    expect(sortCounters(list, 'recent').map((x) => x.id)).toEqual(['b', 'c', 'a'])
    expect(sortCounters([{ ...list[0], sortOrder: 0 }, list[1], list[2]], 'manual').map((x) => x.id)).toEqual(['a', 'b', 'c'])
  })

  it('직접 정렬을 저장하고, 일부(폴더 화면)만 바꿔도 다른 카운터 자리는 그대로다', async () => {
    const a = await createCounter({ ...base, name: 'a' })
    const b = await createCounter({ ...base, name: 'b' })
    const c = await createCounter({ ...base, name: 'c' })
    await reorderCounters([a.id, b.id, c.id])
    const ids = async () => sortCounters(await db.counters.toArray(), 'manual').map((x) => x.name)
    expect(await ids()).toEqual(['a', 'b', 'c'])
    await reorderCounters([c.id, a.id]) // a, c만 보이는 화면에서 순서를 바꿈
    expect(await ids()).toEqual(['c', 'b', 'a'])
    // 직접 정렬 중 새로 만든 카운터는 맨 위
    await createCounter({ ...base, name: 'new' })
    expect((await ids())[0]).toBe('new')
  })
})

describe('백업 호환', () => {
  it('새 데이터(폴더, 작업 시간, 완료, 정렬 설정)가 백업과 복원 후에도 그대로다', async () => {
    const c = await createCounter(base)
    const f = await createFolder({ name: '선물', color: '#9AA58A', icon: 'hat' })
    await moveCounters([c.id], f.id)
    const sid = (await startAutoSession(c.id, T0))!
    await alive(sid, T0, T0 + 5 * MIN)
    await endAutoSession(sid, T0 + 5 * MIN)
    await completeCounter(c.id)
    await reorderCounters([c.id])
    await db.settings.put({ id: 'app', theme: 'light', soundEnabled: true, keepScreenOn: true, lastBackupAt: null, counterSort: 'manual' })
    const text = JSON.stringify(await createBackup())
    await Promise.all(db.tables.map((t) => t.clear()))
    const v = validateBackup(text)
    expect(v.ok).toBe(true)
    await restoreBackup(v.backup!, ['counters', 'timer', 'settings'])
    const back = (await db.counters.get(c.id))!
    expect(back.folderId).toBe(f.id)
    expect(back.completedAt).not.toBeNull()
    expect(back.sortOrder).toBe(0)
    expect((await db.folders.get(f.id))!.icon).toBe('hat')
    expect((await db.workSessions.get(sid))!.auto).toBe(true)
    expect((await db.settings.get('app'))!.counterSort).toBe('manual')
  })

  it('이전 버전 백업(폴더, 새 필드 없음)도 복원되고 카운터는 폴더 미지정이 된다', async () => {
    const oldBackup = {
      app: 'knitting-mate',
      formatVersion: 1,
      schemaVersion: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      counts: {},
      data: {
        counters: [{ id: 'c1', name: '옛 카운터', targetRow: null, startRow: 0, currentRow: 7, memo: '', color: '#A28D75', createdAt: 1, updatedAt: 1, lastUsedAt: 1 }],
        counterHistory: [],
        repeatRules: [],
        workSessions: [{ id: 's1', counterId: 'c1', date: '2026-01-01', startTime: 0, endTime: 60_000, duration: 60_000 }],
        activeTimer: [],
        settings: [{ id: 'app', theme: 'dark', soundEnabled: true, keepScreenOn: true, lastBackupAt: null }],
      },
    }
    const v = validateBackup(JSON.stringify(oldBackup))
    expect(v.ok).toBe(true)
    expect(v.available.counters).toBe(true)
    await restoreBackup(v.backup!, ['counters', 'timer', 'settings'])
    expect(await db.counters.get('c1')).toMatchObject({ currentRow: 7, folderId: null, completedAt: null, sortOrder: null })
    expect(await db.workSessions.get('s1')).toMatchObject({ counterName: '옛 카운터', auto: false, edited: false })
    // 정렬 설정이 없으면 기본(최근 사용순)
    const { getSettings } = await import('./settings')
    expect((await getSettings()).counterSort).toBe('recent')
  })
})
