interface Props {
  label: string
  value: string
  onChange: (v: string) => void
  unit?: string
  decimal?: boolean
  placeholder?: string
  hint?: string
}

/** 모바일 숫자 입력. decimal이면 소수점 허용. */
export function NumberField({ label, value, onChange, unit, decimal, placeholder, hint }: Props) {
  return (
    <label className="block">
      <span className="text-[15px] font-semibold">{label}</span>
      <div className="mt-1.5 flex h-13 items-center rounded-2xl border border-line bg-card pr-4 focus-within:border-primary">
        <input
          className="h-full w-full min-w-0 rounded-2xl bg-transparent px-4 font-num text-xl font-bold outline-none"
          inputMode={decimal ? 'decimal' : 'numeric'}
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            let v = e.target.value.replace(',', '.')
            v = decimal ? v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') : v.replace(/\D/g, '')
            onChange(v)
          }}
        />
        {unit && <span className="shrink-0 text-sub">{unit}</span>}
      </div>
      {hint && <span className="mt-1 block text-sm text-sub">{hint}</span>}
    </label>
  )
}

export const toNum = (v: string): number | null => (v.trim() === '' || v === '.' ? null : Number(v))
