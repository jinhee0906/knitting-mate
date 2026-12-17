import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Download, HardDrive, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { formatBytes, getStorageInfo, type StorageInfo } from '../db/backup'
import { db } from '../db/db'
import { updateSettings, useSettings } from '../db/settings'
import { formatDateTime } from '../lib/format'
import { playSound } from '../lib/sound'
import { useBackup } from '../lib/useBackup'
import { wakeLockSupported } from '../lib/useWakeLock'
import { listUpgradeSnapshots } from '../db/migration'
import { saveFile, saveFiles } from '../lib/saveFile'
import { attachPdfFile, getPdfData, matchFiles, MAX_PDF_BYTES, missingPdfPatterns } from '../db/pdfPatterns'
import { inspectPdfFile } from '../lib/pdf'
import { describeError } from '../lib/errors'
import { KnitIcon } from '../icons/knit'

/** PDF 도안 원본: JSON 백업과 따로 파일로 내보내고 가져온다 */
function PdfFilesSection() {
  const pdfs = useLiveQuery(() => db.patterns.filter((p) => p.kind === 'pdf').toArray(), [])
  const missing = useLiveQuery(() => missingPdfPatterns(), [])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  if (!pdfs || pdfs.length === 0) return null
  const stored = pdfs.length - (missing?.length ?? 0)
  const bytes = pdfs.filter((p) => !missing?.some((m) => m.id === p.id)).reduce((a, p) => a + (p.pdf?.fileSize ?? 0), 0)
  return (
    <section className="rounded-3xl border border-line bg-card p-5" data-testid="pdf-files">
      <h2 className="font-bold">PDF 도안 원본</h2>
      <p className="mt-2 text-sm leading-relaxed text-sub">
        백업 파일(JSON)에는 PDF 도안 정보, 카운터 연결, 마지막 페이지만 들어가요. 용량이 큰 PDF 원본은 따로 내보내 두세요. 복원한 뒤 같은 PDF를 가져오면 파일명과 크기로 찾아서 다시 이어 붙여요.
      </p>
      <p className="mt-2 text-sm font-semibold">
        이 기기에 {stored}개 저장 · {formatBytes(bytes)}
        {missing && missing.length > 0 && <span className="text-danger"> · 원본 없음 {missing.length}개</span>}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={busy || stored === 0}
          onClick={async () => {
            setBusy(true)
            setMsg('')
            try {
              const items = []
              for (const p of pdfs) {
                const data = await getPdfData(p.id)
                if (data) items.push({ content: data, fileName: p.pdf?.fileName || `${p.title}.pdf`, type: 'application/pdf' })
              }
              const r = await saveFiles(items)
              setMsg(r === 'cancelled' ? '내보내기를 취소했어요.' : `PDF ${items.length}개를 내보냈어요.`)
            } finally {
              setBusy(false)
            }
          }}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-surface font-semibold disabled:opacity-50"
        >
          <Download size={18} /> 모두 내보내기
        </button>
        <button type="button" disabled={busy || !missing?.length} onClick={() => inputRef.current?.click()} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-surface font-semibold disabled:opacity-50">
          <Upload size={18} /> 원본 가져오기
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (!files.length || !missing) return
          setBusy(true)
          setMsg('')
          const matches = matchFiles(files, missing)
          let ok = 0
          const failed: string[] = []
          for (const m of matches) {
            try {
              const info = await inspectPdfFile(m.file, MAX_PDF_BYTES)
              await attachPdfFile(m.patternId, { fileName: m.file.name, data: info.data, pageCount: info.pageCount, thumb: info.thumb })
              ok++
            } catch (err) {
              failed.push(`${m.file.name} (${describeError(err)})`)
            }
          }
          const unmatched = files.filter((f) => !matches.some((m) => m.file === f)).map((f) => f.name)
          setMsg(
            [`${ok}개를 다시 연결했어요.`, unmatched.length ? `맞는 도안이 없는 파일: ${unmatched.join(', ')}` : '', failed.length ? `실패: ${failed.join(', ')}` : ''].filter(Boolean).join(' '),
          )
          setBusy(false)
        }}
      />
      {msg && <p className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm" role="status">{msg}</p>}
    </section>
  )
}

