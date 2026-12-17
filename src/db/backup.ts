import Dexie, { type Table } from 'dexie'
import { db, normalizeCounterFields, normalizeSessionFields } from './db'
import type { Photo } from './types'

export const BACKUP_APP = 'knitting-mate'
export const BACKUP_FORMAT = 1
export const SCHEMA_VERSION = 2

export const TABLES = [
  'counters',
  'counterHistory',
  'repeatRules',
  'workSessions',
  'activeTimer',
  'patterns',
  'journals',
  'photos',
  'yarns',
  'counterYarns',
  'needles',
  'counterNeedles',
  'settings',
  'folders',
  'counterPatterns',
  'pdfPositions',
] as const
export type TableName = (typeof TABLES)[number]

export const CATEGORIES = [
  { key: 'counters', label: '카운터', detail: '변경 이력, 반복 구간, 폴더, 완료 작품 포함', tables: ['counters', 'counterHistory', 'repeatRules', 'folders'] },
  { key: 'timer', label: '작업 시간 기록', detail: '자동 측정 기록, 이전 타이머 기록', tables: ['workSessions', 'activeTimer'] },
  { key: 'patterns', label: '도안', detail: 'PDF 도안 정보, 카운터 연결, 마지막 열람 페이지 포함 (PDF 원본 파일은 따로 내보내요)', tables: ['patterns', 'counterPatterns', 'pdfPositions'] },
  { key: 'journals', label: '작업 일지', detail: '첨부 사진 포함', tables: ['journals', 'photos'] },
  { key: 'yarns', label: '실', detail: '작품별 사용 실 연결 포함', tables: ['yarns', 'counterYarns'] },
  { key: 'needles', label: '바늘', detail: '작품별 사용 바늘 연결 포함', tables: ['needles', 'counterNeedles'] },
  { key: 'settings', label: '설정', detail: '테마, 효과음, 화면 유지, 정렬 방식', tables: ['settings'] },
] as const satisfies readonly { key: string; label: string; detail: string; tables: readonly TableName[] }[]
export type CategoryKey = (typeof CATEGORIES)[number]['key']

/** 새 버전에서 추가된 테이블. 이전 버전 백업에 없으면 빈 목록으로 본다. */
const OPTIONAL_TABLES: readonly TableName[] = ['folders', 'counterPatterns', 'pdfPositions']

type Rows = Record<TableName, Record<string, unknown>[]>

export interface BackupFile {
  app: string
  formatVersion: number
  schemaVersion: number
  exportedAt: string
  counts: Record<string, number>
  data: Partial<Record<TableName, Record<string, unknown>[]>>
}

// ───────────── base64 ─────────────

export function bufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return btoa(bin)
}

export function base64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

const table = (name: TableName) => (db as unknown as Record<TableName, Table<Record<string, unknown>, string>>)[name]

async function readAll(): Promise<Rows> {
  const out = {} as Rows
  await db.transaction('r', TABLES.map(table), async () => {
    for (const t of TABLES) out[t] = await table(t).toArray()
  })
  return out
}

// ───────────── 백업 ─────────────

export async function createBackup(now = new Date()): Promise<BackupFile> {
  const rows = await readAll()
  const data: BackupFile['data'] = {}
  for (const t of TABLES) {
    data[t] =
      t === 'photos'
        ? (rows.photos as unknown as Photo[]).map((p) => ({ ...p, data: bufferToBase64(p.data), thumb: bufferToBase64(p.thumb) }))
        : rows[t]
  }
  const counts: Record<string, number> = {}
  for (const t of TABLES) counts[t] = data[t]!.length
  return { app: BACKUP_APP, formatVersion: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), counts, data }
}

export function backupFileName(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `knitting-mate-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.json`
}

// ───────────── 유효성 검사 ─────────────

