import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Check, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { AutoTextarea, CounterSelect, Field, inputCls, SaveStatus } from '../components/ui'
import { db, newId } from '../db/db'
import { deletePattern, normalizePattern, savePattern } from '../db/records'
import type { Pattern, PatternSection, PatternStep } from '../db/types'
import { safe } from '../lib/errors'
import { formatDateTime } from '../lib/format'
import { useAutoSave } from '../lib/useAutoSave'
import { isPdf } from '../db/pdfPatterns'
import { PdfPatternPage } from './PdfPatternPage'

type Draft = Pick<Pattern, 'title' | 'content' | 'counterId' | 'steps' | 'sections'>

/** /pattern/:id — PDF 도안이면 PDF 도안 화면, 아니면 기존 텍스트 도안 편집 */
export function PatternRoute() {
  const params = useParams()
  const stored = useLiveQuery(async () => (params.id ? ((await db.patterns.get(params.id)) ?? null) : null), [params.id])
  if (params.id && stored === undefined) return <div className="min-h-dvh" />
  if (stored && isPdf(stored)) return <PdfPatternPage pattern={stored} />
  return <PatternEditPage />
}

export function PatternEditPage() {
  const params = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const id = useMemo(() => params.id ?? newId(), [params.id])
  const isNew = !params.id
  const stored = useLiveQuery(async () => (await db.patterns.get(id)) ?? null, [id])

  const [draft, setDraft] = useState<Draft | null>(isNew ? { title: '', content: '', counterId: search.get('counter'), steps: [], sections: [] } : null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!isNew && stored && !draft) {
      const p = normalizePattern(stored)
      setDraft({ title: p.title, content: p.content, counterId: p.counterId, steps: p.steps, sections: p.sections })
    }
  }, [stored, isNew, draft])

  const { state, savedAt, cancel } = useAutoSave(draft, async (d) => savePattern(id, d!), {
    ready: draft !== null,
    shouldSave: (d) => !!d && (!!stored || d.title.trim() !== '' || d.content.trim() !== '' || d.steps.length > 0 || d.sections.length > 0),
  })

  if (!isNew && stored === null) return <PageHeader title="도안을 찾을 수 없어요" back="/journal?tab=patterns" />
  if (!draft) return <PageHeader title="도안" back />

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d!, ...patch }))
  const setStep = (i: number, patch: Partial<PatternStep>) => set({ steps: draft.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  const moveStep = (i: number, dir: -1 | 1) => {
    const steps = [...draft.steps]
    const j = i + dir
    if (j < 0 || j >= steps.length) return
    ;[steps[i], steps[j]] = [steps[j], steps[i]]
    set({ steps })
  }
  const setSection = (i: number, patch: Partial<PatternSection>) => set({ sections: draft.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) })

  return (
    <div className="min-h-dvh pb-24">
      <PageHeader
        title={isNew && !stored ? '새 도안' : '도안'}
        back
        right={
          stored ? (
            <button type="button" aria-label="도안 삭제" onClick={() => setConfirmDelete(true)} className="flex h-11 w-11 items-center justify-center rounded-full text-sub active:bg-surface">
              <Trash2 size={20} />
            </button>
          ) : undefined
        }
      />
      <div className="mx-auto max-w-xl space-y-5 px-5">
        <div className="flex items-center justify-between text-sm text-sub">
          <SaveStatus state={state} savedAt={savedAt} />
          {stored && <span>작성 {formatDateTime(stored.createdAt).slice(0, 16)}</span>}
        </div>
        {stored && <p className="-mt-4 text-right text-sm text-sub">수정 {formatDateTime(stored.updatedAt).slice(0, 16)}</p>}

        <input className={`${inputCls} h-14 text-xl font-bold`} value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="도안 제목" aria-label="도안 제목" maxLength={80} />

        <CounterSelect value={draft.counterId} onChange={(v) => set({ counterId: v })} />

        <Field label="도안 내용">
          <AutoTextarea minRows={10} className="min-h-[45dvh]" value={draft.content} onChange={(e) => set({ content: e.target.value })} placeholder={'도안 내용을 자유롭게 적어 주세요.\n예) 4mm 바늘, 게이지 22코 30단\n코잡기 120코, 2x2 고무뜨기 10단…'} />
        </Field>

        <section>
          <h2 className="text-[15px] font-semibold">뜨개 순서</h2>
          <ol className="mt-2 space-y-2">
            {draft.steps.map((s, i) => (
              <li key={s.id} className="flex items-start gap-2 rounded-2xl border border-line bg-card p-2" data-testid="pattern-step">
                <button
                  type="button"
                  aria-label={s.done ? '완료 취소' : '완료 표시'}
                  aria-pressed={s.done}
                  onClick={() => setStep(i, { done: !s.done })}
                  className={`mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 ${s.done ? 'border-success bg-success text-white' : 'border-line font-num font-bold text-sub'}`}
                >
                  {s.done ? <Check size={18} strokeWidth={3} /> : i + 1}
                </button>
                <AutoTextarea minRows={1} className={`border-0 px-2 py-2 ${s.done ? 'text-sub line-through' : ''}`} value={s.text} onChange={(e) => setStep(i, { text: e.target.value })} placeholder="예: 고무뜨기 10단" aria-label={`${i + 1}번째 순서`} />
                <div className="flex shrink-0 flex-col">
                  <button type="button" aria-label="위로" onClick={() => moveStep(i, -1)} disabled={i === 0} className="flex h-8 w-8 items-center justify-center text-sub disabled:opacity-30"><ArrowUp size={16} /></button>
                  <button type="button" aria-label="아래로" onClick={() => moveStep(i, 1)} disabled={i === draft.steps.length - 1} className="flex h-8 w-8 items-center justify-center text-sub disabled:opacity-30"><ArrowDown size={16} /></button>
                </div>
                <button type="button" aria-label="순서 삭제" onClick={() => set({ steps: draft.steps.filter((_, j) => j !== i) })} className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center text-sub"><X size={18} /></button>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => set({ steps: [...draft.steps, { id: newId(), text: '', done: false }] })} className="mt-2 flex h-12 w-full items-center justify-center gap-1 rounded-2xl border border-dashed border-line font-semibold text-sub">
            <Plus size={18} /> 순서 추가
          </button>
        </section>

        <section>
          <h2 className="text-[15px] font-semibold">구간별 메모</h2>
          <div className="mt-2 space-y-3">
            {draft.sections.map((s, i) => (
              <div key={s.id} className="rounded-2xl border border-line bg-card p-3" data-testid="pattern-section">
                <div className="flex items-center gap-2">
                  <input className="h-11 min-w-0 flex-1 rounded-xl bg-surface px-3 font-semibold outline-none" value={s.title} onChange={(e) => setSection(i, { title: e.target.value })} placeholder="구간 이름 (예: 몸판, 소매)" aria-label="구간 이름" />
                  <button type="button" aria-label="구간 삭제" onClick={() => set({ sections: draft.sections.filter((_, j) => j !== i) })} className="flex h-10 w-10 items-center justify-center text-sub"><X size={18} /></button>
                </div>
                <AutoTextarea minRows={3} className="mt-2 border-0 bg-transparent px-1" value={s.content} onChange={(e) => setSection(i, { content: e.target.value })} placeholder="이 구간에서 기억할 내용" aria-label="구간 메모" />
              </div>
            ))}
          </div>
          <button type="button" onClick={() => set({ sections: [...draft.sections, { id: newId(), title: '', content: '' }] })} className="mt-2 flex h-12 w-full items-center justify-center gap-1 rounded-2xl border border-dashed border-line font-semibold text-sub">
            <Plus size={18} /> 구간 추가
          </button>
        </section>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="도안을 삭제할까요?"
        message={`'${draft.title || '제목 없음'}' 도안이 삭제되고 되돌릴 수 없어요. 연결된 카운터는 그대로예요.`}
        confirmLabel="삭제"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false)
          cancel()
          setDraft(null)
          await safe(() => deletePattern(id))
          navigate(-1)
        }}
      />
    </div>
  )
}
