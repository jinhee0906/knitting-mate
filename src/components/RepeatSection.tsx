import { Check, MoreHorizontal, Pencil, Plus, Repeat, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { addRepeatRule, changeCompleted, deleteRepeatRule, RepeatError, updateRepeatRule } from '../db/repeats'
import type { RepeatRule } from '../db/types'
import { repeatStatus } from '../lib/calc'
import { ActionSheet } from './ActionSheet'
import { ConfirmDialog } from './ConfirmDialog'
import { NumberField } from './NumberField'

interface Props {
  counterId: string
  currentRow: number
  rules: RepeatRule[]
}

function previewRows(start: number, n: number, t: number): string {
  const rows = Array.from({ length: Math.min(t, 3) }, (_, i) => `${start + (i + 1) * n}단`)
  if (t > 3) return `${rows.join(', ')} … ${start + t * n}단 (마지막)`
  return rows.join(', ')
}

function RuleForm({ initial, currentRow, onSubmit, onCancel }: { initial?: RepeatRule; currentRow: number; onSubmit: (v: { interval: number; description: string; totalRepeats: number; startRow: number; memo: string }) => Promise<void>; onCancel: () => void }) {
  const [interval, setInterval] = useState(initial ? String(initial.interval) : '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [total, setTotal] = useState(initial ? String(initial.totalRepeats) : '')
  const [startRow, setStartRow] = useState(String(initial?.startRow ?? currentRow))
  const [memo, setMemo] = useState(initial?.memo ?? '')
  const [error, setError] = useState('')

  const n = Number(interval)
  const t = Number(total)
  const s = Number(startRow || 0)
  const preview = n >= 1 && t >= 1 ? previewRows(s, n, t) : ''

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30" onClick={onCancel}>
      <form
        className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border-t border-line bg-card p-5"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault()
          setError('')
          try {
            await onSubmit({ interval: n, description, totalRepeats: t, startRow: s, memo })
          } catch (err) {
            setError(err instanceof RepeatError ? err.message : '저장하지 못했어요.')
          }
        }}
      >
        <h2 className="text-lg font-bold">{initial ? '반복 구간 수정' : '반복 구간 추가'}</h2>
        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="text-[15px] font-semibold">반복 내용</span>
            <input className="mt-1.5 h-13 w-full rounded-2xl border border-line bg-bg px-4 outline-none focus:border-primary" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="예: 양 끝 1코 늘림" maxLength={40} />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <NumberField label="간격" value={interval} onChange={setInterval} unit="단마다" placeholder="4" />
            <NumberField label="총 횟수" value={total} onChange={setTotal} unit="회" placeholder="10" />
            <NumberField label="시작 단수" value={startRow} onChange={setStartRow} unit="단" />
          </div>
          {preview && <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-sub">할 차례인 단: <b className="text-ink">{preview}</b></p>}
          <label className="block">
            <span className="text-[15px] font-semibold">메모</span>
            <input className="mt-1.5 h-13 w-full rounded-2xl border border-line bg-bg px-4 outline-none focus:border-primary" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="선택" />
          </label>
          {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-danger" role="alert">{error}</p>}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button type="button" onClick={onCancel} className="h-13 rounded-2xl bg-surface font-semibold">취소</button>
            <button type="submit" className="h-13 rounded-2xl bg-primary font-bold text-white">저장</button>
          </div>
        </div>
      </form>
    </div>
  )
}

export function RepeatSection({ counterId, currentRow, rules }: Props) {
  const [editing, setEditing] = useState<RepeatRule | 'new' | null>(null)
  const [menuFor, setMenuFor] = useState<RepeatRule | null>(null)
  const [deleting, setDeleting] = useState<RepeatRule | null>(null)

  return (
    <section className="rounded-3xl border border-line bg-card p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-bold"><Repeat size={18} /> 반복 구간</h2>
        <button type="button" onClick={() => setEditing('new')} className="flex h-10 items-center gap-1 rounded-xl bg-surface px-3 text-sm font-semibold">
          <Plus size={16} /> 추가
        </button>
      </div>
      {rules.length === 0 && <p className="mt-3 text-sub">"4단마다 1코 늘림, 10회"처럼 반복할 작업을 추가하면 현재 단수에 맞춰 차례를 알려 드려요.</p>}
      <ul className="mt-3 space-y-3">
        {rules.map((r) => {
          const st = repeatStatus(currentRow, r.startRow, r.interval, r.totalRepeats, r.completedRepeats)
          const done = r.completedRepeats >= r.totalRepeats
          const dueUnchecked = st.dueNow && st.dueRepeat != null && r.completedRepeats < st.dueRepeat
          return (
            <li key={r.id} className={`rounded-2xl border-2 p-4 ${dueUnchecked ? 'border-primary bg-primary/10' : 'border-line'}`} data-testid="repeat-rule">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{r.description}</p>
                  <p className="mt-0.5 text-sm text-sub">{r.startRow}단부터 {r.interval}단마다 · 총 {r.totalRepeats}회</p>
                </div>
                <button type="button" aria-label="반복 구간 메뉴" onClick={() => setMenuFor(r)} className="-mt-1 -mr-1 flex h-10 w-10 items-center justify-center rounded-full text-sub active:bg-surface">
                  <MoreHorizontal size={20} />
                </button>
              </div>

              {dueUnchecked && (
                <p className="mt-3 rounded-xl bg-primary px-3 py-2 font-bold text-white" role="status">
                  지금 {currentRow}단이 할 차례예요 · {st.dueRepeat}회차
                </p>
              )}

              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-surface px-3 py-2">
                  <p className="text-sub">단수 기준 진행</p>
                  <p className="font-num text-lg font-bold tabular-nums">{st.reached} / {r.totalRepeats}회</p>
                </div>
                <div className="rounded-xl bg-surface px-3 py-2">
                  <p className="text-sub">다음 차례</p>
                  <p className="font-num text-lg font-bold tabular-nums">
                    {st.nextRow == null ? '모두 지남' : `${st.nextRow}단`}
                    {st.rowsUntilNext != null && st.nextRow != null && <span className="ml-1 text-sm font-semibold text-sub">({st.rowsUntilNext}단 후)</span>}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  disabled={done}
                  onClick={() => changeCompleted(r.id, 1)}
                  className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary font-bold text-white disabled:bg-success"
                >
                  <Check size={18} strokeWidth={3} /> {done ? '모두 완료' : `완료 체크 (${r.completedRepeats}/${r.totalRepeats})`}
                </button>
                <button
                  type="button"
                  aria-label="완료 체크 1회 취소"
                  disabled={r.completedRepeats === 0}
                  onClick={() => changeCompleted(r.id, -1)}
                  className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface disabled:opacity-40"
                >
                  <Undo2 size={18} />
                </button>
              </div>
              {st.pendingChecks > 0 && !done && (
                <p className="mt-2 text-sm text-sub">단수로는 {st.reached}회차까지 왔고, 완료 체크는 {r.completedRepeats}회예요.</p>
              )}
              {r.memo && <p className="mt-2 text-sm text-sub">메모: {r.memo}</p>}
            </li>
          )
        })}
      </ul>

      {editing && (
        <RuleForm
          initial={editing === 'new' ? undefined : editing}
          currentRow={currentRow}
          onCancel={() => setEditing(null)}
          onSubmit={async (v) => {
            if (editing === 'new') await addRepeatRule(counterId, v)
            else await updateRepeatRule(editing.id, v)
            setEditing(null)
          }}
        />
      )}
      <ActionSheet
        open={menuFor !== null}
        title={menuFor?.description}
        onClose={() => setMenuFor(null)}
        actions={
          menuFor
            ? [
                { label: '수정', icon: <Pencil size={20} />, onSelect: () => setEditing(menuFor) },
                { label: '삭제', icon: <Trash2 size={20} />, danger: true, onSelect: () => setDeleting(menuFor) },
              ]
            : []
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        title="반복 구간을 삭제할까요?"
        message={`'${deleting?.description}' 설정과 완료 체크 기록이 삭제돼요. 카운터 단수는 그대로예요.`}
        confirmLabel="삭제"
        danger
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await deleteRepeatRule(deleting.id)
          setDeleting(null)
        }}
      />
    </section>
  )
}