/** DB 업데이트 직전 자동 보관본 (있을 때만 보인다) */
function UpgradeSnapshotSection() {
  const snaps = useLiveQuery(() => listUpgradeSnapshots(), [])
  const [msg, setMsg] = useState('')
  if (!snaps || snaps.length === 0) return null
  const s = snaps[0]
  return (
    <section className="rounded-3xl border border-line bg-card p-5" data-testid="upgrade-snapshot">
      <h2 className="font-bold">업데이트 전 자동 보관본</h2>
      <p className="mt-2 text-sm leading-relaxed text-sub">
        {formatDateTime(s.createdAt).slice(0, 16)}에 앱이 데이터 구조를 바꾸기 직전, 카운터·변경 이력·반복 구간·작업 시간·설정을 보관해 두었어요. 문제가 생겼다면 파일로 저장한 뒤 '복원하기'로 되돌릴 수 있어요.
      </p>
      <button
        type="button"
        onClick={async () => {
          const d = new Date(s.createdAt)
          const r = await saveFile(s.json, `knitting-mate-before-update-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`)
          setMsg(r === 'cancelled' ? '저장을 취소했어요.' : '보관본 파일을 저장했어요.')
        }}
        className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-surface font-semibold"
      >
        <Download size={18} /> 보관본 파일로 저장
      </button>
      {msg && <p className="mt-2 text-sm text-sub" role="status">{msg}</p>}
    </section>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-secondary/60'}`}
    >
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${checked ? 'left-7' : 'left-1'}`} />
    </button>
  )
}

function Row({ title, desc, children }: { title: string; desc?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {desc && <div className="mt-0.5 text-sm leading-relaxed text-sub">{desc}</div>}
      </div>
      {children}
    </div>
  )
}

const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export function StorageSection() {
  const [info, setInfo] = useState<StorageInfo | null>(null)
  const photoCount = useLiveQuery(() => db.photos.count(), [])
  useEffect(() => {
    void getStorageInfo().then(setInfo)
  }, [photoCount])
  const ratio = info?.usage != null && info.quota ? info.usage / info.quota : null
  const warn = ratio != null && ratio > 0.8
  return (
    <section className="rounded-3xl border border-line bg-card p-5" data-testid="storage">
      <h2 className="flex items-center gap-2 font-bold"><HardDrive size={18} /> 저장 공간</h2>
      {info === null ? (
        <p className="mt-3 text-sub">확인 중…</p>
      ) : (
        <>
          {info.usage != null && info.quota ? (
            <>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface">
                <div className="h-full rounded-full" style={{ width: `${Math.max(1, Math.min(100, ratio! * 100))}%`, background: warn ? 'var(--km-danger)' : 'var(--km-primary)' }} />
              </div>
              <p className="mt-2 text-sm text-sub">
                사용 {formatBytes(info.usage)} / 허용 {formatBytes(info.quota)} ({(ratio! * 100).toFixed(1)}%)
              </p>
            </>
          ) : (
            <p className="mt-3 text-sm text-sub">이 브라우저는 저장 용량 확인을 지원하지 않아요.</p>
          )}
          <p className="mt-1 text-sm text-sub">사진 {info.photoCount}장 · {formatBytes(info.photoBytes)} (사진은 1600px로 줄여 저장해요)</p>
          <p className="mt-1 text-sm text-sub">
            {info.persisted === true ? '영구 저장이 허용되어 있어요.' : '브라우저 사정에 따라 데이터가 지워질 수 있어서 정기적인 백업을 권해요.'}
          </p>
          {warn && <p className="mt-3 rounded-2xl bg-danger/10 px-4 py-3 text-sm font-semibold text-danger" role="alert">저장 공간을 80% 넘게 쓰고 있어요. 백업 파일을 저장한 뒤 오래된 일지의 사진을 정리해 주세요.</p>}
          {info.photoCount > 0 && (
            <Link to="/settings/photos" className="mt-3 flex h-12 items-center justify-center gap-1 rounded-2xl bg-surface font-semibold">
              사진 용량 관리 <ChevronRight size={18} />
            </Link>
          )}
        </>
      )}
    </section>
  )
}

export function SettingsPage() {
  const s = useSettings()
  const backup = useBackup()
  const daysSince = s.lastBackupAt ? Math.floor((Date.now() - s.lastBackupAt) / 86_400_000) : null

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="설정" back />
      <div className="mx-auto max-w-xl space-y-4 px-4">
        <section className="divide-y divide-line rounded-3xl border border-line bg-card">
          <Row title="화면 테마">
            <div className="flex rounded-xl bg-surface p-1">
              {(['light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => updateSettings({ theme: t })}
                  aria-pressed={s.theme === t}
                  className={`h-10 rounded-lg px-4 text-sm font-semibold ${s.theme === t ? 'bg-card text-ink' : 'text-sub'}`}
                >
                  {t === 'light' ? '크림' : '다크'}
                </button>
              ))}
            </div>
          </Row>
          <Row title="효과음" desc="단수를 바꿀 때 짧은 소리를 내요. iPhone 무음 모드에서는 들리지 않아요.">
            <Toggle
              label="효과음"
              checked={s.soundEnabled}
              onChange={(v) => {
                void updateSettings({ soundEnabled: v })
                if (v) playSound('up')
              }}
            />
          </Row>
          <Row
            title="화면 켜짐 유지"
            desc={
              wakeLockSupported
                ? '카운터 화면을 보는 동안 화면이 꺼지지 않아요.'
                : '이 기기에서는 지원하지 않아요. 설정 앱 > 디스플레이 및 밝기 > 자동 잠금을 길게 바꿔 주세요.'
            }
          >
            <Toggle label="화면 켜짐 유지" checked={s.keepScreenOn} onChange={(v) => void updateSettings({ keepScreenOn: v })} />
          </Row>
        </section>

        <section className="rounded-3xl border border-line bg-card p-5" data-testid="backup">
          <h2 className="font-bold">데이터 백업과 복원</h2>
          <p className="mt-2 text-sm leading-relaxed text-sub">
            모든 기록은 이 기기 안에만 저장돼요. 브라우저 데이터를 지우거나 기기를 바꾸면 사라질 수 있으니 백업 파일을 파일 앱이나 iCloud Drive에 저장해 두세요.
          </p>
          <p className={`mt-2 text-sm font-semibold ${daysSince == null || daysSince >= 7 ? 'text-danger' : 'text-success'}`} data-testid="last-backup">
            {s.lastBackupAt ? `마지막 백업: ${formatDateTime(s.lastBackupAt).slice(0, 16)}${daysSince! >= 7 ? ` (${daysSince}일 전)` : ''}` : '아직 백업한 적이 없어요'}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => void backup.run()} disabled={backup.busy} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary font-bold text-white disabled:opacity-60">
              <Download size={20} /> {backup.busy ? '만드는 중…' : '백업하기'}
            </button>
            <Link to="/settings/restore" className="flex h-14 items-center justify-center gap-2 rounded-2xl border-2 border-line font-bold">
              <Upload size={20} /> 복원하기
            </Link>
          </div>
          {backup.message && <p className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm" role="status">{backup.message}</p>}
          <p className="mt-3 text-sm text-sub">백업에는 카운터(폴더, 완료 작품, 정렬 순서 포함), 변경 이력, 반복 구간, 작업 시간 기록, 도안(PDF 도안 정보·연결·마지막 페이지), 작업 일지와 사진, 실, 바늘, 설정이 들어가요. PDF 원본 파일은 아래 'PDF 도안 원본'에서 따로 내보내요.</p>
        </section>

        <PdfFilesSection />

        <StorageSection />

        <UpgradeSnapshotSection />

        <Link to="/settings/icons" className="flex items-center gap-3 rounded-3xl border border-line bg-card p-5 active:bg-surface">
          <span className="text-primary-strong"><KnitIcon name="stitch" size={24} /></span>
          <span className="flex-1 font-semibold">뜨개질 아이콘 시안</span>
          <ChevronRight size={18} className="text-sub" />
        </Link>

        <section className="rounded-3xl border border-line bg-card p-5">
          <h2 className="font-bold">앱 정보</h2>
          <p className="mt-2 text-sm text-sub">Knitting Mate · 버전 {__APP_VERSION__}</p>
          <p className="mt-1 text-sm text-sub">로그인 없이, 인터넷 연결 없이 쓰는 개인용 뜨개질 도우미</p>
          {!isStandalone() && (
            <p className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm leading-relaxed text-sub">
              iPhone에서는 Safari 아래쪽 공유 버튼 &gt; "홈 화면에 추가"를 누르면 앱처럼 전체 화면으로 쓸 수 있어요. 홈 화면 앱과 Safari는 저장 공간이 따로라서, 한쪽에서 쓰던 기록은 백업/복원으로 옮겨야 해요.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
