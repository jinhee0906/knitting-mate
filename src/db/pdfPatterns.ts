import { db, newId } from './db'
import type { Counter, Pattern, PdfInfo } from './types'

/**
 * PDF 도안
 * - 원본 PDF는 pdfFiles(도안 id와 같은 id)에 ArrayBuffer 그대로 저장한다. 변환하거나 다시 쓰지 않는다.
 * - 목록 미리보기는 첫 페이지를 작은 JPEG로 만들어 pdfThumbs에 따로 둔다 (목록에서 큰 원본을 읽지 않도록).
 * - 카운터 연결은 counterPatterns(카운터 ↔ 도안 id). 파일은 하나만 두고 여러 카운터가 같은 id를 가리킨다.
 * - 카운터별 마지막 열람 페이지는 pdfPositions에 연결과 따로 저장한다.
 */
export const MAX_PDF_BYTES = 80 * 1024 * 1024
export const LIBRARY = 'library' // 보관함에서 열 때의 열람 위치 키

export class PdfPatternError extends Error {}
export class PatternInUseError extends PdfPatternError {
  counters: Pick<Counter, 'id' | 'name'>[]
  constructor(counters: Pick<Counter, 'id' | 'name'>[]) {
    super(`카운터 ${counters.length}개에 연결된 도안이에요.`)
    this.counters = counters
  }
}

export const isPdf = (p: Pick<Pattern, 'kind'> | undefined | null) => p?.kind === 'pdf'

export interface NewPdf {
  title: string
  description?: string
  fileName: string
  data: ArrayBuffer
  pageCount: number
  thumb: { data: ArrayBuffer; mimeType: string } | null
}

function checkSize(size: number) {
  if (size <= 0) throw new PdfPatternError('빈 파일이에요. 다른 PDF를 골라 주세요.')
  if (size > MAX_PDF_BYTES) throw new PdfPatternError(`PDF가 너무 커요 (${Math.round(size / 1024 / 1024)}MB). ${MAX_PDF_BYTES / 1024 / 1024}MB 이하 파일을 올려 주세요.`)
}

/** PDF 도안을 보관함에 추가한다. counterId를 주면 그 카운터에 바로 연결한다. */
export async function addPdfPattern(input: NewPdf, counterId?: string | null, now = Date.now()): Promise<Pattern> {
  checkSize(input.data.byteLength)
  const id = newId()
  const pdf: PdfInfo = { fileName: input.fileName, fileSize: input.data.byteLength, pageCount: input.pageCount }
  const pattern: Pattern = {
    id,
    kind: 'pdf',
    counterId: null,
    title: input.title.trim() || input.fileName.replace(/\.pdf$/i, ''),
    description: input.description ?? '',
    content: '',
    steps: [],
    sections: [],
    pdf,
    createdAt: now,
    updatedAt: now,
  }
  await db.transaction('rw', [db.patterns, db.pdfFiles, db.pdfThumbs, db.counterPatterns, db.counters], async () => {
    await db.pdfFiles.put({ id, data: input.data, createdAt: now })
    if (input.thumb) await db.pdfThumbs.put({ id, ...input.thumb })
    await db.patterns.add(pattern)
    if (counterId && (await db.counters.get(counterId))) await db.counterPatterns.add({ id: newId(), counterId, patternId: id, createdAt: now })
  })
  return pattern
}

/** 원본 파일이 없는 도안(백업 복원 등)에 파일을 다시 붙인다. 도안 id와 연결, 열람 위치는 그대로다. */
export async function attachPdfFile(patternId: string, file: Omit<NewPdf, 'title' | 'description'>, now = Date.now()): Promise<void> {
  checkSize(file.data.byteLength)
  await db.transaction('rw', [db.patterns, db.pdfFiles, db.pdfThumbs], async () => {
    const p = await db.patterns.get(patternId)
    if (!p || !isPdf(p)) throw new PdfPatternError('PDF 도안을 찾을 수 없어요.')
    await db.pdfFiles.put({ id: patternId, data: file.data, createdAt: now })
    if (file.thumb) await db.pdfThumbs.put({ id: patternId, ...file.thumb })
    await db.patterns.update(patternId, {
      pdf: { fileName: file.fileName, fileSize: file.data.byteLength, pageCount: file.pageCount },
      updatedAt: now,
    })
  })
}

/** 제목, 설명만 바꾼다. id가 그대로라 연결은 끊어지지 않는다. */
export async function updatePdfMeta(patternId: string, fields: { title?: string; description?: string }): Promise<void> {
  await db.patterns.update(patternId, { ...fields, updatedAt: Date.now() })
}

export async function getPdfData(patternId: string): Promise<ArrayBuffer | null> {
  return (await db.pdfFiles.get(patternId))?.data ?? null
}

