import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { LinkedCounters } from '../components/LinkedCounters'
import { PageHeader } from '../components/PageHeader'
import { AutoTextarea, Field, inputCls, SaveStatus, Segmented } from '../components/ui'
import { db, newId } from '../db/db'
import { deleteNeedle, deleteYarn, linkNeedle, linkYarn, NEEDLE_DEFAULTS, NEEDLE_TYPES, saveNeedle, saveYarn, YARN_DEFAULTS } from '../db/records'
import type { AmountUnit, Needle, NeedleType, Yarn } from '../db/types'
import { safe } from '../lib/errors'
import { useAutoSave } from '../lib/useAutoSave'

const numOrNull = (v: string) => (v.trim() === '' || v === '.' ? null : Number(v))
const cleanDecimal = (v: string) => v.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')
const numText = (v: number | null | undefined) => (v == null ? '' : String(v))

function DeleteButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex h-11 w-11 items-center justify-center rounded-full text-sub active:bg-surface">
      <Trash2 size={20} />
    </button>
  )
}

// ───────────── 실 ─────────────

type YarnDraft = Omit<Yarn, 'id' | 'createdAt' | 'updatedAt' | 'weight' | 'usedAmount' | 'remainingAmount'> & { weight: string; usedAmount: string; remainingAmount: string }

export function YarnEditPage() {
  const params = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const id = useMemo(() => params.id ?? newId(), [params.id])
  const isNew = !params.id
  const linkTo = search.get('counter')
  const stored = useLiveQuery(async () => (await db.yarns.get(id)) ?? null, [id])
  const [draft, setDraft] = useState<YarnDraft | null>(isNew ? { ...YARN_DEFAULTS, weight: '', usedAmount: '', remainingAmount: '' } : null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!isNew && stored && !draft) setDraft({ ...YARN_DEFAULTS, ...stored, weight: numText(stored.weight), usedAmount: numText(stored.usedAmount), remainingAmount: numText(stored.remainingAmount) })
  }, [stored, isNew, draft])

  const { state, savedAt, cancel } = useAutoSave(
    draft,
    async (d) => {
      const existed = !!(await db.yarns.get(id))
      await saveYarn(id, { ...d!, weight: numOrNull(d!.weight), usedAmount: numOrNull(d!.usedAmount), remainingAmount: numOrNull(d!.remainingAmount) })
      if (!existed && linkTo) await linkYarn(linkTo, id)
    },
    { ready: draft !== null, shouldSave: (d) => !!d && (!!stored || d.name.trim() !== '') },
  )

  if (!isNew && stored === null) return <PageHeader title="실을 찾을 수 없어요" back="/materials" />
  if (!draft) return <PageHeader title="실" back />
  const set = (patch: Partial<YarnDraft>) => setDraft((d) => ({ ...d!, ...patch }))
  const unit = draft.unit

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title={stored ? '실 정보' : '실 등록'} back right={stored ? <DeleteButton label="실 삭제" onClick={() => setConfirmDelete(true)} /> : undefined} />
      <div className="mx-auto max-w-xl space-y-4 px-5">
        <div className="flex justify-between">
          <SaveStatus state={state} savedAt={savedAt} />
          {!stored && <span className="text-sm text-sub">실 이름을 입력하면 저장돼요</span>}
        </div>
        <Field label="실 이름 *">
          <input className={`${inputCls} font-bold`} value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="예: 메리노 울 DK" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="브랜드"><input className={inputCls} value={draft.brand} onChange={(e) => set({ brand: e.target.value })} /></Field>
          <Field label="색상"><input className={inputCls} value={draft.color} onChange={(e) => set({ color: e.target.value })} placeholder="예: 오트밀 #03" /></Field>
        </div>
        <Field label="소재"><input className={inputCls} value={draft.material} onChange={(e) => set({ material: e.target.value })} placeholder="예: 울 100%" /></Field>
        <div>
          <p className="text-[15px] font-semibold">양 단위</p>
          <div className="mt-1.5">
            <Segmented<AmountUnit> value={unit} options={[['g', '그램 (g)'], ['m', '미터 (m)']]} onChange={(v) => set({ unit: v })} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label={`실 중량 (${unit})`}><input className={`${inputCls} font-num font-bold`} inputMode="decimal" value={draft.weight} onChange={(e) => set({ weight: cleanDecimal(e.target.value) })} placeholder="50" /></Field>
          <Field label={`사용량 (${unit})`}><input className={`${inputCls} font-num font-bold`} inputMode="decimal" value={draft.usedAmount} onChange={(e) => set({ usedAmount: cleanDecimal(e.target.value) })} /></Field>
          <Field label={`남은 양 (${unit})`}><input className={`${inputCls} font-num font-bold`} inputMode="decimal" value={draft.remainingAmount} onChange={(e) => set({ remainingAmount: cleanDecimal(e.target.value) })} /></Field>
        </div>
        <p className="-mt-2 text-sm text-sub">실 중량은 한 볼(타래) 기준이에요. 사용량과 남은 양은 직접 입력하고 언제든 고칠 수 있어요.</p>
        <Field label="구매 정보"><input className={inputCls} value={draft.purchaseInfo} onChange={(e) => set({ purchaseInfo: e.target.value })} placeholder="예: 2026.11 ○○실가게, 5볼 25,000원" /></Field>
        <Field label="메모"><AutoTextarea minRows={3} value={draft.memo} onChange={(e) => set({ memo: e.target.value })} /></Field>
        {stored && <LinkedCounters kind="yarn" materialId={id} unit={unit} />}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        title="실을 삭제할까요?"
        message={`'${draft.name}' 정보가 삭제되고 되돌릴 수 없어요. 카운터와의 연결도 해제되지만 카운터와 단수 기록은 그대로예요.`}
        confirmLabel="삭제"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false)
          cancel()
          setDraft(null)
          await safe(() => deleteYarn(id))
          navigate(-1)
        }}
      />
    </div>
  )
}