type T = 'string' | 'number' | 'number?' | 'string?' | 'boolean' | 'array' | 'base64'
const REQUIRED: Record<TableName, [string, T][]> = {
  counters: [['id', 'string'], ['name', 'string'], ['currentRow', 'number'], ['startRow', 'number'], ['targetRow', 'number?'], ['createdAt', 'number'], ['lastUsedAt', 'number']],
  counterHistory: [['id', 'string'], ['counterId', 'string'], ['previousRow', 'number'], ['currentRow', 'number'], ['actionType', 'string'], ['createdAt', 'number']],
  repeatRules: [['id', 'string'], ['counterId', 'string'], ['interval', 'number'], ['totalRepeats', 'number'], ['completedRepeats', 'number'], ['startRow', 'number'], ['description', 'string']],
  workSessions: [['id', 'string'], ['counterId', 'string?'], ['date', 'string'], ['startTime', 'number'], ['endTime', 'number'], ['duration', 'number']],
  activeTimer: [['id', 'string'], ['counterId', 'string?'], ['firstStartedAt', 'number'], ['runningSince', 'number?'], ['accumulatedMs', 'number']],
  patterns: [['id', 'string'], ['counterId', 'string?'], ['title', 'string'], ['content', 'string'], ['sections', 'array'], ['createdAt', 'number'], ['updatedAt', 'number']],
  journals: [['id', 'string'], ['counterId', 'string?'], ['date', 'string'], ['content', 'string'], ['photos', 'array'], ['createdAt', 'number']],
  photos: [['id', 'string'], ['journalId', 'string'], ['data', 'base64'], ['thumb', 'base64'], ['mimeType', 'string']],
  yarns: [['id', 'string'], ['name', 'string'], ['createdAt', 'number']],
  counterYarns: [['id', 'string'], ['counterId', 'string'], ['yarnId', 'string']],
  needles: [['id', 'string'], ['type', 'string'], ['size', 'number?'], ['createdAt', 'number']],
  counterNeedles: [['id', 'string'], ['counterId', 'string'], ['needleId', 'string']],
  settings: [['id', 'string']],
  folders: [['id', 'string'], ['name', 'string'], ['color', 'string'], ['icon', 'string'], ['order', 'number']],
  counterPatterns: [['id', 'string'], ['counterId', 'string'], ['patternId', 'string']],
  pdfPositions: [['id', 'string'], ['counterId', 'string'], ['patternId', 'string'], ['page', 'number']],
}
const LABEL: Record<TableName, string> = {
  counters: '카운터',
  counterHistory: '변경 이력',
  repeatRules: '반복 구간',
  workSessions: '타이머 기록',
  activeTimer: '진행 중 타이머',
  patterns: '도안',
  journals: '작업 일지',
  photos: '사진',
  yarns: '실',
  counterYarns: '실 연결',
  needles: '바늘',
  counterNeedles: '바늘 연결',
  settings: '설정',
  folders: '폴더',
  counterPatterns: 'PDF 도안 연결',
  pdfPositions: 'PDF 열람 위치',
}

const B64 = /^[A-Za-z0-9+/]*={0,2}$/

function checkType(v: unknown, t: T): boolean {
  switch (t) {
    case 'string':
      return typeof v === 'string'
    case 'string?':
      return v === null || v === undefined || typeof v === 'string'
    case 'number':
      return typeof v === 'number' && Number.isFinite(v)
    case 'number?':
      return v === null || v === undefined || (typeof v === 'number' && Number.isFinite(v))
    case 'boolean':
      return typeof v === 'boolean'
    case 'array':
      return Array.isArray(v)
    case 'base64':
      return typeof v === 'string' && v.length % 4 === 0 && B64.test(v)
  }
}

export interface ValidationResult {
  ok: boolean
  errors: string[]
  backup?: BackupFile
  available: Record<CategoryKey, boolean> // 백업에 들어 있는 항목
  counts: Partial<Record<TableName, number>>
}