export async function linkPdf(counterId: string, patternId: string): Promise<void> {
  await db.transaction('rw', [db.counterPatterns, db.patterns, db.counters], async () => {
    if (!isPdf(await db.patterns.get(patternId))) throw new PdfPatternError('PDF 도안을 찾을 수 없어요.')
    if (!(await db.counters.get(counterId))) throw new PdfPatternError('카운터를 찾을 수 없어요.')
    const exists = await db.counterPatterns.where('[counterId+patternId]').equals([counterId, patternId]).first()
    if (!exists) await db.counterPatterns.add({ id: newId(), counterId, patternId, createdAt: Date.now() })
  })
}

/** 연결만 해제한다. 원본 파일과 마지막 열람 페이지는 남는다. */
export async function unlinkPdf(counterId: string, patternId: string): Promise<void> {
  await db.counterPatterns.where('[counterId+patternId]').equals([counterId, patternId]).delete()
}

export async function linkedCounters(patternId: string): Promise<Counter[]> {
  const links = await db.counterPatterns.where('patternId').equals(patternId).toArray()
  const counters = await db.counters.bulkGet(links.map((l) => l.counterId))
  return counters.filter((c): c is Counter => Boolean(c))
}

/** 카운터 상세의 도안 목록: 이 카운터의 텍스트 도안 + 연결된 PDF 도안 */
export async function patternsForCounter(counterId: string): Promise<Pattern[]> {
  const [text, links] = await Promise.all([db.patterns.where('counterId').equals(counterId).toArray(), db.counterPatterns.where('counterId').equals(counterId).sortBy('createdAt')])
  const pdfs = (await db.patterns.bulkGet(links.map((l) => l.patternId))).filter((p): p is Pattern => Boolean(p))
  return [...pdfs, ...text.filter((p) => !isPdf(p))]
}

/**
 * PDF 도안 삭제. 연결된 카운터가 있으면 PatternInUseError로 막는다.
 * unlinkAll이면 연결을 모두 해제하고 삭제한다. 원본, 미리보기, 열람 위치도 함께 지운다.
 */
export async function deletePdfPattern(patternId: string, opts: { unlinkAll?: boolean } = {}): Promise<void> {
  await db.transaction('rw', [db.patterns, db.pdfFiles, db.pdfThumbs, db.counterPatterns, db.pdfPositions, db.counters], async () => {
    const linked = await linkedCounters(patternId)
    if (linked.length && !opts.unlinkAll) throw new PatternInUseError(linked.map((c) => ({ id: c.id, name: c.name })))
    await db.counterPatterns.where('patternId').equals(patternId).delete()
    await db.pdfPositions.where('patternId').equals(patternId).delete()
    await db.pdfThumbs.delete(patternId)
    await db.pdfFiles.delete(patternId)
    await db.patterns.delete(patternId)
  })
}

const posId = (counterId: string, patternId: string) => `${counterId}|${patternId}`

export async function getLastPage(counterId: string | null, patternId: string): Promise<number | null> {
  return (await db.pdfPositions.get(posId(counterId ?? LIBRARY, patternId)))?.page ?? null
}

export async function saveLastPage(counterId: string | null, patternId: string, page: number): Promise<void> {
  const c = counterId ?? LIBRARY
  await db.pdfPositions.put({ id: posId(c, patternId), counterId: c, patternId, page: Math.max(1, Math.floor(page)), updatedAt: Date.now() })
}

/** 원본 파일이 없는 PDF 도안 목록 (백업 복원 후 파일 다시 가져오기용) */
export async function missingPdfPatterns(): Promise<Pattern[]> {
  const pdfs = await db.patterns.filter((p) => isPdf(p)).toArray()
  const have = new Set((await db.pdfFiles.toCollection().primaryKeys()) as string[])
  return pdfs.filter((p) => !have.has(p.id))
}

/** 가져온 파일을 원본이 없는 도안과 맞춘다: 파일명과 크기가 같은 것 우선, 없으면 파일명만 같은 것. */
export function matchFiles<F extends { name: string; size: number }>(files: F[], missing: Pick<Pattern, 'id' | 'pdf'>[]): { file: F; patternId: string }[] {
  const left = [...missing]
  const out: { file: F; patternId: string }[] = []
  const take = (pred: (p: (typeof left)[number], f: F) => boolean) => {
    for (const f of files) {
      if (out.some((o) => o.file === f)) continue
      const i = left.findIndex((p) => pred(p, f))
      if (i >= 0) {
        out.push({ file: f, patternId: left[i].id })
        left.splice(i, 1)
      }
    }
  }
  take((p, f) => p.pdf?.fileName === f.name && p.pdf?.fileSize === f.size)
  take((p, f) => p.pdf?.fileName === f.name)
  return out
}

/** 보관함 검색: 제목, 설명, 파일명, (텍스트 도안이면) 내용 */
export function patternSearchText(p: Pattern): string {
  return [p.title, p.description ?? '', p.pdf?.fileName ?? ''].join(' ')
}
