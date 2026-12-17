import { useLiveQuery } from 'dexie-react-hooks'
import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { COUNTER_COLORS, CounterError, createCounter, updateCounter } from '../db/counters'
import { db } from '../db/db'
import { listFolders } from '../db/folders'

const fieldCls = 'mt-2 h-13 w-full rounded-2xl border border-line bg-card px-4 text-[17px] outline-none focus:border-primary'

export function CounterFormPage() {
  const { id } = useParams()
  const editing = Boolean(id)
  const navigate = useNavigate()
  const existing = useLiveQuery(() => (id ? db.counters.get(id) : undefined), [id])
  const folders = useLiveQuery(() => listFolders(), [])
  const [params] = useSearchParams()
  const [folderId, setFolderId] = useState<string>(params.get('folder') ?? '')

  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [start, setStart] = useState('0')
  const [memo, setMemo] = useState('')
  const [color, setColor] = useState<string>(COUNTER_COLORS[0])
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(!editing)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (existing && !loaded) {
      setName(existing.name)
      setTarget(existing.targetRow ? String(existing.targetRow) : '')
      setStart(String(existing.startRow))
      setMemo(existing.memo)
      setColor(existing.color)
      setLoaded(true)
    }
  }, [existing, loaded])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setError('')
    const input = {
      name,
      targetRow: target.trim() === '' ? null : Number(target),
      startRow: start.trim() === '' ? 0 : Number(start),
      memo,
      color,
      folderId: folderId || null,
    }
    try {
      setSaving(true)
      if (id) {
        await updateCounter(id, input)
        navigate(-1)
      } else {
        const c = await createCounter(input)
        navigate(`/counter/${c.id}`, { replace: true })
      }
    } catch (err) {
      setError(err instanceof CounterError ? err.message : '저장하지 못했어요. 다시 시도해 주세요.')
      setSaving(false)
    }
  }

  if (editing && existing === undefined && !loaded) return <PageHeader title="카운터 수정" back />
  if (editing && existing === null) return <PageHeader title="카운터를 찾을 수 없어요" back="/" />

  return (
    <div className="min-h-dvh">
      <PageHeader title={editing ? '카운터 수정' : '새 카운터'} back />
      <form onSubmit={submit} className="mx-auto max-w-xl space-y-6 px-5 pb-32 pt-2">
        <label className="block">
          <span className="font-semibold">카운터 이름 <span className="text-danger">*</span></span>
          <input className={fieldCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 겨울 목도리 몸판" maxLength={40} autoFocus={!editing} />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="font-semibold">목표 단수</span>
            <input className={fieldCls} inputMode="numeric" pattern="[0-9]*" value={target} onChange={(e) => setTarget(e.target.value.replace(/\D/g, ''))} placeholder="선택" />
          </label>
          <label className="block">
            <span className="font-semibold">시작 단수</span>
            <input className={fieldCls} inputMode="numeric" pattern="[0-9]*" value={start} onChange={(e) => setStart(e.target.value.replace(/\D/g, ''))} placeholder="0" />
          </label>
        </div>
        {editing && <p className="-mt-3 text-sm text-sub">시작 단수를 바꿔도 현재 단수는 그대로예요. 초기화하면 시작 단수로 돌아가요.</p>}

        <fieldset>
          <legend className="font-semibold">색상</legend>
          <div className="mt-3 flex flex-wrap gap-3">
            {COUNTER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`색상 ${c}`}
                aria-pressed={color === c}
                className={`flex h-11 w-11 items-center justify-center rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-ink ring-offset-bg' : ''}`}
                style={{ background: c }}
              >
                {color === c && <Check size={20} color="white" strokeWidth={3} />}
              </button>
            ))}
          </div>
        </fieldset>

        {!editing && folders && folders.length > 0 && (
          <label className="block">
            <span className="font-semibold">폴더</span>
            <select className={`${fieldCls} font-semibold`} value={folderId} onChange={(e) => setFolderId(e.target.value)}>
              <option value="">폴더 없음 (전체 목록에만)</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </label>
        )}

        <label className="block">
          <span className="font-semibold">메모</span>
          <textarea className={`${fieldCls} h-28 py-3 leading-relaxed`} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="선택" />
        </label>

        {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-danger" role="alert">{error}</p>}

        <div className="pb-safe fixed inset-x-0 bottom-0 bg-bg/95 px-5 pt-3 pb-4">
          <button type="submit" disabled={saving} className="mx-auto block h-14 w-full max-w-xl rounded-2xl bg-primary text-lg font-bold text-white disabled:opacity-60">
            {editing ? '저장' : '만들기'}
          </button>
        </div>
      </form>
    </div>
  )
}
