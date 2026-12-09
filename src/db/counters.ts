import Dexie from 'dexie'
import { db, newId } from './db'
import type { Counter, CounterHistory, HistoryAction } from './types'

export const COUNTER_COLORS = [
  '#A28D75', // 브라운
  '#C9A38B', // 로즈 베이지
  '#B8A57A', // 머스터드
  '#9AA58A', // 세이지
  '#8FA3A6', // 블루 그레이
  '#A592A8', // 라벤더
  '#C08F87', // 테라코타
  '#8C8279', // 토프
] as const

export interface CounterInput {
  name: string
  targetRow: number | null
  startRow: number
  memo: string
  color: string
}

export class CounterError extends Error {}

function cleanInput(input: CounterInput): CounterInput {
  const name = input.name.trim()
  if (!name) throw new CounterError('카운터 이름을 입력해 주세요.')
  const startRow = Math.max(0, Math.floor(Number(input.startRow) || 0))
  let targetRow: number | null = null
  if (input.targetRow !== null && input.targetRow !== undefined && !Number.isNaN(input.targetRow)) {
    targetRow = Math.floor(input.targetRow)
    if (targetRow <= 0) throw new CounterError('목표 단수는 1 이상이어야 해요.')
  }
  return { name, targetRow, startRow, memo: input.memo ?? '', color: input.color || COUNTER_COLORS[0] }
}

export async function createCounter(input: CounterInput): Promise<Counter> {
  const data = cleanInput(input)
  const now = Date.now()
  const counter: Counter = {
    id: newId(),
    ...data,
    currentRow: data.startRow,
    createdAt: now,
    updatedAt: now,
    lastUsedAt: now,
  }
  await db.counters.add(counter)
  return counter
}

/** 이름, 목표, 시작 단수, 메모, 색상을 수정한다. 현재 단수는 바꾸지 않는다. */
export async function updateCounter(id: string, input: CounterInput): Promise<void> {
  const data = cleanInput(input)
  await db.counters.update(id, { ...data, updatedAt: Date.now() })
}

/** 단수 변경과 이력 기록을 한 트랜잭션으로 처리한다. */
async function applyRowChange(
  id: string,
  actionType: HistoryAction,
  compute: (c: Counter) => number,
  restoredFromId?: string,
): Promise<Counter | undefined> {
  return db.transaction('rw', db.counters, db.counterHistory, async () => {
    const counter = await db.counters.get(id)
    if (!counter) throw new CounterError('카운터를 찾을 수 없어요.')
    const next = Math.max(0, Math.floor(compute(counter)))
    // 이력 순서가 항상 보장되도록 같은 카운터의 마지막 이력보다 시각을 1ms 이상 늦게 기록한다.
    const last = await db.counterHistory
      .where('[counterId+createdAt]')
      .between([id, Dexie.minKey], [id, Dexie.maxKey])
      .last()
    const now = Math.max(Date.now(), (last?.createdAt ?? 0) + 1)
    if (next === counter.currentRow && actionType === 'decrement') {
      // 0에서 -1: 변화가 없으므로 이력을 남기지 않는다.
      return counter
    }
    const entry: CounterHistory = {
      id: newId(),
      counterId: id,
      previousRow: counter.currentRow,
      currentRow: next,
      actionType,
      createdAt: now,
      ...(restoredFromId ? { restoredFromId } : {}),
    }
    await db.counterHistory.add(entry)
    const updated = { ...counter, currentRow: next, updatedAt: now, lastUsedAt: now }
    await db.counters.put(updated)
    return updated
  })
}

export const increment = (id: string) => applyRowChange(id, 'increment', (c) => c.currentRow + 1)
export const decrement = (id: string) => applyRowChange(id, 'decrement', (c) => c.currentRow - 1)
/** 초기화: 시작 단수로 되돌린다. 기존 이력은 그대로 보존된다. */
export const resetCounter = (id: string) => applyRowChange(id, 'reset', (c) => c.startRow)

/** 이력의 한 시점(그 변경 직후 단수)으로 복구한다. 복구도 새 이력으로 남는다. */
export async function restoreToHistory(counterId: string, historyId: string) {
  const entry = await db.counterHistory.get(historyId)
  if (!entry || entry.counterId !== counterId) throw new CounterError('이력을 찾을 수 없어요.')
  return applyRowChange(counterId, 'restore', () => entry.currentRow, historyId)
}

export async function touchCounter(id: string) {
  await db.counters.update(id, { lastUsedAt: Date.now() })
}

/** 복제: 설정(이름, 목표, 시작 단수, 메모, 색상)을 복사하고 단수는 시작 단수에서 새로 시작한다. */
export async function duplicateCounter(id: string): Promise<Counter> {
  const src = await db.counters.get(id)
  if (!src) throw new CounterError('카운터를 찾을 수 없어요.')
  return db.transaction('rw', [db.counters, db.repeatRules], async () => {
    const copy = await createCounter({
      name: `${src.name} (복사본)`,
      targetRow: src.targetRow,
      startRow: src.startRow,
      memo: src.memo,
      color: src.color,
    })
    const rules = await db.repeatRules.where('counterId').equals(id).toArray()
    const now = Date.now()
    await db.repeatRules.bulkAdd(
      rules.map((r) => ({ ...r, id: newId(), counterId: copy.id, completedRepeats: 0, createdAt: now, updatedAt: now })),
    )
    return copy
  })
}

/**
 * 삭제: 카운터와 그 변경 이력, 반복 설정, 실/바늘 연결을 지운다.
 * 도안, 작업 일지, 타이머 기록은 지우지 않고 연결만 해제한다.
 */
export async function deleteCounter(id: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.counters, db.counterHistory, db.repeatRules, db.counterYarns, db.counterNeedles, db.patterns, db.journals, db.workSessions, db.activeTimer],
    async () => {
      await db.counterHistory.where('counterId').equals(id).delete()
      await db.repeatRules.where('counterId').equals(id).delete()
      await db.counterYarns.where('counterId').equals(id).delete()
      await db.counterNeedles.where('counterId').equals(id).delete()
      await db.patterns.where('counterId').equals(id).modify({ counterId: null })
      await db.journals.where('counterId').equals(id).modify({ counterId: null })
      await db.workSessions.where('counterId').equals(id).modify({ counterId: null })
      await db.activeTimer.where('id').equals('active').filter((t) => t.counterId === id).modify({ counterId: null })
      await db.counters.delete(id)
    },
  )
}

export async function getHistory(counterId: string): Promise<CounterHistory[]> {
  return db.counterHistory
    .where('[counterId+createdAt]')
    .between([counterId, Dexie.minKey], [counterId, Dexie.maxKey])
    .reverse()
    .toArray()
}

export interface Progress {
  percent: number // 0~100 (표시용, 100에서 멈춤)
  reached: boolean
  remaining: number // 목표까지 남은 단수 (초과 시 0)
  over: number // 목표 초과 단수
}

/** 진행률 = 현재 단수 / 목표 단수. 목표가 없으면 null. */
export function getProgress(currentRow: number, targetRow: number | null): Progress | null {
  if (!targetRow || targetRow <= 0) return null
  const ratio = currentRow / targetRow
  return {
    percent: Math.min(100, Math.floor(ratio * 100)),
    reached: currentRow >= targetRow,
    remaining: Math.max(0, targetRow - currentRow),
    over: Math.max(0, currentRow - targetRow),
  }
}

export const ACTION_LABEL: Record<HistoryAction, string> = {
  increment: '+1',
  decrement: '-1',
  reset: '초기화',
  restore: '복구',
  edit: '수정',
}
