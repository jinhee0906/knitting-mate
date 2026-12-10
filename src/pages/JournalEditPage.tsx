import { useLiveQuery } from 'dexie-react-hooks'
import { Clock, ImagePlus, Loader2, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { PhotoViewer } from '../components/PhotoViewer'
import { AutoTextarea, CounterSelect, Field, inputCls, PhotoThumb, SaveStatus } from '../components/ui'
import { db, newId } from '../db/db'
import { storageWarning } from '../db/backup'
import { addPhotos, deleteJournal, removePhoto, saveJournal } from '../db/records'
import type { Journal } from '../db/types'
import { localDate } from '../lib/calc'
import { reportError, safe } from '../lib/errors'
import { formatDateTime } from '../lib/format'
import { processImage } from '../lib/image'
import { useAutoSave } from '../lib/useAutoSave'

type Draft = Pick<Journal, 'date' | 'counterId' | 'content' | 'workDuration' | 'memo'>

export function JournalEditPage() {
  const params = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const id = useMemo(() => params.id ?? newId(), [params.id])
  const isNew = !params.id
  const stored = useLiveQuery(async () => (await db.journals.get(id)) ?? null, [id])

  const [draft, setDraft] = useState<Draft | null>(
    isNew ? { date: search.get('date') ?? localDate(Date.now()), counterId: search.get('counter'), content: '', workDuration: null, memo: '' } : null,
  )
  const [durationText, setDurationText] = useState('')
  const [adding, setAdding] = useState(0)
  const [viewer, setViewer] = useState<number | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isNew && stored && !draft) {
      setDraft({ date: stored.date, counterId: stored.counterId, content: stored.content, workDuration: stored.workDuration, memo: stored.memo })
      setDurationText(stored.workDuration != null ? String(stored.workDuration) : '')
    }
  }, [stored, isNew, draft])

  // 같은 날, 같은 카운터의 타이머 기록 합계 (분)
  const timerMinutes = useLiveQuery(async () => {
    if (!draft?.date) return 0
    const sessions = await db.workSessions.where('date').equals(draft.date).toArray()
    const ms = sessions.filter((s) => !draft.counterId || s.counterId === draft.counterId).reduce((a, s) => a + s.duration, 0)
    return Math.round(ms / 60000)
  }, [draft?.date, draft?.counterId])

  const { state, savedAt, cancel } = useAutoSave(draft, async (d) => saveJournal(id, d!), {
    ready: draft !== null,
    shouldSave: (d) => !!d && (!!stored || d.content.trim() !== '' || d.memo.trim() !== '' || d.workDuration != null),
  })

  if (!isNew && stored === null) return <PageHeader title="일지를 찾을 수 없어요" back="/journal" />
  if (!draft) return <PageHeader title="작업 일지" back />

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d!, ...patch }))
  const photos = stored?.photos ?? []

  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const list = Array.from(files)
    const warning = await storageWarning(list.length * 400 * 1024)
    if (warning) reportError(new Error(warning))
    setAdding(list.length)
    try {
      for (const f of list) {
        try {
          const img = await processImage(f)
          await addPhotos(id, [img], draft)
        } catch (err) {
          reportError(err)
        }
        setAdding((n) => n - 1)
      }
    } finally {
      setAdding(0)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="min-h-dvh pb-24">
      <PageHeader
        title={stored ? '작업 일지' : '새 작업 일지'}
        back
        right={
          stored ? (
            <button type="button" aria-label="일지 삭제" onClick={() => setConfirmDelete(true)} className="flex h-11 w-11 items-center justify-center rounded-full text-sub active:bg-surface">
              <Trash2 size={20} />
            </button>
          ) : undefined
        }
      />
      <div className="mx-auto max-w-xl space-y-5 px-5">
        <div className="flex items-center justify-between">
          <SaveStatus state={state} savedAt={savedAt} />
          {stored && <span className="text-sm text-sub">수정 {formatDateTime(stored.updatedAt).slice(0, 16)}</span>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="작업 날짜">
            <input type="date" className={`${inputCls} font-semibold`} value={draft.date} onChange={(e) => e.target.value && set({ date: e.target.value })} />
          </Field>
          <Field label="작업 시간 (분)">
            <input
              className={`${inputCls} font-num font-bold`}
              inputMode="numeric"
              value={durationText}
              placeholder="예: 90"
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '')
                setDurationText(v)
                set({ workDuration: v === '' ? null : Number(v) })
              }}
            />
          </Field>
        </div>
        {timerMinutes != null && timerMinutes > 0 && Number(durationText || 0) !== timerMinutes && (
          <button
            type="button"
            onClick={() => {
              setDurationText(String(timerMinutes))
              set({ workDuration: timerMinutes })
            }}
            className="-mt-2 flex h-11 items-center gap-1.5 rounded-xl bg-surface px-3 text-sm font-semibold"
          >
            <Clock size={16} /> 이날 타이머 기록 {timerMinutes}분 넣기
          </button>
        )}

        <CounterSelect value={draft.counterId} onChange={(v) => set({ counterId: v })} />

        <Field label="작업 내용">
          <AutoTextarea minRows={6} value={draft.content} onChange={(e) => set({ content: e.target.value })} placeholder="오늘 어디까지 떴는지, 어떤 작업을 했는지 적어 주세요." />
        </Field>

        <section>
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">사진 {photos.length > 0 && <span className="text-sub">{photos.length}장</span>}</h2>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {photos.map((pid, i) => (
              <div key={pid} className="relative aspect-square">
                <PhotoThumb photoId={pid} className="h-full w-full" onClick={() => setViewer(i)} />
                <button type="button" aria-label="사진 삭제" onClick={() => setRemoving(pid)} className="absolute top-1 right-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white">
                  <X size={16} />
                </button>
              </div>
            ))}
            {Array.from({ length: adding }).map((_, i) => (
              <div key={`l${i}`} className="flex aspect-square items-center justify-center rounded-xl bg-surface text-sub">
                <Loader2 className="animate-spin" />
              </div>
            ))}
            <button type="button" onClick={() => fileRef.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-sm font-semibold text-sub" disabled={adding > 0}>
              <ImagePlus size={26} /> 사진 추가
            </button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void onFiles(e.target.files)} data-testid="photo-input" />
        </section>

        <Field label="추가 메모">
          <AutoTextarea minRows={2} value={draft.memo} onChange={(e) => set({ memo: e.target.value })} placeholder="선택" />
        </Field>
      </div>

      {viewer !== null && <PhotoViewer ids={photos} index={viewer} onClose={() => setViewer(null)} />}
      <ConfirmDialog
        open={removing !== null}
        title="사진을 삭제할까요?"
        message="이 사진이 일지에서 삭제되고 되돌릴 수 없어요."
        confirmLabel="삭제"
        danger
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const pid = removing!
          setRemoving(null)
          await safe(() => removePhoto(id, pid))
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        title="작업 일지를 삭제할까요?"
        message={`${draft.date} 일지${photos.length ? `와 사진 ${photos.length}장` : ''}이 삭제되고 되돌릴 수 없어요.`}
        confirmLabel="삭제"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false)
          cancel()
          setDraft(null)
          await safe(() => deleteJournal(id))
          navigate(-1)
        }}
      />
    </div>
  )
}
