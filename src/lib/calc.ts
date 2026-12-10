/** 소수 첫째 자리에서 반올림 (x.5 이상 올림). 부동소수 오차를 보정한다. */
export function roundHalfUp(x: number): number {
  return Math.floor(x + 0.5 + 1e-9)
}

/** 표시용: 소수 둘째 자리까지, 불필요한 0 제거 */
export function fmt(x: number): string {
  return String(Math.round(x * 100) / 100)
}

// ───────────── 게이지 ─────────────

export interface GaugeInput {
  stitchesPer10: number
  rowsPer10: number
  widthCm: number | null
  heightCm: number | null
}

export interface GaugeResult {
  stitchesRaw: number | null
  stitches: number | null
  rowsRaw: number | null
  rows: number | null
}

export function calcGauge({ stitchesPer10, rowsPer10, widthCm, heightCm }: GaugeInput): GaugeResult {
  const stitchesRaw = widthCm != null && stitchesPer10 > 0 ? (widthCm * stitchesPer10) / 10 : null
  const rowsRaw = heightCm != null && rowsPer10 > 0 ? (heightCm * rowsPer10) / 10 : null
  return {
    stitchesRaw,
    stitches: stitchesRaw == null ? null : roundHalfUp(stitchesRaw),
    rowsRaw,
    rows: rowsRaw == null ? null : roundHalfUp(rowsRaw),
  }
}

// ───────────── 코수 배분 ─────────────

export type KnitMode = 'flat' | 'round'

/** total을 groups개로 나눈다. 남는 코는 한쪽에 몰리지 않게 고르게 퍼뜨린다. */
export function spread(total: number, groups: number): number[] {
  if (groups <= 0) return []
  const base = Math.floor(total / groups)
  const extra = total % groups
  const out: number[] = []
  for (let i = 0; i < groups; i++) {
    // 남는 코를 가운데 쪽부터 대칭에 가깝게 배치
    const add = Math.floor(((i + 1) * extra + Math.floor(groups / 2)) / groups) - Math.floor((i * extra + Math.floor(groups / 2)) / groups)
    out.push(base + add)
  }
  return out
}

export type StepAction = 'inc' | 'dec' | 'none'

export interface Step {
  knit: number // 그냥 뜨는 코 수
  action: StepAction // 이어서 할 동작
}

export interface GroupedStep extends Step {
  times: number
}

export interface DistributeResult {
  kind: 'increase' | 'decrease' | 'same'
  start: number
  target: number
  change: number // 늘림/줄임 횟수
  steps: Step[]
  grouped: GroupedStep[]
  base: number // 기본 간격 (뜨는 코)
  remainder: number // 간격에 고르게 더해진 나머지 코
  groupCount: number
  check: number // 검산: steps로 계산한 결과 코수
  consumed: number // 검산: steps가 사용한 시작 코수
}

export class CalcError extends Error {}

/**
 * 시작 코수에서 목표 코수로 가기 위한 균등 배분.
 * - 늘림: 코와 코 사이에서 1코 늘림(M1 등). 늘림 1회 = +1코
 * - 줄임: 2코 모아뜨기(k2tog 등). 줄임 1회 = 2코를 1코로
 * - 평면뜨기(flat): 양 끝에서 늘리거나 줄이지 않도록 간격을 (횟수+1)개로 나눈다.
 * - 원통뜨기(round): 한 바퀴를 횟수만큼 나누고 각 구간 끝에서 늘리거나 줄인다.
 */
