import { db, newId } from './db'
import type { RepeatRule } from './types'

export interface RepeatInput {
  interval: number
  description: string
  totalRepeats: number
  startRow: number
  memo: string
}

export class RepeatError extends Error {}

function clean(input: RepeatInput) {
  const interval = Math.floor(Number(input.interval))
  const totalRepeats = Math.floor(Number(input.totalRepeats))
  const startRow = Math.floor(Number(input.startRow))
  if (!input.description.trim()) throw new RepeatError('반복 내용을 입력해 주세요. (예: 1코 늘림)')
  if (!(interval >= 1)) throw new RepeatError('반복 간격은 1단 이상이어야 해요.')
  if (!(totalRepeats >= 1)) throw new RepeatError('총 반복 횟수는 1회 이상이어야 해요.')
  if (!(startRow >= 0)) throw new RepeatError('시작 단수는 0 이상이어야 해요.')
  return { interval, totalRepeats, startRow, description: input.description.trim(), memo: input.memo ?? '' }
}

export async function addRepeatRule(counterId: string, input: RepeatInput): Promise<RepeatRule> {
  const data = clean(input)
  const now = Date.now()
  const rule: RepeatRule = { id: newId(), counterId, ...data, completedRepeats: 0, createdAt: now, updatedAt: now }
  await db.repeatRules.add(rule)
  return rule
}

/** 설정을 수정한다. 완료 체크 수는 새 총 횟수를 넘지 않게 맞춘다. */
export async function updateRepeatRule(id: string, input: RepeatInput): Promise<void> {
  const data = clean(input)
  await db.transaction('rw', db.repeatRules, async () => {
    const r = await db.repeatRules.get(id)
    if (!r) throw new RepeatError('반복 설정을 찾을 수 없어요.')
    await db.repeatRules.put({ ...r, ...data, completedRepeats: Math.min(r.completedRepeats, data.totalRepeats), updatedAt: Date.now() })
  })
}

/** 완료 체크 +1 / -1 (0~총 횟수) */
export async function changeCompleted(id: string, delta: 1 | -1): Promise<void> {
  await db.transaction('rw', db.repeatRules, async () => {
    const r = await db.repeatRules.get(id)
    if (!r) return
    const next = Math.min(r.totalRepeats, Math.max(0, r.completedRepeats + delta))
    await db.repeatRules.update(id, { completedRepeats: next, updatedAt: Date.now() })
  })
}

export async function deleteRepeatRule(id: string): Promise<void> {
  await db.repeatRules.delete(id)
}

export function listRepeatRules(counterId: string) {
  return db.repeatRules.where('counterId').equals(counterId).sortBy('createdAt')
}
