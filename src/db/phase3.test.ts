import { describe, expect, it } from 'vitest'
import { createCounter, deleteCounter, getHistory, increment } from './counters'
import { db, newId } from './db'
import {
  addPhotos,
  deleteJournal,
  deleteNeedle,
  deletePattern,
  deleteYarn,
  groupJournalsByDate,
  linkNeedle,
  linkYarn,
  normalizePattern,
  removePhoto,
  saveJournal,
  saveNeedle,
  savePattern,
  saveYarn,
  searchPatterns,
  sortJournals,
  sortNeedles,
  unlinkYarn,
  updateYarnLink,
} from './records'
import type { Pattern } from './types'

const base = { name: '목도리', targetRow: 100, startRow: 0, memo: '', color: '#A28D75' }
const img = (n: number) => ({ data: new Uint8Array([n, 1, 2]).buffer, thumb: new Uint8Array([n]).buffer, mimeType: 'image/jpeg', width: 10, height: 10 })

describe('도안', () => {
  it('처음 저장하면 만들고, 이후에는 바꾼 필드만 갱신한다', async () => {
    const id = newId()
    await savePattern(id, { title: '라글란 스웨터' })
    await savePattern(id, { content: '1. 코잡기 120코' })
    const p = (await db.patterns.get(id))!
    expect(p.title).toBe('라글란 스웨터')
    expect(p.content).toBe('1. 코잡기 120코')
    expect(p.steps).toEqual([])
    expect(p.updatedAt).toBeGreaterThanOrEqual(p.createdAt)
  })
  it('뜨개 순서와 구간별 메모를 저장한다', async () => {
    const id = newId()
    await savePattern(id, { title: 'a', steps: [{ id: 's1', text: '고무단 10단', done: true }], sections: [{ id: 'x', title: '몸판', content: '메리야스' }] })
    const p = (await db.patterns.get(id))!
    expect(p.steps[0]).toEqual({ id: 's1', text: '고무단 10단', done: true })
    expect(p.sections[0].title).toBe('몸판')
  })
  it('예전 형식(steps 없음) 레코드도 읽을 수 있다', () => {
    const old = { id: '1', counterId: null, title: 't', content: '', sections: [], createdAt: 1, updatedAt: 1 } as unknown as Pattern
    expect(normalizePattern(old).steps).toEqual([])
  })
  it('검색은 제목, 내용, 순서, 구간 메모에서 찾고 최근 수정순', async () => {
    await savePattern('a', { title: '양말', content: '뒤꿈치' })
    await new Promise((r) => setTimeout(r, 2))
    await savePattern('b', { title: '모자', sections: [{ id: '1', title: '정수리', content: '줄임' }] })
    const all = await db.patterns.toArray()
    expect(searchPatterns(all, '').map((p) => p.id)).toEqual(['b', 'a'])
    expect(searchPatterns(all, '뒤꿈치').map((p) => p.id)).toEqual(['a'])
    expect(searchPatterns(all, '정수리').map((p) => p.id)).toEqual(['b'])
    expect(searchPatterns(all, '없는말')).toHaveLength(0)
    await deletePattern('a')
    expect(await db.patterns.count()).toBe(1)
  })
})

describe('작업 일지와 사진', () => {
  it('사진을 먼저 추가해도 일지가 만들어지고, 사진 삭제/일지 삭제가 정리된다', async () => {
    const id = newId()
    const ids = await addPhotos(id, [img(1), img(2)], { date: '2026-12-10' })
    let j = (await db.journals.get(id))!
    expect(j.photos).toEqual(ids)
    expect(j.date).toBe('2026-12-10')
    await saveJournal(id, { content: '소매 20단' })
    j = (await db.journals.get(id))!
    expect(j.photos).toHaveLength(2) // 내용 저장이 사진 목록을 덮어쓰지 않는다
    await removePhoto(id, ids[0])
    expect((await db.journals.get(id))!.photos).toEqual([ids[1]])
    expect(await db.photos.count()).toBe(1)
    const p = (await db.photos.get(ids[1]))!
    expect(new Uint8Array(p.data)[0]).toBe(2)
    await deleteJournal(id)
    expect(await db.journals.count()).toBe(0)
    expect(await db.photos.count()).toBe(0)
  })
  it('최신순 정렬과 날짜별 묶음, 작업 시간 합계', async () => {
    await saveJournal('1', { date: '2026-12-08', workDuration: 30 })
    await saveJournal('2', { date: '2026-12-10', workDuration: 20 })
    await saveJournal('3', { date: '2026-12-10', workDuration: 15 })
    const list = await db.journals.toArray()
    expect(sortJournals(list).map((j) => j.date)).toEqual(['2026-12-10', '2026-12-10', '2026-12-08'])
    const g = groupJournalsByDate(list)
    expect(g.map((x) => [x.date, x.items.length, x.minutes])).toEqual([
      ['2026-12-10', 2, 35],
      ['2026-12-08', 1, 30],
    ])
  })
  it('카운터별 조회', async () => {
    const c = await createCounter(base)
    await saveJournal('1', { date: '2026-12-10', counterId: c.id })
    await saveJournal('2', { date: '2026-12-10', counterId: null })
    expect(await db.journals.where('counterId').equals(c.id).count()).toBe(1)
  })
})

