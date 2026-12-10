import { useState } from 'react'
import { NumberField, toNum } from '../components/NumberField'
import { PageHeader } from '../components/PageHeader'
import { CalcError, distribute, type DistributeResult, type KnitMode } from '../lib/calc'

function stepText(knit: number, action: string) {
  const act = action === 'inc' ? '1코 늘림' : action === 'dec' ? '2코 모아뜨기' : ''
  if (action === 'none') return `${knit}코 뜨기`
  if (knit === 0) return act
  return `${knit}코 뜨고 ${act}`
}

export function StitchPage() {
  const [start, setStart] = useState('')
  const [target, setTarget] = useState('')
  const [mode, setMode] = useState<KnitMode>('flat')
  const a = toNum(start)
  const b = toNum(target)

  let result: DistributeResult | null = null
  let error = ''
  if (a != null && b != null) {
    try {
      result = distribute(a, b, mode)
    } catch (e) {
      error = e instanceof CalcError ? e.message : '계산할 수 없어요.'
    }
  }

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="코수 계산기" back="/tools" />
      <div className="mx-auto max-w-xl space-y-5 px-5">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="시작 코수" value={start} onChange={setStart} unit="코" placeholder="40" />
          <NumberField label="목표 코수" value={target} onChange={setTarget} unit="코" placeholder="48" />
        </div>
        <div>
          <p className="text-[15px] font-semibold">뜨는 방식</p>
          <div className="mt-1.5 grid grid-cols-2 rounded-2xl bg-surface p-1">
            {([
              ['flat', '평면뜨기'],
              ['round', '원통뜨기'],
            ] as const).map(([m, label]) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`h-11 rounded-xl font-semibold ${mode === m ? 'bg-card text-ink' : 'text-sub'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 leading-relaxed text-danger" role="alert">{error}</p>}

        {result && (
          <section className="space-y-3" aria-live="polite">
            <div className="rounded-3xl border border-line bg-card p-5">
              <p className="font-semibold text-sub">
                {result.kind === 'increase' ? '늘릴 코수' : result.kind === 'decrease' ? '줄일 코수' : '코수 변화 없음'}
              </p>
              {result.kind !== 'same' && (
                <p className="mt-1 font-num text-5xl font-extrabold tabular-nums">
                  {result.change}
                  <span className="ml-1 text-xl font-bold text-sub">코</span>
                </p>
              )}
              <p className="mt-2 text-sm text-sub">
                {result.start}코 → {result.target}코 ({result.target - result.start > 0 ? '+' : ''}{result.target - result.start})
              </p>
            </div>

            {result.kind !== 'same' && (
              <div className="rounded-3xl border border-line bg-card p-5">
                <h2 className="font-bold">균등 배분 순서 (한 단)</h2>
                <ol className="mt-3 space-y-2">
                  {result.grouped.map((g, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3">
                      <span className="font-semibold">{g.times > 1 ? `(${stepText(g.knit, g.action)})` : stepText(g.knit, g.action)}</span>
                      {g.times > 1 && <span className="shrink-0 font-num font-bold text-primary-strong">× {g.times}회</span>}
                    </li>
                  ))}
                </ol>
                <div className="mt-4 space-y-1.5 text-sm leading-relaxed text-sub">
                  {mode === 'flat' ? (
                    <p>
                      평면뜨기: 단의 시작과 끝에서는 {result.kind === 'increase' ? '늘리지' : '줄이지'} 않도록, 코를 {result.groupCount}구간으로 나누고 구간 사이에서{' '}
                      {result.kind === 'increase' ? '늘려요' : '줄여요'}. 첫 구간과 마지막 구간은 그냥 떠요.
                    </p>
                  ) : (
                    <p>원통뜨기: 한 바퀴를 {result.groupCount}구간으로 나누고 각 구간 끝에서 {result.kind === 'increase' ? '늘려요' : '줄여요'}.</p>
                  )}
                  <p>
                    {result.kind === 'increase'
                      ? `기본 간격 ${result.base}코. ${result.remainder ? `남는 ${result.remainder}코는 한쪽에 몰리지 않게 구간에 1코씩 더했어요.` : '남는 코는 없어요.'}`
                      : `모아뜨기에 ${result.change * 2}코를 쓰고, 나머지 ${result.start - result.change * 2}코를 구간마다 기본 ${result.base}코씩 떠요. ${result.remainder ? `남는 ${result.remainder}코는 구간에 1코씩 더했어요.` : '남는 코는 없어요.'}`}
                  </p>
                  <p>
                    {result.kind === 'increase' ? '1코 늘림은 코와 코 사이에서 1코 만드는 방법(M1, 감아코 등)이에요.' : '2코 모아뜨기는 2코를 1코로 줄이는 방법(k2tog 등)이에요.'}
                  </p>
                  <p className="font-semibold text-success">
                    검산: 시작 {result.consumed}코를 모두 쓰고 결과 {result.check}코
                  </p>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
