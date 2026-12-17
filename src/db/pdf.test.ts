import { describe, expect, it } from 'vitest'
import { createBackup, restoreBackup, validateBackup } from './backup'
import { completeCounter, createCounter, deleteCounter, moveCounters } from './counters'
import { db } from './db'
import { createFolder } from './folders'
import {
  addPdfPattern,
  attachPdfFile,
  deletePdfPattern,
  getLastPage,
  getPdfData,
  linkedCounters,
  linkPdf,
  matchFiles,
  MAX_PDF_BYTES,
  missingPdfPatterns,
  PatternInUseError,
  patternsForCounter,
  saveLastPage,
  unlinkPdf,
  updatePdfMeta,
} from './pdfPatterns'
import { savePattern } from './records'

const base = { name: '스웨터', targetRow: 100, startRow: 0, memo: '', color: '#A28D75' }
const bytes = (n: number, seed = 1) => {
  const u = new Uint8Array(n)
  u.set([0x25, 0x50, 0x44, 0x46, 0x2d]) // %PDF-
  for (let i = 5; i < n; i++) u[i] = (i * seed) % 256
  return u.buffer
}
const pdf = (title = '래글런 도안', size = 5000) => ({ title, fileName: 'raglan.pdf', data: bytes(size), pageCount: 12, thumb: { data: bytes(100), mimeType: 'image/jpeg' } })

describe('PDF 도안 보관함', () => {
  it('원본을 바이트 그대로 보관하고 정보(파일명, 크기, 페이지 수)를 남긴다', async () => {
    const p = await addPdfPattern(pdf())
    expect(p).toMatchObject({ kind: 'pdf', title: '래글런 도안', pdf: { fileName: 'raglan.pdf', fileSize: 5000, pageCount: 12 } })
    const data = new Uint8Array((await getPdfData(p.id))!)
    expect(data.byteLength).toBe(5000)
    expect(data[100]).toBe(100 % 256)
    expect((await db.pdfThumbs.get(p.id))!.mimeType).toBe('image/jpeg')
  })

  it('제목이 비면 파일명으로, 너무 크거나 빈 파일은 거부', async () => {
    const p = await addPdfPattern({ ...pdf(''), fileName: '모자.PDF' })
    expect(p.title).toBe('모자')
    await expect(addPdfPattern({ ...pdf(), data: new ArrayBuffer(0) })).rejects.toThrow(/빈 파일/)
    await expect(addPdfPattern({ ...pdf(), data: new ArrayBuffer(MAX_PDF_BYTES + 1) })).rejects.toThrow(/너무 커요/)
  })

  it('제목, 설명을 바꿔도 연결은 그대로', async () => {
    const c = await createCounter(base)
    const p = await addPdfPattern(pdf(), c.id)
    await updatePdfMeta(p.id, { title: '새 제목', description: '앞판 차트 포함' })
    expect((await db.patterns.get(p.id))!.title).toBe('새 제목')
    expect((await patternsForCounter(c.id)).map((x) => x.id)).toEqual([p.id])
  })

  it('하나의 PDF를 여러 카운터에 연결해도 파일은 하나뿐이다', async () => {
    const a = await createCounter(base)
    const b = await createCounter({ ...base, name: '소매' })
    const p = await addPdfPattern(pdf(), a.id)
    await linkPdf(b.id, p.id)
    await linkPdf(b.id, p.id) // 두 번 연결해도 하나
    expect(await db.pdfFiles.count()).toBe(1)
    expect(await db.counterPatterns.count()).toBe(2)
    expect((await linkedCounters(p.id)).map((c) => c.name).sort()).toEqual(['소매', '스웨터'])
  })

  it('카운터 상세 도안 목록에는 텍스트 도안과 연결된 PDF가 함께 나온다', async () => {
    const c = await createCounter(base)
    await savePattern('t1', { title: '텍스트 도안', counterId: c.id })
    const p = await addPdfPattern(pdf(), c.id)
    expect((await patternsForCounter(c.id)).map((x) => x.id).sort()).toEqual([p.id, 't1'].sort())
  })

  it('연결을 해제해도 원본과 열람 위치는 남고, 다시 연결하면 위치가 이어진다', async () => {
    const c = await createCounter(base)
    const p = await addPdfPattern(pdf(), c.id)
    await saveLastPage(c.id, p.id, 7)
    await unlinkPdf(c.id, p.id)
    expect(await patternsForCounter(c.id)).toHaveLength(0)
    expect(await getPdfData(p.id)).not.toBeNull()
    await linkPdf(c.id, p.id)
    expect(await getLastPage(c.id, p.id)).toBe(7)
  })

  it('마지막 열람 페이지는 카운터마다 따로 저장된다', async () => {
    const a = await createCounter(base)
    const b = await createCounter({ ...base, name: '소매' })
    const p = await addPdfPattern(pdf(), a.id)
    await linkPdf(b.id, p.id)
    await saveLastPage(a.id, p.id, 12)
    await saveLastPage(b.id, p.id, 5)
    await saveLastPage(null, p.id, 2) // 보관함에서 열람
    expect(await getLastPage(a.id, p.id)).toBe(12)
    expect(await getLastPage(b.id, p.id)).toBe(5)
    expect(await getLastPage(null, p.id)).toBe(2)
  })

  it('연결된 PDF는 바로 삭제되지 않고, 연결을 모두 해제하면 삭제된다', async () => {
    const c = await createCounter(base)
    const p = await addPdfPattern(pdf(), c.id)
    await saveLastPage(c.id, p.id, 3)
    const err = await deletePdfPattern(p.id).catch((e) => e)
    expect(err).toBeInstanceOf(PatternInUseError)
    expect((err as PatternInUseError).counters[0].name).toBe('스웨터')
    expect(await getPdfData(p.id)).not.toBeNull()
    await deletePdfPattern(p.id, { unlinkAll: true })
    expect(await db.patterns.get(p.id)).toBeUndefined()
    expect(await db.pdfFiles.count()).toBe(0)
    expect(await db.pdfThumbs.count()).toBe(0)
    expect(await db.counterPatterns.count()).toBe(0)
    expect(await db.pdfPositions.count()).toBe(0)
    expect(await db.counters.get(c.id)).toBeDefined()
  })

  it('카운터를 삭제하면 연결만 지워지고 PDF 원본은 보관함에 남는다', async () => {
    const c = await createCounter(base)
    const p = await addPdfPattern(pdf(), c.id)
    await deleteCounter(c.id)
    expect(await db.counterPatterns.count()).toBe(0)
    expect(await getPdfData(p.id)).not.toBeNull()
  })

  it('폴더 이동, 완료 처리를 해도 PDF 연결과 위치는 그대로다', async () => {
    const c = await createCounter(base)
    const p = await addPdfPattern(pdf(), c.id)
    await saveLastPage(c.id, p.id, 9)
    const f = await createFolder({ name: 'A', color: '', icon: 'basket' })
    await moveCounters([c.id], f.id)
    await completeCounter(c.id)
    expect((await patternsForCounter(c.id))[0].id).toBe(p.id)
    expect(await getLastPage(c.id, p.id)).toBe(9)
  })
})

