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
  /** v2: 소속 폴더. null이면 폴더 미지정(전체 목록에만 표시) */
  folderId: ID | null
  /** v2: 완료 처리 시각. null이면 진행 중 */
  completedAt: number | null
  /** v2: 직접 정렬 순서(작을수록 위). null이면 아직 직접 정렬한 적 없음 */
  sortOrder: number | null
}

export interface Folder {
  id: ID
  name: string
  color: string
  icon: string // 커스텀 아이콘 이름 (src/icons/knit.tsx의 FOLDER_ICONS)
  order: number
  createdAt: number
  updatedAt: number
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

export interface PatternStep {
  id: ID
  text: string
  done: boolean
}

export interface Pattern {
  id: ID
  counterId: ID | null
  title: string
  content: string
  steps: PatternStep[] // 뜨개 순서 (3단계에서 추가, 없으면 [])
  sections: PatternSection[] // 구간별 메모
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
  /** v2: 기록 당시 작품(카운터) 이름 */
  counterName: string
  /** v2: 카운터 상세 진입으로 자동 측정된 기록인지 (이전 수동 타이머 기록은 false) */
  auto: boolean
  /** v2: 사용자가 시각이나 시간을 고친 기록인지 */
  edited: boolean
  createdAt: number
  updatedAt: number
}

/** 진행 중인 자동 측정 세션 (항상 한 개만, id 'live') */
export interface LiveSession {
  id: 'live'
  sessionId: ID
  counterId: ID
  counterName: string
  startedAt: number
  /** 앱이 화면에 보이는 동안 주기적으로 갱신. 강제 종료 후 복구할 때 이 시각까지만 기록한다. */
  lastSeenAt: number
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
  /** 원본(긴 변 최대 1600px). iOS Safari 호환을 위해 Blob 대신 ArrayBuffer로 저장 */
  data: ArrayBuffer
  /** 목록용 썸네일(긴 변 최대 400px) */
  thumb: ArrayBuffer
  mimeType: string
  width: number
  height: number
  createdAt: number
}

export type Theme = 'light' | 'dark'
export type CounterSort = 'recent' | 'manual'

export interface Settings {
  id: 'app'
  theme: Theme
  soundEnabled: boolean
  keepScreenOn: boolean
  lastBackupAt: number | null
  counterSort: CounterSort
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  theme: 'light',
  soundEnabled: true,
  keepScreenOn: true,
  lastBackupAt: null,
  counterSort: 'recent',
}