export function validateBackup(text: string): ValidationResult {
  const errors: string[] = []
  const available = Object.fromEntries(CATEGORIES.map((c) => [c.key, false])) as Record<CategoryKey, boolean>
  const fail = (msg: string): ValidationResult => ({ ok: false, errors: [msg], available, counts: {} })
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return fail('JSON 파일이 아니거나 파일이 손상되었어요.')
  }
  if (!json || typeof json !== 'object') return fail('백업 파일 형식이 아니에요.')
  const b = json as BackupFile
  if (b.app !== BACKUP_APP) return fail('Knitting Mate 백업 파일이 아니에요.')
  if (typeof b.formatVersion !== 'number' || b.formatVersion > BACKUP_FORMAT) return fail('더 새로운 버전의 앱에서 만든 백업이에요. 앱을 업데이트한 뒤 다시 시도해 주세요.')
  if (typeof b.schemaVersion !== 'number' || b.schemaVersion > SCHEMA_VERSION) return fail('더 새로운 버전의 앱에서 만든 백업이에요. 앱을 업데이트한 뒤 다시 시도해 주세요.')
  if (!b.data || typeof b.data !== 'object') return fail('백업 데이터가 비어 있어요.')

  const counts: Partial<Record<TableName, number>> = {}
  for (const t of TABLES) {
    const rows = b.data[t]
    if (rows === undefined) continue
    if (!Array.isArray(rows)) {
      errors.push(`${LABEL[t]} 데이터 형식이 올바르지 않아요.`)
      continue
    }
    counts[t] = rows.length
    const ids = new Set<string>()
    rows.forEach((row, i) => {
      if (!row || typeof row !== 'object') {
        errors.push(`${LABEL[t]} ${i + 1}번째 항목이 올바르지 않아요.`)
        return
      }
      for (const [k, ty] of REQUIRED[t]) {
        if (!checkType((row as Record<string, unknown>)[k], ty)) {
          errors.push(`${LABEL[t]} ${i + 1}번째 항목의 '${k}' 값이 올바르지 않아요.`)
          return
        }
      }
      const id = (row as { id: string }).id
      if (ids.has(id)) errors.push(`${LABEL[t]}에 같은 항목이 두 번 들어 있어요.`)
      ids.add(id)
    })
  }
  // 일지가 가리키는 사진이 실제로 들어 있는지
  if (b.data.journals && b.data.photos) {
    const photoIds = new Set(b.data.photos.map((p) => (p as { id: string }).id))
    const missing = b.data.journals.reduce((n, j) => n + ((j as { photos?: string[] }).photos ?? []).filter((id) => !photoIds.has(id)).length, 0)
    if (missing) errors.push(`작업 일지에 연결된 사진 ${missing}장이 백업 파일에 없어요.`)
  } else if (b.data.journals && !b.data.photos && b.data.journals.some((j) => ((j as { photos?: string[] }).photos ?? []).length > 0)) {
    errors.push('작업 일지의 사진 데이터가 백업 파일에 없어요.')
  }

  for (const c of CATEGORIES)
    available[c.key] = c.tables.every((t) => Array.isArray(b.data[t]) || (OPTIONAL_TABLES.includes(t) && b.data[t] === undefined))
  if (!Object.values(available).some(Boolean)) errors.push('복원할 수 있는 데이터가 없어요.')
  const uniq = [...new Set(errors)]
  return { ok: uniq.length === 0, errors: uniq.slice(0, 6), backup: uniq.length ? undefined : b, available, counts }
}

export async function currentCounts(): Promise<Record<TableName, number>> {
  const out = {} as Record<TableName, number>
  for (const t of TABLES) out[t] = await table(t).count()
  return out
}

// ───────────── 복원 ─────────────

/** 복원 직전 데이터 보관용 별도 DB (기존 DB 구조를 바꾸지 않기 위해 분리) */
class RestorePointDB extends Dexie {
  points!: Table<{ id: 'last'; createdAt: number; categories: CategoryKey[]; rows: Partial<Rows> }, string>
  constructor() {
    super('knitting-mate-restore-point')
    this.version(1).stores({ points: 'id' })
  }
}
export const restorePointDb = new RestorePointDB()

export class RestoreError extends Error {}

function toRows(b: BackupFile, t: TableName): Record<string, unknown>[] {
  const rows = (b.data[t] ?? []) as Record<string, unknown>[]
  if (t === 'photos') return rows.map((p) => ({ ...p, data: base64ToBuffer(p.data as string), thumb: base64ToBuffer(p.thumb as string) }))
  // 이전 버전 백업: 새 필드를 기본값으로 채운다 (카운터는 폴더 미지정, 진행 중)
  if (t === 'counters') return rows.map((c) => normalizeCounterFields({ ...c }))
  if (t === 'workSessions') {
    const names = new Map(((b.data.counters ?? []) as { id: string; name: string }[]).map((c) => [c.id, c.name]))
    return rows.map((s) => normalizeSessionFields({ ...s }, names))
  }
  return rows
}