describe('PDF 도안 백업', () => {
  it('JSON 백업에는 메타데이터, 연결, 열람 위치만 넣고 PDF 원본 바이너리는 넣지 않는다', async () => {
    const c = await createCounter(base)
    const p = await addPdfPattern(pdf('도안', 20_000), c.id)
    await saveLastPage(c.id, p.id, 4)
    const b = await createBackup()
    const text = JSON.stringify(b)
    expect(text.length).toBeLessThan(10_000)
    expect(b.data.counterPatterns).toHaveLength(1)
    expect(b.data.pdfPositions).toHaveLength(1)
    expect((b.data.patterns![0] as { pdf: { fileName: string } }).pdf.fileName).toBe('raglan.pdf')
    expect((b.data as Record<string, unknown>).pdfFiles).toBeUndefined()
  })

  it('다른 기기에 복원하면 원본이 없는 도안으로 표시되고, 파일을 다시 가져오면 연결과 위치가 그대로 맞는다', async () => {
    const c = await createCounter(base)
    const p = await addPdfPattern(pdf(), c.id)
    await saveLastPage(c.id, p.id, 6)
    const text = JSON.stringify(await createBackup())
    // 새 기기
    await Promise.all(db.tables.map((t) => t.clear()))
    await restoreBackup(validateBackup(text).backup!, ['counters', 'patterns'])
    const missing = await missingPdfPatterns()
    expect(missing.map((m) => m.id)).toEqual([p.id])
    const match = matchFiles([{ name: 'other.pdf', size: 1 }, { name: 'raglan.pdf', size: 5000 }], missing)
    expect(match).toEqual([{ file: { name: 'raglan.pdf', size: 5000 }, patternId: p.id }])
    await attachPdfFile(p.id, { fileName: 'raglan.pdf', data: bytes(5000), pageCount: 12, thumb: null })
    expect(await missingPdfPatterns()).toHaveLength(0)
    expect((await patternsForCounter(c.id))[0].id).toBe(p.id)
    expect(await getLastPage(c.id, p.id)).toBe(6)
  })

  it('같은 기기에서 도안만 복원하면 원본 파일이 그대로 이어진다', async () => {
    const p = await addPdfPattern(pdf())
    const text = JSON.stringify(await createBackup())
    await updatePdfMeta(p.id, { title: '바뀐 제목' })
    await restoreBackup(validateBackup(text).backup!, ['patterns'])
    expect((await db.patterns.get(p.id))!.title).toBe('래글런 도안')
    expect(await missingPdfPatterns()).toHaveLength(0)
  })

  it('PDF 기능 이전 백업(연결, 위치 표 없음)도 오류 없이 복원된다', async () => {
    const old = {
      app: 'knitting-mate',
      formatVersion: 1,
      schemaVersion: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      counts: {},
      data: { patterns: [{ id: 'p1', counterId: null, title: '옛 도안', content: '내용', steps: [], sections: [], createdAt: 1, updatedAt: 1 }] },
    }
    const v = validateBackup(JSON.stringify(old))
    expect(v.ok).toBe(true)
    expect(v.available.patterns).toBe(true)
    await restoreBackup(v.backup!, ['patterns'])
    expect((await db.patterns.get('p1'))!.title).toBe('옛 도안')
  })
})

describe('파일 맞추기', () => {
  it('파일명과 크기가 같은 것을 먼저, 없으면 파일명만 같은 것을 고른다', () => {
    const missing = [
      { id: 'a', pdf: { fileName: 'x.pdf', fileSize: 10, pageCount: 1 } },
      { id: 'b', pdf: { fileName: 'x.pdf', fileSize: 20, pageCount: 1 } },
      { id: 'c', pdf: { fileName: 'y.pdf', fileSize: 5, pageCount: 1 } },
    ]
    const r = matchFiles([{ name: 'x.pdf', size: 20 }, { name: 'y.pdf', size: 999 }, { name: 'z.pdf', size: 1 }], missing)
    expect(r.map((m) => `${m.file.name}->${m.patternId}`)).toEqual(['x.pdf->b', 'y.pdf->c'])
  })
})
