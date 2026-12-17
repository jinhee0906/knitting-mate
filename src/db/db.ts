import Dexie, { type EntityTable } from 'dexie'
import type {
  ActiveTimer,
  Counter,
  CounterHistory,
  CounterNeedle,
  CounterPattern,
  CounterYarn,
  Folder,
  Journal,
  LiveSession,
  Needle,
  Pattern,
  PdfFile,
  PdfPosition,
  PdfThumb,
  Photo,
  RepeatRule,
  Settings,
  WorkSession,
  Yarn,
} from './types'

export class KnittingDB extends Dexie {
  counters!: EntityTable<Counter, 'id'>
  counterHistory!: EntityTable<CounterHistory, 'id'>
  repeatRules!: EntityTable<RepeatRule, 'id'>
  patterns!: EntityTable<Pattern, 'id'>
  yarns!: EntityTable<Yarn, 'id'>
  counterYarns!: EntityTable<CounterYarn, 'id'>
  needles!: EntityTable<Needle, 'id'>
  counterNeedles!: EntityTable<CounterNeedle, 'id'>
  workSessions!: EntityTable<WorkSession, 'id'>
  activeTimer!: EntityTable<ActiveTimer, 'id'>
  journals!: EntityTable<Journal, 'id'>
  photos!: EntityTable<Photo, 'id'>
  settings!: EntityTable<Settings, 'id'>
  folders!: EntityTable<Folder, 'id'>
  liveSession!: EntityTable<LiveSession, 'id'>
  pdfFiles!: EntityTable<PdfFile, 'id'>
  pdfThumbs!: EntityTable<PdfThumb, 'id'>
  counterPatterns!: EntityTable<CounterPattern, 'id'>
  pdfPositions!: EntityTable<PdfPosition, 'id'>

  constructor(name = 'knitting-mate') {
    super(name)
    // 스키마 버전 1: 모든 단계의 테이블을 처음부터 정의해 이후 데이터 이전을 최소화한다.
    // 구조를 바꿀 때는 version(2)를 추가하고 upgrade()로 기존 데이터를 옮긴다. 기존 데이터를 지우지 않는다.
    this.version(1).stores({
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
    })
    // 스키마 버전 2: 폴더, 완료 작품, 직접 정렬, 자동 작업 시간 측정, PDF 도안.
    // 기존 데이터는 지우지 않고 새 필드만 채운다. 기존 카운터는 모두 폴더 미지정, 진행 중 상태로 둔다.
    // upgrade()는 한 트랜잭션으로 실행되므로 중간에 실패하면 버전 1 데이터가 그대로 남는다.
    this.version(2)
      .stores({
        counters: 'id, lastUsedAt, createdAt, folderId, completedAt',
        folders: 'id, order',
        liveSession: 'id',
        // PDF 도안
        pdfFiles: 'id',
        pdfThumbs: 'id',
        counterPatterns: 'id, counterId, patternId, &[counterId+patternId]',
        pdfPositions: 'id, counterId, patternId',
      })
      .upgrade(async (tx) => {
        const names = new Map<string, string>()
        await tx
          .table('counters')
          .toCollection()
          .modify((c: Record<string, unknown>) => {
            names.set(c.id as string, (c.name as string) ?? '')
            normalizeCounterFields(c)
          })
        await tx
          .table('workSessions')
          .toCollection()
          .modify((s: Record<string, unknown>) => normalizeSessionFields(s, names))
      })
  }
}

/** 이전 버전 작업 기록에 새 필드를 채운다 (DB 업그레이드와 백업 복원에서 같이 쓴다). */
export function normalizeSessionFields(s: Record<string, unknown>, names?: Map<string, string>) {
  if (typeof s.counterName !== 'string') s.counterName = (s.counterId && names?.get(s.counterId as string)) || ''
  if (typeof s.auto !== 'boolean') s.auto = false
  if (typeof s.edited !== 'boolean') s.edited = false
  if (typeof s.createdAt !== 'number') s.createdAt = (s.endTime as number) ?? (s.startTime as number) ?? 0
  if (typeof s.updatedAt !== 'number') s.updatedAt = s.createdAt
  return s
}

/** 이전 버전 카운터에 새 필드를 채운다. */
export function normalizeCounterFields(c: Record<string, unknown>) {
  if (c.folderId === undefined) c.folderId = null
  if (c.completedAt === undefined) c.completedAt = null
  if (c.sortOrder === undefined) c.sortOrder = null
  return c
}

export const db = new KnittingDB()

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
