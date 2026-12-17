import Dexie from 'dexie'
import { db, newId } from './db'
import type { Counter, CounterHistory, HistoryAction } from './types'
import { endLiveFor } from './worktime'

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
  /** 생성 시 넣을 폴더. 수정할 때는 무시한다(폴더 이동은 moveCounters). */
  folderId?: string | null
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
  return db.transaction('rw', db.counters, db.folders, async () => {
    const folderId = input.folderId && (await db.folders.get(input.folderId)) ? input.folderId : null
    // 직접 정렬을 쓰는 중이라면 새 카운터가 맨 위에 오도록 가장 작은 순서보다 하나 작게 둔다
    let sortOrder: number | null = null
    const min = await db.counters.filter((c) => c.sortOrder != null).toArray()
    if (min.length) sortOrder = Math.min(...min.map((c) => c.sortOrder!)) - 1
    const counter: Counter = {
      id: newId(),
      ...data,
      currentRow: data.startRow,
      createdAt: now,
      updatedAt: now,
      lastUsedAt: now,
      folderId,
      completedAt: null,
      sortOrder,
    }
    await db.counters.add(counter)
    return counter
  })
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
  return db.transaction('rw', [db.counters, db.repeatRules, db.folders], async () => {
    const copy = await createCounter({
      name: `${src.name} (복사본)`,
      targetRow: src.targetRow,
      startRow: src.startRow,
      memo: src.memo,
      color: src.color,
      folderId: src.folderId ?? null,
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
  // 진행 중인 자동 측정이 있으면 먼저 저장한다 (기록은 연결 없이 남는다)
  await endLiveFor(id)
  await db.transaction(
    'rw',
    [db.counters, db.counterHistory, db.repeatRules, db.counterYarns, db.counterNeedles, db.patterns, db.journals, db.workSessions, db.activeTimer, db.counterPatterns, db.pdfPositions],
    async () => {
      // PDF 도안은 연결만 지우고 보관함의 원본은 남긴다
      await db.counterPatterns.where('counterId').equals(id).delete()
      await db.pdfPositions.where('counterId').equals(id).delete()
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

// ───────────── 폴더 이동, 완료, 정렬 (v2) ─────────────

/** 여러 카운터를 한 폴더로 옮긴다. folderId가 null이면 폴더에서 빼서 전체 목록에만 둔다. 다른 데이터는 건드리지 않는다. */
export async function moveCounters(ids: string[], folderId: string | null): Promise<void> {
  await db.transaction('rw', db.counters, db.folders, async () => {
    if (folderId && !(await db.folders.get(folderId))) throw new CounterError('폴더를 찾을 수 없어요.')
    await db.counters.where('id').anyOf(ids).modify({ folderId })
  })
}

/** 완료 처리: 진행 중 목록에서 빠지고 완료 작품 보관함으로 간다. 단수, 기록, 연결 데이터는 그대로다. */
export async function completeCounter(id: string, now = Date.now()): Promise<void> {
  await endLiveFor(id, now)
  const n = await db.counters.update(id, { completedAt: now, updatedAt: now })
  if (!n) throw new CounterError('카운터를 찾을 수 없어요.')
}

/** 진행 중으로 되돌린다. 같은 카운터를 그대로 되살리므로 데이터가 복제되거나 사라지지 않는다. */
export async function uncompleteCounter(id: string, now = Date.now()): Promise<void> {
  await db.transaction('rw', db.counters, db.folders, async () => {
    const c = await db.counters.get(id)
    if (!c) throw new CounterError('카운터를 찾을 수 없어요.')
    // 그사이 폴더가 삭제되었다면 폴더 미지정으로
    const folderId = c.folderId && (await db.folders.get(c.folderId)) ? c.folderId : null
    await db.counters.update(id, { completedAt: null, folderId, lastUsedAt: now, updatedAt: now })
  })
}

/** 정렬: 직접 정렬은 sortOrder 오름차순, 순서가 없는 카운터는 최근 사용순으로 그 아래. */
export function sortCounters<T extends Pick<Counter, 'lastUsedAt' | 'sortOrder'>>(list: T[], mode: 'recent' | 'manual'): T[] {
  const recent = (a: T, b: T) => b.lastUsedAt - a.lastUsedAt
  if (mode === 'recent') return [...list].sort(recent)
  return [...list].sort((a, b) => {
    if (a.sortOrder != null && b.sortOrder != null) return a.sortOrder - b.sortOrder || recent(a, b)
    if (a.sortOrder != null) return -1
    if (b.sortOrder != null) return 1
    return recent(a, b)
  })
}

/**
 * 직접 정렬 저장. orderedIds는 화면에 보이는 카운터들의 새 순서.
 * 전체 순서에서 이 카운터들이 차지하던 자리만 새 순서로 바꿔 끼우므로, 폴더 화면에서 바꿔도 다른 카운터 순서는 그대로다.
 */
export async function reorderCounters(orderedIds: string[]): Promise<void> {
  await db.transaction('rw', db.counters, async () => {
    const all = sortCounters(await db.counters.toArray(), 'manual')
    const moving = new Set(orderedIds)
    const queue = [...orderedIds]
    const next = all.map((c) => (moving.has(c.id) ? queue.shift()! : c.id))
    await Promise.all(next.map((id, i) => db.counters.update(id, { sortOrder: i })))
  })
}
