import { describe, expect, it } from 'vitest'
import { base64ToBuffer, bufferToBase64, createBackup, currentCounts, getRestorePoint, restoreBackup, restorePointDb, undoRestore, validateBackup } from './backup'
import { createCounter, getHistory, increment } from './counters'
import { db } from './db'
import { addPhotos, linkYarn, saveJournal, saveNeedle, savePattern, saveYarn } from './records'
import { addRepeatRule, changeCompleted } from './repeats'
import { updateSettings } from './settings'
import { startTimer, stopTimer } from './timer'

const base = { name: '목도리', targetRow: 50, startRow: 0, memo: '', color: '#A28D75' }
const bytes = (n: number, len = 3000) => {
  const a = new Uint8Array(len)
  for (let i = 0; i < len; i++) a[i] = (i * 7 + n) % 256
  return a.buffer
}

async function seed() {
  const c = await createCounter(base)
  for (let i = 0; i < 5; i++) await increment(c.id)
  const r = await addRepeatRule(c.id, { interval: 2, description: '1코 줄임', totalRepeats: 4, startRow: 0, memo: '' })
  await changeCompleted(r.id, 1)
  await startTimer(c.id, 1_000_000)
  await stopTimer(1_000_000 + 600_000)
  await startTimer(c.id, 2_000_000) // 진행 중 타이머
  await savePattern('p1', { title: '도안', counterId: c.id, steps: [{ id: 's', text: '코잡기', done: true }] })
  await addPhotos('j1', [{ data: bytes(1), thumb: bytes(2, 300), mimeType: 'image/jpeg', width: 1600, height: 1200 }], { date: '2026-12-10', counterId: c.id })
  await saveJournal('j1', { content: '일지' })
  await saveYarn('y1', { name: '울', remainingAmount: 30 })
  await linkYarn(c.id, 'y1')
  await saveNeedle('n1', { size: 4.5 })
  await updateSettings({ theme: 'dark', soundEnabled: false })
  return c
}

const roundTrip = async () => JSON.stringify(await createBackup())

describe('base64', () => {
  it('바이너리를 손실 없이 변환한다 (큰 파일 포함)', () => {
    const buf = bytes(9, 300_000)
    const back = new Uint8Array(base64ToBuffer(bufferToBase64(buf)))
    expect(back.length).toBe(300_000)
    expect(back.every((v, i) => v === (i * 7 + 9) % 256)).toBe(true)
  })
})

describe('백업', () => {
  it('모든 데이터와 사진을 포함한다', async () => {
    await seed()
    const b = await createBackup()
    expect(b.app).toBe('knitting-mate')
    expect(b.counts).toMatchObject({ counters: 1, counterHistory: 5, repeatRules: 1, workSessions: 1, activeTimer: 1, patterns: 1, journals: 1, photos: 1, yarns: 1, counterYarns: 1, needles: 1, settings: 1 })
    const photo = b.data.photos![0] as { data: string; thumb: string }
    expect(typeof photo.data).toBe('string')
    expect(new Uint8Array(base64ToBuffer(photo.data))[10]).toBe((10 * 7 + 1) % 256)
    expect(validateBackup(JSON.stringify(b)).ok).toBe(true)
  })
  it('백업은 기존 데이터를 바꾸지 않는다', async () => {
    await seed()
    const before = await currentCounts()
    await createBackup()
    expect(await currentCounts()).toEqual(before)
  })
})

describe('유효성 검사', () => {
  it('JSON이 아니거나 다른 앱 파일이면 거부', () => {
    expect(validateBackup('hello').errors[0]).toMatch(/JSON/)
    expect(validateBackup('{"app":"other"}').errors[0]).toMatch(/Knitting Mate/)
    expect(validateBackup(JSON.stringify({ app: 'knitting-mate', formatVersion: 99, schemaVersion: 1, data: {} })).errors[0]).toMatch(/새로운 버전/)
  })
  it('필수 값이 틀리거나 사진이 손상되면 거부', async () => {
    await seed()
    const b = JSON.parse(await roundTrip())
    b.data.counters[0].currentRow = 'abc'
    expect(validateBackup(JSON.stringify(b)).errors.join()).toMatch(/카운터 1번째 항목의 'currentRow'/)
    const b2 = JSON.parse(await roundTrip())
    b2.data.photos[0].data = '%%%손상%%%'
    expect(validateBackup(JSON.stringify(b2)).ok).toBe(false)
    const b3 = JSON.parse(await roundTrip())
    b3.data.photos = []
    expect(validateBackup(JSON.stringify(b3)).errors.join()).toMatch(/사진 1장이 백업 파일에 없어요/)
  })
})

