import Dexie, { type EntityTable } from 'dexie'
import type {
  ActiveTimer,
  Counter,
  CounterHistory,
  CounterNeedle,
  CounterYarn,
  Journal,
  Needle,
  Pattern,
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
  }
}

export const db = new KnittingDB()

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