async function replaceTables(source: (t: TableName) => Record<string, unknown>[], tables: TableName[]) {
  await db.transaction('rw', tables.map(table), async () => {
    for (const t of tables) {
      await table(t).clear()
      await table(t).bulkAdd(source(t))
    }
  })
}

export const tablesOf = (cats: CategoryKey[]) => CATEGORIES.filter((c) => cats.includes(c.key)).flatMap((c) => [...c.tables]) as TableName[]

/**
 * 선택한 항목을 백업 내용으로 바꾼다.
 * 1) 바뀔 항목의 현재 데이터를 별도 DB에 보관 (실패하면 아무것도 바꾸지 않음)
 * 2) 한 트랜잭션으로 교체 (중간에 실패하면 전체 취소)
 */
export async function restoreBackup(b: BackupFile, cats: CategoryKey[]): Promise<void> {
  const tables = tablesOf(cats)
  if (tables.length === 0) throw new RestoreError('복원할 항목을 골라 주세요.')
  // 사진 변환을 먼저 해서, 변환 오류가 있으면 아무것도 바꾸지 않는다
  const prepared = Object.fromEntries(tables.map((t) => [t, toRows(b, t)])) as Rows

  const current = {} as Partial<Rows>
  await db.transaction('r', tables.map(table), async () => {
    for (const t of tables) current[t] = await table(t).toArray()
  })
  try {
    await restorePointDb.points.put({ id: 'last', createdAt: Date.now(), categories: cats, rows: current })
  } catch (err) {
    const e = new RestoreError('복원 전 현재 데이터를 보관할 저장 공간이 부족해요. 현재 데이터를 백업 파일로 저장한 뒤 사진을 일부 정리하고 다시 시도해 주세요.')
    ;(e as { cause?: unknown }).cause = err
    throw e
  }
  await replaceTables((t) => prepared[t], tables)
}

export async function getRestorePoint() {
  return (await restorePointDb.points.get('last')) ?? null
}

/** 마지막 복원 되돌리기: 보관해 둔 데이터로 다시 바꾼다. */
export async function undoRestore(): Promise<void> {
  const p = await getRestorePoint()
  if (!p) throw new RestoreError('되돌릴 복원 기록이 없어요.')
  const tables = tablesOf(p.categories)
  await replaceTables((t) => (p.rows[t] ?? []) as Record<string, unknown>[], tables)
  await restorePointDb.points.delete('last')
}

// ───────────── 저장 공간 ─────────────

export interface StorageInfo {
  usage: number | null
  quota: number | null
  persisted: boolean | null
  photoCount: number
  photoBytes: number
}

export async function getStorageInfo(): Promise<StorageInfo> {
  let usage: number | null = null
  let quota: number | null = null
  let persisted: boolean | null = null
  try {
    const est = await navigator.storage?.estimate?.()
    usage = est?.usage ?? null
    quota = est?.quota ?? null
  } catch {
    /* 지원하지 않는 브라우저 */
  }
  try {
    persisted = (await navigator.storage?.persisted?.()) ?? null
  } catch {
    persisted = null
  }
  let photoCount = 0
  let photoBytes = 0
  await db.photos.each((p) => {
    photoCount += 1
    photoBytes += (p.data?.byteLength ?? 0) + (p.thumb?.byteLength ?? 0)
  })
  return { usage, quota, persisted, photoCount, photoBytes }
}

/** 저장 공간이 부족해 보이면 안내 문구를 돌려준다. 알 수 없으면 null. */
export async function storageWarning(extraBytes = 0): Promise<string | null> {
  try {
    const est = await navigator.storage?.estimate?.()
    if (!est?.quota || est.usage == null) return null
    const left = est.quota - est.usage - extraBytes
    if (left < 20 * 1024 * 1024) return '기기 저장 공간이 거의 다 찼어요. 백업 파일을 저장한 뒤 오래된 사진을 정리해 주세요.'
    if ((est.usage + extraBytes) / est.quota > 0.8) return '앱 저장 공간을 80% 넘게 쓰고 있어요. 백업 후 사진을 정리하는 것을 권해요.'
    return null
  } catch {
    return null
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n}B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)}KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)}MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)}GB`
}