describe('실과 바늘', () => {
  it('실 정보를 저장하고 사용량/남은 양을 직접 수정할 수 있다', async () => {
    await saveYarn('y', { name: '메리노 울', brand: 'A사', weight: 50, unit: 'g', usedAmount: 120, remainingAmount: 30 })
    await saveYarn('y', { remainingAmount: 10 })
    const y = (await db.yarns.get('y'))!
    expect([y.name, y.usedAmount, y.remainingAmount, y.memo]).toEqual(['메리노 울', 120, 10, ''])
  })
  it('바늘 호수순 정렬과 종류 필터', async () => {
    await saveNeedle('a', { type: '대바늘', size: 4.5 })
    await saveNeedle('b', { type: '줄바늘', size: 3 })
    await saveNeedle('c', { type: '코바늘', size: null })
    await saveNeedle('d', { type: '대바늘', size: 10 })
    const all = await db.needles.toArray()
    expect(sortNeedles(all, 'all').map((n) => n.id)).toEqual(['b', 'a', 'd', 'c'])
    expect(sortNeedles(all, 'all', 'desc').map((n) => n.id)).toEqual(['d', 'a', 'b', 'c'])
    expect(sortNeedles(all, '대바늘').map((n) => n.id)).toEqual(['a', 'd'])
  })
  it('카운터 연결: 중복 없이 연결, 작품별 사용량, 연결 해제', async () => {
    const c = await createCounter(base)
    await saveYarn('y', { name: '울' })
    await linkYarn(c.id, 'y')
    await linkYarn(c.id, 'y')
    const links = await db.counterYarns.where('counterId').equals(c.id).toArray()
    expect(links).toHaveLength(1)
    await updateYarnLink(links[0].id, { usedAmount: 85 })
    expect((await db.counterYarns.get(links[0].id))!.usedAmount).toBe(85)
    await unlinkYarn(links[0].id)
    expect(await db.counterYarns.count()).toBe(0)
    expect(await db.yarns.count()).toBe(1)
  })
  it('실/바늘 삭제 시 연결만 지워지고 카운터와 단수 이력은 그대로', async () => {
    const c = await createCounter(base)
    await increment(c.id)
    await saveYarn('y', { name: '울' })
    await saveNeedle('n', { size: 4 })
    await linkYarn(c.id, 'y')
    await linkNeedle(c.id, 'n')
    await deleteYarn('y')
    await deleteNeedle('n')
    expect(await db.counterYarns.count()).toBe(0)
    expect(await db.counterNeedles.count()).toBe(0)
    expect((await db.counters.get(c.id))!.currentRow).toBe(1)
    expect(await getHistory(c.id)).toHaveLength(1)
  })
  it('카운터 삭제 시 실/바늘 자체는 남고 연결만 지워진다', async () => {
    const c = await createCounter(base)
    await saveYarn('y', { name: '울' })
    await saveNeedle('n', { size: 4 })
    await linkYarn(c.id, 'y')
    await linkNeedle(c.id, 'n')
    await savePattern('p', { title: '도안', counterId: c.id })
    await deleteCounter(c.id)
    expect(await db.yarns.count()).toBe(1)
    expect(await db.needles.count()).toBe(1)
    expect(await db.counterYarns.count()).toBe(0)
    expect((await db.patterns.get('p'))!.counterId).toBeNull()
  })
})
