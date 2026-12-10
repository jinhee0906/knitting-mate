import { useState } from 'react'
import { NumberField, toNum } from '../components/NumberField'
import { PageHeader } from '../components/PageHeader'
import { calcGauge, fmt } from '../lib/calc'

function ResultRow({ label, raw, value, formula, unit }: { label: string; raw: number | null; value: number | null; formula: string; unit: string }) {
  return (
    <div className="rounded-3xl border border-line bg-card p-5">
      <p className="text-sub font-semibold">{label}</p>
      {value == null ? (
        <p className="mt-2 text-sub">값을 입력하면 계산돼요</p>
      ) : (
        <>
          <p className="mt-1 font-num text-5xl font-extrabold tabular-nums">
            {value}
            <span className="ml-1 text-xl font-bold text-sub">{unit}</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-sub">
            {formula} = <b className="text-ink">{fmt(raw!)}</b>
            {raw !== value && <> → 반올림 {value}{unit}</>}
          </p>
        </>
      )}
    </div>
  )
}

export function GaugePage() {
  const [sts, setSts] = useState('')
  const [rows, setRows] = useState('')
  const [w, setW] = useState('')
  const [h, setH] = useState('')
  const s = toNum(sts) ?? 0
  const r = toNum(rows) ?? 0
  const width = toNum(w)
  const height = toNum(h)
  const res = calcGauge({ stitchesPer10: s, rowsPer10: r, widthCm: width, heightCm: height })

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="게이지 계산기" back="/tools" />
      <div className="mx-auto max-w-xl space-y-5 px-5">
        <section>
          <h2 className="mb-2 font-bold">내 게이지 (10cm × 10cm)</h2>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="10cm당 코수" value={sts} onChange={setSts} unit="코" decimal placeholder="22" />
            <NumberField label="10cm당 단수" value={rows} onChange={setRows} unit="단" decimal placeholder="30" />
          </div>
        </section>
        <section>
          <h2 className="mb-2 font-bold">원하는 크기</h2>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="가로" value={w} onChange={setW} unit="cm" decimal placeholder="50" />
            <NumberField label="세로" value={h} onChange={setH} unit="cm" decimal placeholder="60" />
          </div>
        </section>
        <section className="space-y-3" aria-live="polite">
          <ResultRow label="필요한 코수" raw={res.stitchesRaw} value={s > 0 ? res.stitches : null} formula={`${fmt(width ?? 0)}cm × ${fmt(s)}코 ÷ 10`} unit="코" />
          <ResultRow label="필요한 단수" raw={res.rowsRaw} value={r > 0 ? res.rows : null} formula={`${fmt(height ?? 0)}cm × ${fmt(r)}단 ÷ 10`} unit="단" />
        </section>
        <p className="rounded-2xl bg-surface px-4 py-3 text-sm leading-relaxed text-sub">
          계산 기준: 필요 코수 = 가로 × 10cm당 코수 ÷ 10, 필요 단수 = 세로 × 10cm당 단수 ÷ 10. 결과는 소수 첫째 자리에서 반올림해요 (0.5 이상 올림). 무늬 반복이나 가장자리 코가 있다면 결과에 맞춰 조정해 주세요.
        </p>
      </div>
    </div>
  )
}
