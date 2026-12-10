import { describe, expect, it } from 'vitest'
import { calcGauge, distribute, groupSteps, repeatStatus, roundHalfUp, spread, type KnitMode } from './calc'

describe('반올림', () => {
  it('x.5 이상은 올리고 미만은 버린다 (부동소수 오차 보정)', () => {
    expect(roundHalfUp(2.5)).toBe(3)
    expect(roundHalfUp(2.49)).toBe(2)
    expect(roundHalfUp(110)).toBe(110)
  })
  it('부동소수 곱셈 결과 x.5가 x.4999…로 나와도 올린다', () => {
    expect(roundHalfUp((35 * 2.3) / 10)).toBe(8) // 8.05 → 8
    expect(roundHalfUp((15 * 2.1) / 10)).toBe(3) // 3.15
    expect(roundHalfUp((45 * 2.1) / 10)).toBe(9) // 9.45
    expect(roundHalfUp((25 * 1.3) / 10)).toBe(3) // 3.25
    expect(roundHalfUp((0.5 * 3) / 1)).toBe(2) // 1.5
  })
})

describe('게이지 계산', () => {
  it('필요 코수 = 가로 × 10cm당 코수 ÷ 10, 필요 단수 = 세로 × 10cm당 단수 ÷ 10', () => {
    const r = calcGauge({ stitchesPer10: 22, rowsPer10: 30, widthCm: 50, heightCm: 60 })
    expect(r).toEqual({ stitchesRaw: 110, stitches: 110, rowsRaw: 180, rows: 180 })
  })
  it('소수 결과를 반올림 기준대로 정수로 만든다', () => {
    const r = calcGauge({ stitchesPer10: 23, rowsPer10: 31, widthCm: 45, heightCm: 25 })
    expect(r.stitchesRaw).toBeCloseTo(103.5)
    expect(r.stitches).toBe(104)
    expect(r.rowsRaw).toBeCloseTo(77.5)
    expect(r.rows).toBe(78)
    const r2 = calcGauge({ stitchesPer10: 18.5, rowsPer10: 24, widthCm: 33, heightCm: 12.3 })
    expect(r2.stitchesRaw).toBeCloseTo(61.05)
    expect(r2.stitches).toBe(61)
    expect(r2.rowsRaw).toBeCloseTo(29.52)
    expect(r2.rows).toBe(30)
  })
  it('가로나 세로가 비어 있으면 그 값만 계산하지 않는다', () => {
    const r = calcGauge({ stitchesPer10: 20, rowsPer10: 28, widthCm: 40, heightCm: null })
    expect(r.stitches).toBe(80)
    expect(r.rows).toBeNull()
  })
})

describe('나머지 고르게 나누기', () => {
  it('합이 맞고 구간 차이는 최대 1', () => {
    for (let total = 0; total <= 60; total++) {
      for (let g = 1; g <= 15; g++) {
        const s = spread(total, g)
        expect(s).toHaveLength(g)
        expect(s.reduce((a, b) => a + b, 0)).toBe(total)
        expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1)
      }
    }
  })
})

/** 계산 결과 순서대로 실제로 떠 보는 시뮬레이션: 사용한 코수와 결과 코수를 센다 */
function simulate(steps: { knit: number; action: string }[]) {
  let used = 0
  let made = 0
  const actionsAt: number[] = []
  for (const s of steps) {
    used += s.knit
    made += s.knit
    if (s.action === 'inc') {
      actionsAt.push(used)
      made += 1
    } else if (s.action === 'dec') {
      used += 2
      made += 1
      actionsAt.push(used)
    }
  }
  return { used, made, actionsAt }
}

