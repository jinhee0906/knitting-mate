import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, Download, Link2, Trash2, Upload, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { formatSize, PdfThumb } from '../components/PdfThumb'
import { usePdfPicker } from '../components/PdfUpload'
import { AutoTextarea, Field, inputCls, PickerSheet, SaveStatus } from '../components/ui'
import { db } from '../db/db'
import { deletePdfPattern, getPdfData, linkedCounters, linkPdf, PatternInUseError, unlinkPdf, updatePdfMeta } from '../db/pdfPatterns'
import type { Pattern } from '../db/types'
import { safe } from '../lib/errors'
import { formatDateTime } from '../lib/format'
import { saveFile } from '../lib/saveFile'
import { useAutoSave } from '../lib/useAutoSave'

/** PDF 도안 정보: 미리보기, 제목·설명 수정, 연결된 카운터, 원본 내보내기·다시 가져오기, 삭제 */
export function PdfPatternPage({ pattern }: { pattern: Pattern }) {
  const id = pattern.id
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const fromCounter = search.get('counter')
  const hasFile = useLiveQuery(async () => (await db.pdfFiles.where('id').equals(id).count()) > 0, [id])
  const linked = useLiveQuery(() => linkedCounters(id), [id])
  const allCounters = useLiveQuery(() => db.counters.toArray(), [])
  const [draft, setDraft] = useState({ title: pattern.title, description: pattern.description ?? '' })
  const [picker, setPicker] = useState(false)
  const [confirm, setConfirm] = useState<null | 'delete' | 'inuse'>(null)
  const [msg, setMsg] = useState('')
  const reattach = usePdfPicker({ attachTo: id, onDone: () => setMsg('원본 파일을 다시 연결했어요. 카운터 연결과 마지막 페이지는 그대로예요.') })

  const { state, savedAt } = useAutoSave(draft, (d) => updatePdfMeta(id, { title: d.title.trim() || pattern.pdf?.fileName.replace(/\.pdf$/i, '') || '제목 없음', description: d.description }), {
    shouldSave: (d) => d.title !== pattern.title || d.description !== (pattern.description ?? ''),
  })

  const viewerUrl = `/pdf/${id}${fromCounter ? `?counter=${fromCounter}` : ''}`
  const linkedIds = new Set((linked ?? []).map((c) => c.id))

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader
        title="PDF 도안"
        back
        right={
          <button type="button" aria-label="도안 삭제" onClick={() => setConfirm((linked?.length ?? 0) > 0 ? 'inuse' : 'delete')} className="flex h-11 w-11 items-center justify-center rounded-full text-sub active:bg-surface">
            <Trash2 size={20} />
          </button>
        }
      />
      {reattach.input}
      <div className="mx-auto max-w-xl space-y-5 px-5">
        <div className="flex gap-4">
          {hasFile ? (
            <Link to={viewerUrl} aria-label="PDF 열기">
              <PdfThumb patternId={id} className="h-40 w-[7.5rem]" />
            </Link>
          ) : (
            <PdfThumb patternId={id} className="h-40 w-[7.5rem] opacity-50" />
          )}
          <dl className="min-w-0 flex-1 space-y-1.5 text-sm">
            <div>
              <dt className="text-sub">원본 파일</dt>
              <dd className="font-semibold break-all">{pattern.pdf?.fileName}</dd>
            </div>
            <div>
              <dt className="text-sub">페이지 · 크기</dt>
              <dd className="font-semibold">{pattern.pdf?.pageCount}쪽 · {formatSize(pattern.pdf?.fileSize ?? 0)}</dd>
            </div>
            <div>
              <dt className="text-sub">추가한 날</dt>
              <dd className="font-semibold">{formatDateTime(pattern.createdAt).slice(0, 10)}</dd>
            </div>
          </dl>
        </div>

        {hasFile === false ? (
          <div className="rounded-2xl bg-danger/10 p-4" role="alert">
            <p className="font-semibold text-danger">이 기기에 PDF 원본 파일이 없어요</p>
            <p className="mt-1 text-sm leading-relaxed text-sub">백업을 복원했거나 다른 기기에서 옮겨 온 도안이에요. 같은 PDF를 다시 가져오면 카운터 연결과 마지막 페이지가 그대로 이어져요.</p>
            <button type="button" onClick={reattach.pick} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary font-bold text-white">
              <Upload size={18} /> 원본 PDF 다시 가져오기
            </button>
          </div>
        ) : (
          <Link to={viewerUrl} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-white">
            <BookOpen size={20} /> 도안 열기
          </Link>
        )}
        {msg && <p className="rounded-2xl bg-surface px-4 py-3 text-sm" role="status">{msg}</p>}

        <div className="flex justify-end">
          <SaveStatus state={state} savedAt={savedAt} />
        </div>
        <Field label="제목">
          <input className={`${inputCls} font-bold`} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="도안 제목" maxLength={80} />
        </Field>
        <Field label="설명">
          <AutoTextarea minRows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="예: 바늘 4.5mm, 사이즈 M 기준, 앞판 차트는 5쪽" />
        </Field>

        <section className="rounded-3xl border border-line bg-card p-5">
          <h2 className="font-bold">연결된 카운터 {linked ? linked.length : ''}</h2>
          <p className="mt-1 text-sm text-sub">파일은 하나만 저장되고, 카운터마다 마지막으로 본 페이지를 따로 기억해요.</p>
          <ul className="mt-3 space-y-2">
            {(linked ?? []).map((c) => (
              <li key={c.id} className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />
                <Link to={`/counter/${c.id}`} className="min-w-0 flex-1 truncate py-1 font-semibold">
                  {c.name}
                  {c.completedAt ? <span className="ml-1 text-xs text-sub">(완료)</span> : null}
                </Link>
                {hasFile && (
                  <Link to={`/pdf/${id}?counter=${c.id}`} className="rounded-xl px-2 py-1.5 text-sm font-semibold text-primary-strong">
                    열기
                  </Link>
                )}
                <button type="button" aria-label={`${c.name} 연결 해제`} onClick={() => void safe(() => unlinkPdf(c.id, id))} className="flex h-9 w-9 items-center justify-center text-sub">
                  <X size={18} />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setPicker(true)} className="mt-3 flex h-11 w-full items-center justify-center gap-1 rounded-xl bg-surface text-sm font-semibold">
            <Link2 size={16} /> 카운터에 연결
          </button>
        </section>

        {hasFile && (
          <button
            type="button"
            onClick={async () => {
              const data = await getPdfData(id)
              if (!data) return
              const r = await saveFile(data, pattern.pdf?.fileName || `${pattern.title}.pdf`, 'application/pdf')
              setMsg(r === 'cancelled' ? '내보내기를 취소했어요.' : '원본 PDF를 내보냈어요.')
            }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-line font-semibold"
          >
            <Download size={18} /> 원본 PDF 내보내기
          </button>
        )}
        <p className="text-sm leading-relaxed text-sub">PDF 원본은 이 기기 안에만 저장돼요. 다른 기기에서 쓰려면 원본을 내보내 두었다가 그 기기에서 다시 가져와 주세요.</p>
      </div>

      <PickerSheet
        open={picker}
        title="카운터에 연결"
        emptyText="연결할 카운터가 없어요."
        items={(allCounters ?? [])
          .filter((c) => !linkedIds.has(c.id))
          .sort((a, b) => Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt)) || b.lastUsedAt - a.lastUsedAt)
          .map((c) => ({ id: c.id, title: c.name, subtitle: c.completedAt ? '완료 작품' : `${c.currentRow}단` }))}
        onClose={() => setPicker(false)}
        onPick={async (cid) => {
          setPicker(false)
          await safe(() => linkPdf(cid, id))
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title="PDF 도안을 삭제할까요?"
        message={`'${pattern.title}'의 PDF 원본과 미리보기, 열람 위치가 이 기기에서 삭제되고 되돌릴 수 없어요.`}
        confirmLabel="삭제"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null)
          try {
            await deletePdfPattern(id)
            navigate(-1)
          } catch (err) {
            if (err instanceof PatternInUseError) setConfirm('inuse')
            else await safe(() => Promise.reject(err))
          }
        }}
      />
      <ConfirmDialog
        open={confirm === 'inuse'}
        title="카운터에 연결된 도안이에요"
        message={
          <>
            {(linked ?? []).map((c) => `'${c.name}'`).join(', ')}에서 이 PDF를 쓰고 있어요. 삭제하려면 연결을 모두 해제해야 해요. 카운터와 그 기록은 그대로 남고, 이 PDF 원본만 삭제돼요. 되돌릴 수 없어요.
          </>
        }
        confirmLabel="연결 해제하고 삭제"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null)
          try {
            await deletePdfPattern(id, { unlinkAll: true })
            navigate(-1)
          } catch (err) {
            await safe(() => Promise.reject(err))
          }
        }}
      />
    </div>
  )
}
