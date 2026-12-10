import { describe, expect, it } from 'vitest'
import { db, newId } from './db'
import {
  createCounter,
  decrement,
  deleteCounter,
  duplicateCounter,
  getHistory,
  getProgress,
  increment,
  resetCounter,
  restoreToHistory,
  updateCounter,
} from './counters'

const base = { name: '겨울 목도리', targetRow: 10, startRow: 0, memo: '', color: '#A28D75' }

describe('카운터 생성', () => {
  it('여러 카운터를 만들 수 있고 시작 단수가 현재 단수가 된다', async () => {
    const a = await createCounter(base)
    const b = await createCounter({ ...base, name: '소매', startRow: 5 })
    expect(await db.counters.count()).toBe(2)
    expect(a.currentRow).toBe(0)
    expect(b.currentRow).toBe(5)
  })

  it('이름이 비면 거부한다', async () => {
    await expect(createCounter({ ...base, name: '   ' })).rejects.toThrow()
  })

  it('목표 단수 0 이하는 거부하고, 비워 두면 null', async () => {
    await expect(createCounter({ ...base, targetRow: 0 })).rejects.toThrow()
    const c = await createCounter({ ...base, targetRow: null })
    expect(c.targetRow).toBeNull()
  })
})

describe('+1 / -1', () => {
  it('정확하게 증가하고 감소한다', async () => {
    const c = await createCounter(base)
    await increment(c.id)
    await increment(c.id)
    await increment(c.id)
    await decrement(c.id)
    expect((await db.counters.get(c.id))!.currentRow).toBe(2)
  })

  it('0 미만으로 내려가지 않고, 의미 없는 -1은 이력을 남기지 않는다', async () => {
    const c = await createCounter(base)
    await decrement(c.id)
    expect((await db.counters.get(c.id))!.currentRow).toBe(0)
    expect(await getHistory(c.id)).toHaveLength(0)
  })

  it('카운터끼리 단수가 독립적이다', async () => {
    const a = await createCounter(base)
    const b = await createCounter({ ...base, name: '소매' })
    await increment(a.id)
    await increment(a.id)
    await increment(b.id)
    expect((await db.counters.get(a.id))!.currentRow).toBe(2)
    expect((await db.counters.get(b.id))!.currentRow).toBe(1)
    expect(await getHistory(a.id)).toHaveLength(2)
    expect(await getHistory(b.id)).toHaveLength(1)
  })

  it('목표를 넘겨도 실제 단수는 계속 기록된다', async () => {
    const c = await createCounter({ ...base, targetRow: 2 })
    for (let i = 0; i < 4; i++) await increment(c.id)
    expect((await db.counters.get(c.id))!.currentRow).toBe(4)
  })

  it('빠르게 연속으로 눌러도 누락되지 않는다', async () => {
    const c = await createCounter(base)
    await Promise.all(Array.from({ length: 30 }, () => increment(c.id)))
    expect((await db.counters.get(c.id))!.currentRow).toBe(30)
    expect(await getHistory(c.id)).toHaveLength(30)
  })
})

describe('변경 이력과 복구', () => {
  it('모든 변경이 이전/이후 단수와 유형으로 기록된다', async () => {
    const c = await createCounter({ ...base, startRow: 3 })
    await increment(c.id)
    await decrement(c.id)
    await increment(c.id)
    await resetCounter(c.id)
    const h = (await getHistory(c.id)).reverse()
    expect(h.map((x) => [x.actionType, x.previousRow, x.currentRow])).toEqual([
      ['increment', 3, 4],
      ['decrement', 4, 3],
      ['increment', 3, 4],
      ['reset', 4, 3],
    ])
  })

  it('초기화해도 기존 이력은 남는다', async () => {
    const c = await createCounter(base)
    await increment(c.id)
    await increment(c.id)
    await resetCounter(c.id)
    expect((await db.counters.get(c.id))!.currentRow).toBe(0)
    expect(await getHistory(c.id)).toHaveLength(3)
  })

  it('원하는 시점으로 복구하고, 복구도 새 이력으로 남으며 기존 이력은 지우지 않는다', async () => {
    const c = await createCounter(base)
    for (let i = 0; i < 5; i++) await increment(c.id)
    const h = (await getHistory(c.id)).reverse()
    const third = h[2] // 2 -> 3
    await resetCounter(c.id)
    await restoreToHistory(c.id, third.id)
    expect((await db.counters.get(c.id))!.currentRow).toBe(3)
    const after = await getHistory(c.id)
    expect(after).toHaveLength(7)
    expect(after[0].actionType).toBe('restore')
    expect(after[0].previousRow).toBe(0)
    expect(after[0].restoredFromId).toBe(third.id)
  })

  it('다른 카운터의 이력으로는 복구할 수 없다', async () => {
    const a = await createCounter(base)
    const b = await createCounter(base)
    await increment(a.id)
    const [ha] = await getHistory(a.id)
    await expect(restoreToHistory(b.id, ha.id)).rejects.toThrow()
  })
})

describe('수정, 복제, 삭제', () => {
  it('수정은 현재 단수를 바꾸지 않는다', async () => {
    const c = await createCounter(base)
    await increment(c.id)
    await updateCounter(c.id, { ...base, name: '목도리 2', startRow: 10, targetRow: 40 })
    const u = (await db.counters.get(c.id))!
    expect(u.name).toBe('목도리 2')
    expect(u.currentRow).toBe(1)
    expect(u.targetRow).toBe(40)
  })

  it('복제는 설정을 복사하고 단수는 시작 단수부터, 이력은 복사하지 않는다', async () => {
    const c = await createCounter({ ...base, startRow: 2 })
    await increment(c.id)
    const copy = await duplicateCounter(c.id)
    expect(copy.name).toBe('겨울 목도리 (복사본)')
    expect(copy.currentRow).toBe(2)
    expect(copy.targetRow).toBe(10)
    expect(await getHistory(copy.id)).toHaveLength(0)
  })

  it('삭제는 이력을 지우고, 도안과 일지는 연결만 해제한다', async () => {
    const c = await createCounter(base)
    const other = await createCounter(base)
    await increment(c.id)
    await increment(other.id)
    const now = Date.now()
    await db.patterns.add({ id: newId(), counterId: c.id, title: '도안', content: '', steps: [], sections: [], createdAt: now, updatedAt: now })
    await db.journals.add({ id: newId(), counterId: c.id, date: '2026-12-09', content: '', photos: [], workDuration: null, memo: '', createdAt: now, updatedAt: now })
    await deleteCounter(c.id)
    expect(await db.counters.get(c.id)).toBeUndefined()
    expect(await getHistory(c.id)).toHaveLength(0)
    expect(await getHistory(other.id)).toHaveLength(1)
    expect((await db.patterns.toArray())[0].counterId).toBeNull()
    expect((await db.journals.toArray())[0].counterId).toBeNull()
  })
})

describe('진행률', () => {
  it('현재/목표로 계산하고 100%에서 멈춘다', () => {
    expect(getProgress(0, 40)).toEqual({ percent: 0, reached: false, remaining: 40, over: 0 })
    expect(getProgress(13, 40)!.percent).toBe(32)
    expect(getProgress(40, 40)).toEqual({ percent: 100, reached: true, remaining: 0, over: 0 })
    expect(getProgress(45, 40)).toEqual({ percent: 100, reached: true, remaining: 0, over: 5 })
    expect(getProgress(5, null)).toBeNull()
  })
})
