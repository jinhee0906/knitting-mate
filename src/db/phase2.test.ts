import { describe, expect, it } from 'vitest'
import { createCounter, deleteCounter, duplicateCounter, increment } from './counters'
import { db } from './db'
import { addRepeatRule, changeCompleted, listRepeatRules, updateRepeatRule } from './repeats'
import { dailyTotals, elapsedMs, getActiveTimer, pauseTimer, resumeTimer, startTimer, stopTimer } from './timer'

const base = { name: '목도리', targetRow: null, startRow: 0, memo: '', color: '#A28D75' }
const rule = { interval: 4, description: '1코 늘림', totalRepeats: 3, startRow: 0, memo: '' }

describe('반복 구간 저장', () => {
  it('카운터별로 저장되고 단수 기록과 분리된다', async () => {
    const a = await createCounter(base)
    const b = await createCounter(base)
    await addRepeatRule(a.id, rule)
    await increment(a.id)
    expect(await listRepeatRules(a.id)).toHaveLength(1)
    expect(await listRepeatRules(b.id)).toHaveLength(0)
    expect((await db.counters.get(a.id))!.currentRow).toBe(1)
    expect((await listRepeatRules(a.id))[0].completedRepeats).toBe(0)
  })
  it('완료 체크는 0~총 횟수 범위를 지킨다', async () => {
    const c = await createCounter(base)
    const r = await addRepeatRule(c.id, rule)
    for (let i = 0; i < 5; i++) await changeCompleted(r.id, 1)
    expect((await db.repeatRules.get(r.id))!.completedRepeats).toBe(3)
    for (let i = 0; i < 5; i++) await changeCompleted(r.id, -1)
    expect((await db.repeatRules.get(r.id))!.completedRepeats).toBe(0)
  })
  it('수정 시 총 횟수가 줄면 완료 수도 맞춘다', async () => {
    const c = await createCounter(base)
    const r = await addRepeatRule(c.id, rule)
    await changeCompleted(r.id, 1)
    await changeCompleted(r.id, 1)
    await updateRepeatRule(r.id, { ...rule, totalRepeats: 1 })
    expect((await db.repeatRules.get(r.id))!.completedRepeats).toBe(1)
  })
  it('잘못된 입력은 거부한다', async () => {
    const c = await createCounter(base)
    await expect(addRepeatRule(c.id, { ...rule, interval: 0 })).rejects.toThrow()
    await expect(addRepeatRule(c.id, { ...rule, description: ' ' })).rejects.toThrow()
    await expect(addRepeatRule(c.id, { ...rule, totalRepeats: 0 })).rejects.toThrow()
  })
  it('카운터 복제 시 반복 설정도 복사되고(완료 0), 삭제 시 함께 지워진다', async () => {
    const c = await createCounter(base)
    const r = await addRepeatRule(c.id, rule)
    await changeCompleted(r.id, 1)
    const copy = await duplicateCounter(c.id)
    const copied = await listRepeatRules(copy.id)
    expect(copied).toHaveLength(1)
    expect(copied[0].completedRepeats).toBe(0)
    await deleteCounter(c.id)
    expect(await listRepeatRules(c.id)).toHaveLength(0)
    expect(await listRepeatRules(copy.id)).toHaveLength(1)
  })
})

describe('타이머', () => {
  const T0 = new Date(2026, 11, 10, 21, 0, 0).getTime()
  it('시작-일시정지-재시작-종료 시간이 정확하다', async () => {
    await startTimer(null, T0)
    await pauseTimer(T0 + 10 * 60_000) // 10분
    expect(elapsedMs(await getActiveTimer(), T0 + 50 * 60_000)).toBe(10 * 60_000) // 일시정지 중에는 늘지 않음
    await resumeTimer(T0 + 20 * 60_000)
    expect(elapsedMs(await getActiveTimer(), T0 + 25 * 60_000)).toBe(15 * 60_000)
    const s = await stopTimer(T0 + 30 * 60_000)
    expect(s!.duration).toBe(20 * 60_000)
    expect(s!.startTime).toBe(T0)
    expect(s!.endTime).toBe(T0 + 30 * 60_000)
    expect(s!.date).toBe('2026-12-10')
    expect(await getActiveTimer()).toBeNull()
  })
  it('새로고침(DB에서 다시 읽기) 후에도 경과 시간이 이어진다', async () => {
    await startTimer(null, T0)
    // 앱이 꺼졌다 다시 열린 상황: 메모리 없이 DB 값만으로 계산
    const reloaded = await db.activeTimer.get('active')
    expect(elapsedMs(reloaded, T0 + 3_600_000)).toBe(3_600_000)
  })
  it('타이머는 하나만 진행된다', async () => {
    await startTimer(null, T0)
    await expect(startTimer(null, T0)).rejects.toThrow()
  })
  it('일시정지/재시작을 두 번 눌러도 시간이 틀어지지 않는다', async () => {
    await startTimer(null, T0)
    await pauseTimer(T0 + 1000)
    await pauseTimer(T0 + 5000)
    await resumeTimer(T0 + 6000)
    await resumeTimer(T0 + 9000)
    expect(elapsedMs(await getActiveTimer(), T0 + 10_000)).toBe(5000)
  })
  it('카운터에 연결되고, 카운터 삭제 시 기록은 남고 연결만 풀린다', async () => {
    const c = await createCounter(base)
    await startTimer(c.id, T0)
    await stopTimer(T0 + 60_000)
    await deleteCounter(c.id)
    const all = await db.workSessions.toArray()
    expect(all).toHaveLength(1)
    expect(all[0].counterId).toBeNull()
  })
  it('날짜별 누적 시간', () => {
    const totals = dailyTotals([
      { id: '1', counterId: null, date: '2026-12-09', startTime: 0, endTime: 0, duration: 1000 },
      { id: '2', counterId: null, date: '2026-12-10', startTime: 0, endTime: 0, duration: 2000 },
      { id: '3', counterId: null, date: '2026-12-09', startTime: 0, endTime: 0, duration: 3000 },
    ])
    expect(totals).toEqual([
      { date: '2026-12-10', totalMs: 2000, count: 1 },
      { date: '2026-12-09', totalMs: 4000, count: 2 },
    ])
  })
})
