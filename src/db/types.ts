export type ID = string

export interface Counter {
  id: ID
  name: string
  targetRow: number | null
  startRow: number
  currentRow: number
  memo: string
  color: string
  createdAt: number
  updatedAt: number
  lastUsedAt: number
}

export type HistoryAction = 'increment' | 'decrement' | 'reset' | 'restore' | 'edit'

export interface CounterHistory {
  id: ID
  counterId: ID
  previousRow: number
  currentRow: number
  actionType: HistoryAction
  restoredFromId?: ID
  createdAt: number
}

export interface RepeatRule {
  id: ID
  counterId: ID
  interval: number
  description: string
  totalRepeats: number
  completedRepeats: number
  startRow: number
  memo: string
  createdAt: number
  updatedAt: number
}

export interface PatternSection {
  id: ID
  title: string
  content: string
}

export interface Pattern {
  id: ID
  counterId: ID | null
  title: string
  content: string
  sections: PatternSection[]
  createdAt: number
  updatedAt: number
}

export type AmountUnit = 'g' | 'm'

export interface Yarn {
  id: ID
  name: string
  brand: string
  color: string
  material: string
  weight: number | null
  unit: AmountUnit
  purchaseInfo: string
  usedAmount: number | null
  remainingAmount: number | null
  memo: string
  createdAt: number
  updatedAt: number
}

export interface CounterYarn {
  id: ID
  counterId: ID
  yarnId: ID
  usedAmount: number | null
  memo: string
  createdAt: number
}

export type NeedleType = '대바늘' | '줄바늘' | '코바늘' | '기타'

export interface Needle {
  id: ID
  type: NeedleType
  size: number | null
  length: string
  brand: string
  quantity: number
  memo: string
  createdAt: number
  updatedAt: number
}

export interface CounterNeedle {
  id: ID
  counterId: ID
  needleId: ID
  createdAt: number
}

export interface WorkSession {
  id: ID
  counterId: ID | null
  date: string // YYYY-MM-DD (시작 기준, 기기 시간대)
  startTime: number
  endTime: number
  duration: number // ms
}

export interface ActiveTimer {
  id: 'active'
  counterId: ID | null
  firstStartedAt: number
  runningSince: number | null // null이면 일시정지
  accumulatedMs: number
}

export interface Journal {
  id: ID
  counterId: ID | null
  date: string
  content: string
  photos: ID[]
  workDuration: number | null // 분
  memo: string
  createdAt: number
  updatedAt: number
}

export interface Photo {
  id: ID
  journalId: ID
  blob: Blob
  mimeType: string
  createdAt: number
}

export type Theme = 'light' | 'dark'

export interface Settings {
  id: 'app'
  theme: Theme
  soundEnabled: boolean
  keepScreenOn: boolean
  lastBackupAt: number | null
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  theme: 'light',
  soundEnabled: true,
  keepScreenOn: true,
  lastBackupAt: null,
}
