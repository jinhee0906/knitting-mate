import type { Table } from 'dexie'
import { db, newId } from './db'
import type { CounterNeedle, CounterYarn, Journal, Needle, NeedleType, Pattern, Photo, Yarn } from './types'

/** 있으면 필드만 갱신하고, 없으면 기본값과 합쳐 새로 만든다. 다른 곳에서 바꾼 필드는 건드리지 않는다. */
async function upsert<T extends { id: string; createdAt: number; updatedAt: number }>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: Table<T, string, any>,
  id: string,
  fields: Partial<T>,
  defaults: Omit<T, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  await db.transaction('rw', table, async () => {
    const now = Date.now()
    const existing = await table.get(id)
    if (existing) await table.update(id, { ...fields, updatedAt: now } as never)
    else await table.add({ ...defaults, ...fields, id, createdAt: now, updatedAt: now } as T)
  })
}

// ───────────── 도안 ─────────────

export const PATTERN_DEFAULTS: Omit<Pattern, 'id' | 'createdAt' | 'updatedAt'> = {
  counterId: null,
  title: '',
  content: '',
  steps: [],
  sections: [],
}

/** 이전 버전 레코드에 없는 필드를 채워서 돌려준다. */
export function normalizePattern(p: Pattern): Pattern {
  return { ...PATTERN_DEFAULTS, ...p, steps: p.steps ?? [], sections: p.sections ?? [] }
}

export const savePattern = (id: string, fields: Partial<Pattern>) => upsert(db.patterns, id, fields, PATTERN_DEFAULTS)
export const deletePattern = (id: string) => db.patterns.delete(id)

export function searchPatterns(list: Pattern[], query: string): Pattern[] {
  const q = query.trim().toLowerCase()
  const sorted = [...list].sort((a, b) => b.updatedAt - a.updatedAt)
  if (!q) return sorted
  return sorted.filter((p) => {
    const n = normalizePattern(p)
    return [n.title, n.content, n.description ?? '', n.pdf?.fileName ?? '', ...n.steps.map((s) => s.text), ...n.sections.flatMap((s) => [s.title, s.content])].some((t) => t.toLowerCase().includes(q))
  })
}

// ───────────── 작업 일지 ─────────────

export const JOURNAL_DEFAULTS: Omit<Journal, 'id' | 'createdAt' | 'updatedAt'> = {
  counterId: null,
  date: '',
  content: '',
  photos: [],
  workDuration: null,
  memo: '',
}

export const saveJournal = (id: string, fields: Partial<Omit<Journal, 'photos'>>) => upsert(db.journals, id, fields, JOURNAL_DEFAULTS)

/** 일지와 그 사진을 함께 삭제한다. */
export async function deleteJournal(id: string): Promise<void> {
  await db.transaction('rw', db.journals, db.photos, async () => {
    await db.photos.where('journalId').equals(id).delete()
    await db.journals.delete(id)
  })
}

export interface ProcessedImage {
  data: ArrayBuffer
  thumb: ArrayBuffer
  mimeType: string
  width: number
  height: number
}

/** 사진 추가: 일지가 아직 없으면 날짜와 함께 만든다. */
export async function addPhotos(journalId: string, images: ProcessedImage[], journalFields: Partial<Journal> = {}): Promise<string[]> {
  return db.transaction('rw', db.journals, db.photos, async () => {
    const now = Date.now()
    const ids: string[] = []
    for (const img of images) {
      const photo: Photo = { id: newId(), journalId, ...img, createdAt: now }
      await db.photos.add(photo)
      ids.push(photo.id)
    }
    const j = await db.journals.get(journalId)
    if (j) await db.journals.update(journalId, { photos: [...j.photos, ...ids], updatedAt: now })
    else await db.journals.add({ ...JOURNAL_DEFAULTS, ...journalFields, id: journalId, photos: ids, createdAt: now, updatedAt: now })
    return ids
  })
}

export async function removePhoto(journalId: string, photoId: string): Promise<void> {
  await db.transaction('rw', db.journals, db.photos, async () => {
    await db.photos.delete(photoId)
    const j = await db.journals.get(journalId)
    if (j) await db.journals.update(journalId, { photos: j.photos.filter((p) => p !== photoId), updatedAt: Date.now() })
  })
}