// ───────────── 바늘 ─────────────

type NeedleDraft = Omit<Needle, 'id' | 'createdAt' | 'updatedAt' | 'size' | 'quantity'> & { size: string; quantity: string }

export function NeedleEditPage() {
  const params = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const id = useMemo(() => params.id ?? newId(), [params.id])
  const isNew = !params.id
  const linkTo = search.get('counter')
  const stored = useLiveQuery(async () => (await db.needles.get(id)) ?? null, [id])
  const [draft, setDraft] = useState<NeedleDraft | null>(isNew ? { ...NEEDLE_DEFAULTS, size: '', quantity: '1' } : null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!isNew && stored && !draft) setDraft({ ...NEEDLE_DEFAULTS, ...stored, size: numText(stored.size), quantity: String(stored.quantity) })
  }, [stored, isNew, draft])

  const { state, savedAt, cancel } = useAutoSave(
    draft,
    async (d) => {
      const existed = !!(await db.needles.get(id))
      await saveNeedle(id, { ...d!, size: numOrNull(d!.size), quantity: Math.max(0, Math.floor(Number(d!.quantity || 0))) })
      if (!existed && linkTo) await linkNeedle(linkTo, id)
    },
    { ready: draft !== null, shouldSave: (d) => !!d && (!!stored || d.size.trim() !== '') },
  )

  if (!isNew && stored === null) return <PageHeader title="바늘을 찾을 수 없어요" back="/materials?tab=needles" />
  if (!draft) return <PageHeader title="바늘" back />
  const set = (patch: Partial<NeedleDraft>) => setDraft((d) => ({ ...d!, ...patch }))

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title={stored ? '바늘 정보' : '바늘 등록'} back right={stored ? <DeleteButton label="바늘 삭제" onClick={() => setConfirmDelete(true)} /> : undefined} />
      <div className="mx-auto max-w-xl space-y-4 px-5">
        <div className="flex justify-between">
          <SaveStatus state={state} savedAt={savedAt} />
          {!stored && <span className="text-sm text-sub">호수를 입력하면 저장돼요</span>}
        </div>
        <div>
          <p className="text-[15px] font-semibold">바늘 종류</p>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
            {NEEDLE_TYPES.map((t) => (
              <button key={t} type="button" aria-pressed={draft.type === t} onClick={() => set({ type: t as NeedleType })} className={`h-12 rounded-2xl font-semibold ${draft.type === t ? 'bg-primary text-white' : 'bg-surface text-sub'}`}>
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="호수 (mm) *"><input className={`${inputCls} font-num text-xl font-bold`} inputMode="decimal" value={draft.size} onChange={(e) => set({ size: cleanDecimal(e.target.value) })} placeholder="4.5" /></Field>
          <Field label="길이"><input className={inputCls} value={draft.length} onChange={(e) => set({ length: e.target.value })} placeholder="예: 80cm" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="제조사"><input className={inputCls} value={draft.brand} onChange={(e) => set({ brand: e.target.value })} /></Field>
          <Field label="보유 수량"><input className={`${inputCls} font-num font-bold`} inputMode="numeric" value={draft.quantity} onChange={(e) => set({ quantity: e.target.value.replace(/\D/g, '') })} /></Field>
        </div>
        <Field label="메모"><AutoTextarea minRows={3} value={draft.memo} onChange={(e) => set({ memo: e.target.value })} /></Field>
        {stored && <LinkedCounters kind="needle" materialId={id} />}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        title="바늘을 삭제할까요?"
        message={`${draft.type} ${draft.size}mm 정보가 삭제되고 되돌릴 수 없어요. 카운터와의 연결도 해제되지만 카운터와 단수 기록은 그대로예요.`}
        confirmLabel="삭제"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false)
          cancel()
          setDraft(null)
          await safe(() => deleteNeedle(id))
          navigate(-1)
        }}
      />
    </div>
  )
}