export function distribute(start: number, target: number, mode: KnitMode): DistributeResult {
  if (!Number.isInteger(start) || !Number.isInteger(target) || start <= 0 || target <= 0) {
    throw new CalcError('시작 코수와 목표 코수는 1 이상의 정수여야 해요.')
  }
  const diff = target - start
  const k = Math.abs(diff)
  const groupCount = k === 0 ? 0 : mode === 'flat' ? k + 1 : k
  let steps: Step[] = []
  let plain = start

  if (diff > 0) {
    if (mode === 'flat' && k > start - 1) {
      throw new CalcError(`평면뜨기에서 한 단에 늘릴 수 있는 최대 코수는 ${start - 1}코예요 (코와 코 사이 ${start - 1}곳). 여러 단에 나눠 늘려 주세요.`)
    }
    if (mode === 'round' && k > start) {
      throw new CalcError(`원통뜨기에서 한 바퀴에 늘릴 수 있는 최대 코수는 ${start}코예요. 여러 단에 나눠 늘려 주세요.`)
    }
    const gaps = spread(start, groupCount)
    steps = gaps.map((g, i) => ({ knit: g, action: mode === 'flat' && i === gaps.length - 1 ? 'none' : 'inc' }))
  } else if (diff < 0) {
    if (2 * k > start) {
      throw new CalcError(`2코 모아뜨기로 한 단에 줄일 수 있는 최대 코수는 ${Math.floor(start / 2)}코예요. 여러 단에 나눠 줄여 주세요.`)
    }
    if (mode === 'flat' && 2 * k > start - 2) {
      // 양 끝 1코씩은 남겨야 끝에서 줄이지 않는다
      throw new CalcError(`평면뜨기에서 양 끝 1코씩 남기고 줄일 수 있는 최대 코수는 ${Math.max(0, Math.floor((start - 2) / 2))}코예요. 여러 단에 나눠 줄여 주세요.`)
    }
    plain = start - 2 * k
    let gaps = spread(plain, groupCount)
    if (mode === 'flat') {
      // 양 끝 구간이 0이 되지 않도록 가운데 구간에서 1코씩 옮긴다
      gaps = ensureEdges(gaps)
    }
    steps = gaps.map((g, i) => ({ knit: g, action: mode === 'flat' && i === gaps.length - 1 ? 'none' : 'dec' }))
  } else {
    steps = [{ knit: start, action: 'none' }]
  }

  steps = steps.filter((s) => !(s.knit === 0 && s.action === 'none'))
  const consumed = steps.reduce((sum, s) => sum + s.knit + (s.action === 'dec' ? 2 : 0), 0)
  const check = steps.reduce((sum, s) => sum + s.knit + (s.action === 'inc' ? 1 : s.action === 'dec' ? 1 : 0), 0)
  const base = groupCount ? Math.floor((diff > 0 ? start : plain) / groupCount) : 0
  const remainder = groupCount ? (diff > 0 ? start : plain) % groupCount : 0

  return {
    kind: diff > 0 ? 'increase' : diff < 0 ? 'decrease' : 'same',
    start,
    target,
    change: k,
    steps,
    grouped: groupSteps(steps),
    base,
    remainder,
    groupCount,
    check,
    consumed,
  }
}

function ensureEdges(gaps: number[]): number[] {
  const g = [...gaps]
  const last = g.length - 1
  const take = (avoid: number) => {
    // 가장 큰 가운데 구간에서 1코 가져온다
    let best = -1
    for (let i = 1; i < last; i++) if (i !== avoid && g[i] > 1 && (best < 0 || g[i] > g[best])) best = i
    if (best < 0) for (let i = 1; i < last; i++) if (g[i] > 0 && (best < 0 || g[i] > g[best])) best = i
    if (best >= 0) g[best] -= 1
    return best >= 0
  }
  if (g[0] === 0 && take(0)) g[0] = 1
  if (last > 0 && g[last] === 0 && take(last)) g[last] = 1
  return g
}

/** 연속으로 같은 단계를 묶는다: (5코 뜨고 1코 늘림) × 4회 */
export function groupSteps(steps: Step[]): GroupedStep[] {
  const out: GroupedStep[] = []
  for (const s of steps) {
    const prev = out[out.length - 1]
    if (prev && prev.knit === s.knit && prev.action === s.action) prev.times += 1
    else out.push({ ...s, times: 1 })
  }
  return out
}

// ───────────── 반복 구간 ─────────────

export interface RepeatStatus {
  reached: number // 현재 단수 기준 도달한 회차 (0~total)
  dueNow: boolean // 현재 단이 반복할 차례인 단인가
  dueRepeat: number | null // 현재 단이 몇 회차 차례인지
  nextRow: number | null // 다음 차례 단 (모두 끝났으면 null)
  rowsUntilNext: number | null
  lastRow: number // 마지막 회차 단
  finishedByRows: boolean // 단수로 모든 회차를 지났는가
  pendingChecks: number // 도달했지만 완료 체크하지 않은 회차 수
}

/**
 * 시작 단 S, 간격 N, 총 T회: 반복할 차례인 단은 S+N, S+2N, …, S+T·N.
 * (예: 20단부터 4단마다 → 24, 28, … 단)
 */
export function repeatStatus(currentRow: number, startRow: number, interval: number, totalRepeats: number, completed: number): RepeatStatus {
  const N = Math.max(1, Math.floor(interval))
  const T = Math.max(1, Math.floor(totalRepeats))
  const offset = currentRow - startRow
  const reached = offset <= 0 ? 0 : Math.min(T, Math.floor(offset / N))
  const dueNow = offset > 0 && offset % N === 0 && offset / N <= T
  const nextIndex = reached + 1
  const nextRow = nextIndex <= T ? startRow + nextIndex * N : null
  return {
    reached,
    dueNow,
    dueRepeat: dueNow ? offset / N : null,
    nextRow,
    rowsUntilNext: nextRow == null ? null : nextRow - currentRow,
    lastRow: startRow + T * N,
    finishedByRows: reached >= T,
    pendingChecks: Math.max(0, reached - completed),
  }
}

// ───────────── 시간 ─────────────

export function formatDuration(ms: number, withSeconds = true): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return withSeconds ? `${pad(h)}:${pad(m)}:${pad(s)}` : h > 0 ? `${h}시간 ${m}분` : `${m}분`
}

export function localDate(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