/** 최신순: 작업 날짜 내림차순, 같은 날은 작성 시각 내림차순 */
export function sortJournals(list: Journal[]): Journal[] {
  return [...list].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
}

export function groupJournalsByDate(list: Journal[]): { date: string; items: Journal[]; minutes: number }[] {
  const out: { date: string; items: Journal[]; minutes: number }[] = []
  for (const j of sortJournals(list)) {
    let g = out[out.length - 1]
    if (!g || g.date !== j.date) {
      g = { date: j.date, items: [], minutes: 0 }
      out.push(g)
    }
    g.items.push(j)
    g.minutes += j.workDuration ?? 0
  }
  return out
}

// ───────────── 실 ─────────────

export const YARN_DEFAULTS: Omit<Yarn, 'id' | 'createdAt' | 'updatedAt'> = {
  name: '',
  brand: '',
  color: '',
  material: '',
  weight: null,
  unit: 'g',
  purchaseInfo: '',
  usedAmount: null,
  remainingAmount: null,
  memo: '',
}

export const saveYarn = (id: string, fields: Partial<Yarn>) => upsert(db.yarns, id, fields, YARN_DEFAULTS)

export async function deleteYarn(id: string): Promise<void> {
  await db.transaction('rw', db.yarns, db.counterYarns, async () => {
    await db.counterYarns.where('yarnId').equals(id).delete()
    await db.yarns.delete(id)
  })
}

// ───────────── 바늘 ─────────────

export const NEEDLE_TYPES: NeedleType[] = ['대바늘', '줄바늘', '코바늘', '기타']

export const NEEDLE_DEFAULTS: Omit<Needle, 'id' | 'createdAt' | 'updatedAt'> = {
  type: '대바늘',
  size: null,
  length: '',
  brand: '',
  quantity: 1,
  memo: '',
}

export const saveNeedle = (id: string, fields: Partial<Needle>) => upsert(db.needles, id, fields, NEEDLE_DEFAULTS)

export async function deleteNeedle(id: string): Promise<void> {
  await db.transaction('rw', db.needles, db.counterNeedles, async () => {
    await db.counterNeedles.where('needleId').equals(id).delete()
    await db.needles.delete(id)
  })
}

/** 호수순 정렬 (호수 없는 바늘은 맨 뒤), 종류 필터 */
export function sortNeedles(list: Needle[], type: NeedleType | 'all', dir: 'asc' | 'desc' = 'asc'): Needle[] {
  return list
    .filter((n) => type === 'all' || n.type === type)
    .sort((a, b) => {
      if (a.size == null && b.size == null) return a.createdAt - b.createdAt
      if (a.size == null) return 1
      if (b.size == null) return -1
      return dir === 'asc' ? a.size - b.size : b.size - a.size
    })
}

// ───────────── 카운터 연결 ─────────────

export async function linkYarn(counterId: string, yarnId: string): Promise<void> {
  await db.transaction('rw', db.counterYarns, async () => {
    const exists = await db.counterYarns.where('counterId').equals(counterId).filter((l) => l.yarnId === yarnId).count()
    if (exists) return
    const link: CounterYarn = { id: newId(), counterId, yarnId, usedAmount: null, memo: '', createdAt: Date.now() }
    await db.counterYarns.add(link)
  })
}

export const updateYarnLink = (id: string, fields: Partial<Pick<CounterYarn, 'usedAmount' | 'memo'>>) => db.counterYarns.update(id, fields)
export const unlinkYarn = (id: string) => db.counterYarns.delete(id)

export async function linkNeedle(counterId: string, needleId: string): Promise<void> {
  await db.transaction('rw', db.counterNeedles, async () => {
    const exists = await db.counterNeedles.where('counterId').equals(counterId).filter((l) => l.needleId === needleId).count()
    if (exists) return
    const link: CounterNeedle = { id: newId(), counterId, needleId, createdAt: Date.now() }
    await db.counterNeedles.add(link)
  })
}

export const unlinkNeedle = (id: string) => db.counterNeedles.delete(id)

export async function linkPattern(patternId: string, counterId: string | null): Promise<void> {
  await db.patterns.update(patternId, { counterId, updatedAt: Date.now() })
}