describe('코수 계산기: 늘림/줄임 균등 배분', () => {
  it('예시: 평면 40코 → 44코는 (8코 뜨고 1코 늘림) × 4회, 8코 뜨기', () => {
    const r = distribute(40, 44, 'flat')
    expect(r.kind).toBe('increase')
    expect(r.change).toBe(4)
    expect(r.grouped).toEqual([
      { knit: 8, action: 'inc', times: 4 },
      { knit: 8, action: 'none', times: 1 },
    ])
  })
  it('예시: 원통 60코 → 72코는 (5코 뜨고 1코 늘림) × 12회', () => {
    const r = distribute(60, 72, 'round')
    expect(r.grouped).toEqual([{ knit: 5, action: 'inc', times: 12 }])
  })
  it('예시: 원통 80코 → 70코는 (6코 뜨고 2코 모아뜨기) × 10회', () => {
    const r = distribute(80, 70, 'round')
    expect(r.kind).toBe('decrease')
    expect(r.grouped).toEqual([{ knit: 6, action: 'dec', times: 10 }])
  })
  it('모든 조합에서 시작 코수를 정확히 다 쓰고 목표 코수가 된다', () => {
    for (const mode of ['flat', 'round'] as KnitMode[]) {
      for (let start = 1; start <= 70; start++) {
        for (let target = 1; target <= 110; target++) {
          let r
          try {
            r = distribute(start, target, mode)
          } catch {
            continue
          }
          const sim = simulate(r.steps)
          expect(sim.used, `${mode} ${start}->${target}`).toBe(start)
          expect(sim.made, `${mode} ${start}->${target}`).toBe(target)
          expect(r.check).toBe(target)
          expect(r.consumed).toBe(start)
          expect(sim.actionsAt).toHaveLength(Math.abs(target - start))
          if (mode === 'flat' && r.kind !== 'same') {
            // 평면뜨기: 첫 코 전, 마지막 코 뒤에서는 늘리거나 줄이지 않는다
            expect(r.steps[0].knit, `${start}->${target} 시작 끝`).toBeGreaterThan(0)
            expect(r.steps[r.steps.length - 1].action).toBe('none')
            expect(r.steps[r.steps.length - 1].knit, `${start}->${target} 끝`).toBeGreaterThan(0)
          }
        }
      }
    }
  })
  it('늘림 간격은 고르게(차이 최대 1) 배분된다', () => {
    const r = distribute(50, 57, 'round')
    const knits = r.steps.map((s) => s.knit)
    expect(Math.max(...knits) - Math.min(...knits)).toBeLessThanOrEqual(1)
    expect(r.base).toBe(7)
    expect(r.remainder).toBe(1)
  })
  it('불가능한 경우는 이유와 함께 거부한다', () => {
    expect(() => distribute(10, 4, 'round')).toThrow(/최대 코수는 5코/)
    expect(() => distribute(10, 5, 'flat')).toThrow(/양 끝/)
    expect(() => distribute(10, 21, 'round')).toThrow()
    expect(() => distribute(10, 20, 'flat')).toThrow(/9코/)
    expect(() => distribute(0, 10, 'flat')).toThrow()
  })
  it('같은 코수면 변화 없음', () => {
    const r = distribute(30, 30, 'flat')
    expect(r.kind).toBe('same')
    expect(r.change).toBe(0)
  })
  it('groupSteps는 연속된 같은 단계만 묶는다', () => {
    expect(groupSteps([{ knit: 3, action: 'inc' }, { knit: 3, action: 'inc' }, { knit: 4, action: 'inc' }, { knit: 3, action: 'inc' }])).toEqual([
      { knit: 3, action: 'inc', times: 2 },
      { knit: 4, action: 'inc', times: 1 },
      { knit: 3, action: 'inc', times: 1 },
    ])
  })
})

describe('반복 구간', () => {
  // 20단부터 4단마다 10회 → 24, 28, …, 60단
  const st = (row: number, done = 0) => repeatStatus(row, 20, 4, 10, done)
  it('시작 전과 시작 단', () => {
    expect(st(10)).toMatchObject({ reached: 0, dueNow: false, nextRow: 24, rowsUntilNext: 14 })
    expect(st(20)).toMatchObject({ reached: 0, dueNow: false, nextRow: 24, rowsUntilNext: 4 })
  })
  it('차례인 단에서 dueNow와 회차를 알려 준다', () => {
    expect(st(24)).toMatchObject({ reached: 1, dueNow: true, dueRepeat: 1, nextRow: 28 })
    expect(st(27)).toMatchObject({ reached: 1, dueNow: false, nextRow: 28, rowsUntilNext: 1 })
    expect(st(28)).toMatchObject({ reached: 2, dueNow: true, dueRepeat: 2 })
  })
  it('마지막 회차와 그 이후', () => {
    expect(st(60)).toMatchObject({ reached: 10, dueNow: true, dueRepeat: 10, nextRow: null, finishedByRows: true, lastRow: 60 })
    expect(st(64)).toMatchObject({ reached: 10, dueNow: false, nextRow: null, finishedByRows: true })
  })
  it('완료 체크와 별개로 체크하지 않은 회차 수를 센다', () => {
    expect(st(33, 1).pendingChecks).toBe(2)
    expect(st(33, 3).pendingChecks).toBe(0)
  })
  it('간격 1, 2단마다 같은 경계값', () => {
    expect(repeatStatus(5, 0, 1, 3, 0)).toMatchObject({ reached: 3, dueNow: false, finishedByRows: true })
    expect(repeatStatus(3, 0, 1, 3, 0)).toMatchObject({ reached: 3, dueNow: true, dueRepeat: 3 })
    expect(repeatStatus(6, 0, 2, 5, 0)).toMatchObject({ reached: 3, dueNow: true, nextRow: 8 })
  })
})
