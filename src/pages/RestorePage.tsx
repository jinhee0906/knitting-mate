import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, CheckCircle2, Download, FileUp, RotateCcw } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { CATEGORIES, currentCounts, formatBytes, restoreBackup, restorePointDb, undoRestore, validateBackup, type CategoryKey, type TableName, type ValidationResult } from '../db/backup'
import { describeError } from '../lib/errors'
import { formatDateTime } from '../lib/format'
import { useBackup } from '../lib/useBackup'

const MAIN_TABLE: Record<CategoryKey, TableName> = {
  counters: 'counters',
  timer: 'workSessions',
  patterns: 'patterns',
  journals: 'journals',
  yarns: 'yarns',
  needles: 'needles',
  settings: 'settings',
}
const EXTRA: Partial<Record<CategoryKey, [TableName, string][]>> = {
  counters: [['counterHistory', '이력'], ['repeatRules', '반복']],
  journals: [['photos', '사진']],
}

export function RestorePage() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [fileSize, setFileSize] = useState(0)
  const [result, setResult] = useState<ValidationResult | null>(null)
  const [current, setCurrent] = useState<Record<TableName, number> | null>(null)
  const [selected, setSelected] = useState<CategoryKey[]>([])
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [confirmUndo, setConfirmUndo] = useState(false)
  const [undoMsg, setUndoMsg] = useState('')
  const backup = useBackup()
  const restorePoint = useLiveQuery(() => restorePointDb.points.get('last').then((p) => p ?? null), [done])

  const onFile = async (f: File | undefined) => {
    setDone(null)
    setError('')
    setUndoMsg('')
    setResult(null)
    if (!f) return
    setFileName(f.name)
    setFileSize(f.size)
    try {
      const text = await f.text()
      const r = validateBackup(text)
      setResult(r)
      setCurrent(await currentCounts())
      setSelected(r.ok ? CATEGORIES.filter((c) => r.available[c.key]).map((c) => c.key) : [])
    } catch (err) {
      setError(describeError(err))
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const b = result?.ok ? result.backup! : null
  const toggle = (k: CategoryKey) => setSelected((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))
  const selectedLabels = CATEGORIES.filter((c) => selected.includes(c.key)).map((c) => c.label)

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="백업에서 복원" back />
      <div className="mx-auto max-w-xl space-y-4 px-4">
        {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-danger" role="alert">{error}</p>}
        {undoMsg && <p className="rounded-2xl bg-success/15 px-4 py-3 font-semibold text-success" role="status">{undoMsg}</p>}
        {done && (
          <div className="rounded-3xl border-2 border-success bg-success/10 p-5" role="status">
            <p className="flex items-center gap-2 text-lg font-bold text-success"><CheckCircle2 size={22} /> 복원을 마쳤어요</p>
            <p className="mt-2 leading-relaxed">{done}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link to="/" className="flex h-12 items-center justify-center rounded-2xl bg-primary font-bold text-white">카운터 보기</Link>
              <button type="button" onClick={() => setConfirmUndo(true)} className="flex h-12 items-center justify-center gap-1 rounded-2xl bg-surface font-semibold"><RotateCcw size={16} /> 되돌리기</button>
            </div>
          </div>
        )}

        {!done && (
          <>
            <section className="rounded-3xl border border-line bg-card p-5">
              <h2 className="font-bold">1. 백업 파일 선택</h2>
              <p className="mt-1 text-sm text-sub">Knitting Mate에서 만든 .json 백업 파일을 골라 주세요. 파일을 고르기만 해서는 아무것도 바뀌지 않아요.</p>
              <button type="button" onClick={() => fileRef.current?.click()} className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line font-bold">
                <FileUp size={20} /> {fileName ? '다른 파일 선택' : '파일 선택'}
              </button>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden data-testid="restore-input" onChange={(e) => void onFile(e.target.files?.[0])} />
              {fileName && <p className="mt-2 truncate text-sm text-sub">{fileName} · {formatBytes(fileSize)}</p>}
            </section>

        {undoMsg && <p className="rounded-2xl bg-success/15 px-4 py-3 font-semibold text-success" role="status">{undoMsg}</p>}

            {result && !result.ok && (
              <section className="rounded-3xl border-2 border-danger/40 bg-danger/5 p-5" role="alert" data-testid="restore-invalid">
                <p className="flex items-center gap-2 font-bold text-danger"><AlertTriangle size={20} /> 이 파일로는 복원할 수 없어요</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {result.errors.map((e) => <li key={e}>{e}</li>)}
                </ul>
                <p className="mt-2 text-sm text-sub">현재 데이터는 바뀌지 않았어요.</p>
              </section>
            )}

            {b && current && (
              <>
                <section className="rounded-3xl border border-line bg-card p-5" data-testid="restore-preview">
                  <h2 className="font-bold">2. 백업 내용 확인</h2>
                  <p className="mt-1 text-sm text-sub">백업 날짜: <b className="text-ink">{formatDateTime(new Date(b.exportedAt).getTime()).slice(0, 16)}</b></p>
                  <p className="mt-3 text-sm text-sub">복원할 항목을 고르세요. 고른 항목은 현재 데이터가 백업 내용으로 <b className="text-ink">바뀌고</b>, 고르지 않은 항목은 그대로 남아요.</p>
                  <ul className="mt-3 space-y-2">
                    {CATEGORIES.map((c) => {
                      const avail = result!.available[c.key]
                      const t = MAIN_TABLE[c.key]
                      const on = selected.includes(c.key)
                      return (
                        <li key={c.key}>
                          <label className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 ${on ? 'border-primary bg-primary/5' : 'border-line'} ${avail ? '' : 'opacity-50'}`}>
                            <input type="checkbox" className="h-5 w-5 accent-[var(--km-primary)]" checked={on} disabled={!avail} onChange={() => toggle(c.key)} aria-label={c.label} />
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold">{c.label}</span>
                              {c.detail && <span className="block text-xs text-sub">{c.detail}</span>}
                            </span>
                            <span className="text-right text-sm tabular-nums">
                              {avail ? (
                                <>
                                  <span className="block">백업 <b>{result!.counts[t] ?? 0}</b> / 현재 {current[t]}</span>
                                  {EXTRA[c.key]?.map(([et, label]) => (
                                    <span key={et} className="block text-xs text-sub">{label} {result!.counts[et] ?? 0} / {current[et]}</span>
                                  ))}
                                </>
                              ) : (
                                <span className="text-sub">백업에 없음</span>
                              )}
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                </section>

                <section className="rounded-3xl border border-line bg-card p-5">
                  <h2 className="font-bold">3. 현재 데이터 백업 (권장)</h2>
                  <p className="mt-1 text-sm text-sub">복원 직전 데이터는 앱이 자동으로 보관해 되돌릴 수 있지만, 만일을 위해 현재 데이터도 파일로 저장해 두세요.</p>
                  <button type="button" onClick={() => void backup.run()} disabled={backup.busy} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-surface font-semibold">
                    <Download size={18} /> {backup.busy ? '만드는 중…' : '현재 데이터 백업 파일 저장'}
                  </button>
                  {backup.message && <p className="mt-2 text-sm text-success" role="status">{backup.message}</p>}
                </section>

                <button
                  type="button"
                  disabled={selected.length === 0 || busy}
                  onClick={() => setConfirm(true)}
                  className="h-14 w-full rounded-2xl bg-primary text-lg font-bold text-white disabled:opacity-50"
                >
                  {busy ? '복원 중…' : `4. 선택한 ${selected.length}개 항목 복원`}
                </button>
              </>
            )}
          </>
        )}

        {restorePoint && !done && (
          <section className="rounded-3xl border border-line bg-card p-5">
            <h2 className="font-bold">마지막 복원 되돌리기</h2>
            <p className="mt-1 text-sm text-sub">{formatDateTime(restorePoint.createdAt).slice(0, 16)}에 복원하기 직전의 데이터가 보관되어 있어요.</p>
            <button type="button" onClick={() => setConfirmUndo(true)} className="mt-3 flex h-12 w-full items-center justify-center gap-1 rounded-2xl bg-surface font-semibold"><RotateCcw size={16} /> 복원 전으로 되돌리기</button>
          </section>
        )}
      </div>

      <ConfirmDialog
        open={confirm}
        title="정말 복원할까요?"
        message={<>{selectedLabels.join(', ')}의 현재 데이터가 백업 내용으로 바뀌어요. 복원 직전 데이터는 자동으로 보관되어 '되돌리기'로 복구할 수 있어요.</>}
        confirmLabel="복원"
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setConfirm(false)
          setBusy(true)
          setError('')
          try {
            await restoreBackup(b!, selected)
            const after = await currentCounts()
            setDone(`${selectedLabels.join(', ')}을(를) 복원했어요. 지금 카운터 ${after.counters}개, 도안 ${after.patterns}개, 작업 일지 ${after.journals}개(사진 ${after.photos}장), 실 ${after.yarns}개, 바늘 ${after.needles}개가 있어요.`)
            setResult(null)
            setFileName('')
          } catch (err) {
            setError(`${describeError(err)} 현재 데이터는 바뀌지 않았어요.`)
          } finally {
            setBusy(false)
          }
        }}
      />
      <ConfirmDialog
        open={confirmUndo}
        title="복원 전으로 되돌릴까요?"
        message="마지막 복원으로 바뀐 항목이 복원 직전 데이터로 돌아가요."
        confirmLabel="되돌리기"
        onCancel={() => setConfirmUndo(false)}
        onConfirm={async () => {
          setConfirmUndo(false)
          try {
            await undoRestore()
            setDone(null)
            setError('')
            setResult(null)
            setFileName('')
            setUndoMsg('복원 전 데이터로 되돌렸어요.')
          } catch (err) {
            setError(describeError(err))
          }
        }}
      />
    </div>
  )
}