describe('복원', () => {
  it('전체 복원: 데이터와 사진이 정확히 돌아온다', async () => {
    const c = await seed()
    const text = await roundTrip()
    await Promise.all(db.tables.map((t) => t.clear()))
    const v = validateBackup(text)
    await restoreBackup(v.backup!, ['counters', 'timer', 'patterns', 'journals', 'yarns', 'needles', 'settings'])
    expect((await db.counters.get(c.id))!.currentRow).toBe(5)
    expect(await getHistory(c.id)).toHaveLength(5)
    expect((await db.repeatRules.toArray())[0].completedRepeats).toBe(1)
    expect((await db.activeTimer.get('active'))!.runningSince).toBe(2_000_000)
    expect((await db.workSessions.toArray())[0].duration).toBe(600_000)
    expect((await db.patterns.get('p1'))!.steps[0].text).toBe('코잡기')
    const photo = (await db.photos.toArray())[0]
    expect(photo.data.byteLength).toBe(3000)
    expect(new Uint8Array(photo.data)[100]).toBe((100 * 7 + 1) % 256)
    expect(new Uint8Array(photo.thumb).length).toBe(300)
    expect((await db.journals.get('j1'))!.photos).toEqual([photo.id])
    expect((await db.yarns.get('y1'))!.remainingAmount).toBe(30)
    expect(await db.counterYarns.count()).toBe(1)
    expect((await db.needles.get('n1'))!.size).toBe(4.5)
    expect((await db.settings.get('app'))!.theme).toBe('dark')
    // 복원 후에도 카운터가 정상 동작
    await increment(c.id)
    expect((await db.counters.get(c.id))!.currentRow).toBe(6)
  })
  it('선택한 항목만 바꾸고 나머지는 그대로 둔다', async () => {
    await seed()
    const text = await roundTrip()
    await saveYarn('y2', { name: '새 실' }) // 백업 이후 추가된 실
    await savePattern('p2', { title: '새 도안' })
    await restoreBackup(validateBackup(text).backup!, ['patterns'])
    expect(await db.patterns.count()).toBe(1) // 도안은 백업 내용으로
    expect(await db.yarns.count()).toBe(2) // 실은 그대로
  })
  it('복원 직전 데이터를 보관하고, 되돌리기로 원래대로 돌아간다', async () => {
    await seed()
    const text = await roundTrip()
    await savePattern('p2', { title: '백업 후 만든 도안' })
    await restoreBackup(validateBackup(text).backup!, ['patterns'])
    expect(await db.patterns.get('p2')).toBeUndefined()
    expect((await getRestorePoint())!.categories).toEqual(['patterns'])
    await undoRestore()
    expect((await db.patterns.get('p2'))!.title).toBe('백업 후 만든 도안')
    expect(await getRestorePoint()).toBeNull()
  })
  it('복원 중 오류가 나면 아무것도 바뀌지 않는다', async () => {
    await seed()
    const b = JSON.parse(await roundTrip())
    b.data.counters.push({ ...b.data.counters[0] }) // 같은 id 두 개 → 교체 중 실패
    const before = await currentCounts()
    await expect(restoreBackup(b, ['counters', 'patterns'])).rejects.toThrow()
    expect(await currentCounts()).toEqual(before)
  })
  it('보관 공간이 부족하면 복원하지 않는다', async () => {
    await seed()
    const text = await roundTrip()
    await savePattern('p2', { title: '지키기' })
    const orig = restorePointDb.points.put.bind(restorePointDb.points)
    restorePointDb.points.put = (() => Promise.reject(Object.assign(new Error('quota'), { name: 'QuotaExceededError' }))) as never
    await expect(restoreBackup(validateBackup(text).backup!, ['patterns'])).rejects.toThrow(/저장 공간이 부족/)
    restorePointDb.points.put = orig
    expect((await db.patterns.get('p2'))!.title).toBe('지키기')
  })
})
