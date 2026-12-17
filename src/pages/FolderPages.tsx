import { useLiveQuery } from 'dexie-react-hooks'
import { Check, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ActionSheet } from '../components/ActionSheet'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { CounterCollection } from '../components/CounterCollection'
import { PageHeader } from '../components/PageHeader'
import { db } from '../db/db'
import { createFolder, deleteFolder, FOLDER_COLORS, FolderError, folderCounts, updateFolder } from '../db/folders'
import { FOLDER_ICONS, FolderBadge, iconLabel, KnitIcon } from '../icons/knit'
import { safe } from '../lib/errors'
import { NewCounterButton } from './CounterListPage'

/** 폴더 안 카운터 목록 */
export function FolderPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const folder = useLiveQuery(async () => (await db.folders.get(id)) ?? null, [id])
  const counters = useLiveQuery(() => db.counters.where('folderId').equals(id).filter((c) => !c.completedAt).toArray(), [id])
  const [menu, setMenu] = useState(false)
  const [confirm, setConfirm] = useState<{ active: number; completed: number } | null>(null)

  if (folder === undefined) return <div className="min-h-dvh" />
  if (folder === null)
    return (
      <div className="min-h-dvh">
        <PageHeader title="폴더를 찾을 수 없어요" back="/" />
        <p className="px-5 text-sub">삭제되었거나 없는 폴더예요. 안에 있던 카운터는 전체 목록에 있어요.</p>
      </div>
    )

  return (
    <div className="min-h-dvh pb-28">
      <PageHeader
        title={folder.name}
        back="/"
        right={
          <button type="button" aria-label="폴더 메뉴" onClick={() => setMenu(true)} className="flex h-11 w-11 items-center justify-center rounded-full text-sub active:bg-surface">
            <MoreHorizontal size={24} />
          </button>
        }
      />
      <div className="mx-auto max-w-xl px-4">
        <div className="mb-2 flex items-center gap-3 px-1">
          <FolderBadge icon={folder.icon} color={folder.color} size={44} />
          <p className="text-sm text-sub">폴더에서 빼거나 다른 폴더로 옮겨도 단수, 작업 시간, 도안, 일지, 재료 기록은 그대로예요.</p>
        </div>
        <CounterCollection
          counters={counters}
          scope="folder"
          fab={<NewCounterButton to={`/counter/new?folder=${folder.id}`} bottom={24} />}
          empty={
            <div className="mt-12 flex flex-col items-center text-center">
              <p className="text-lg font-semibold">폴더가 비어 있어요</p>
              <p className="mt-2 text-sub">카운터 메뉴의 '폴더로 이동'이나 목록의 '선택'으로 옮겨 오거나, 여기서 새로 만들어 보세요.</p>
              <Link to={`/counter/new?folder=${folder.id}`} className="mt-6 flex h-14 items-center gap-2 rounded-2xl bg-primary px-6 text-lg font-bold text-white">
                <Plus size={22} /> 이 폴더에 카운터 만들기
              </Link>
            </div>
          }
        />
      </div>
      <ActionSheet
        open={menu}
        title={folder.name}
        onClose={() => setMenu(false)}
        actions={[
          { label: '이름·색상·아이콘 바꾸기', icon: <Pencil size={20} />, onSelect: () => navigate(`/folder/${folder.id}/edit`) },
          { label: '폴더 삭제', icon: <Trash2 size={20} />, danger: true, onSelect: async () => setConfirm(await folderCounts(folder.id)) },
        ]}
      />
      <ConfirmDialog
        open={confirm !== null}
        title={`'${folder.name}' 폴더를 삭제할까요?`}
        message={
          confirm && (
            <>
              {confirm.active + confirm.completed === 0
                ? '빈 폴더예요. 폴더만 삭제돼요.'
                : `안에 있는 카운터 ${confirm.active}개${confirm.completed ? `와 완료 작품 ${confirm.completed}개` : ''}는 삭제되지 않고 폴더 없음 상태로 전체 목록${confirm.completed ? '과 보관함' : ''}에 남아요.`}{' '}
              단수, 작업 시간, 도안, 일지, 재료 기록도 그대로예요.
            </>
          )
        }
        confirmLabel="폴더만 삭제"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null)
          await safe(() => deleteFolder(folder.id))
          navigate('/', { replace: true })
        }}
      />
    </div>
  )
}

/** 폴더 만들기 / 바꾸기: 이름, 색상, 커스텀 아이콘 (실제 미리보기) */
export function FolderFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const existing = useLiveQuery(async () => (id ? ((await db.folders.get(id)) ?? null) : null), [id])
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>(FOLDER_COLORS[0])
  const [icon, setIcon] = useState<string>('basket')
  const [loaded, setLoaded] = useState(!id)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (existing && !loaded) {
      setName(existing.name)
      setColor(existing.color)
      setIcon(existing.icon)
      setLoaded(true)
    }
  }, [existing, loaded])

  if (id && existing === null) return <PageHeader title="폴더를 찾을 수 없어요" back="/" />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setError('')
    try {
      setSaving(true)
      if (id) {
        await updateFolder(id, { name, color, icon })
        navigate(-1)
      } else {
        const f = await createFolder({ name, color, icon })
        navigate(`/folder/${f.id}`, { replace: true })
      }
    } catch (err) {
      setError(err instanceof FolderError ? err.message : '저장하지 못했어요. 다시 시도해 주세요.')
      setSaving(false)
    }
  }

  return (
    <div className="min-h-dvh">
      <PageHeader title={id ? '폴더 꾸미기' : '새 폴더'} back />
      <form onSubmit={submit} className="mx-auto max-w-xl space-y-6 px-5 pt-2 pb-32">
        <div className="flex items-center gap-4 rounded-3xl border border-line bg-card p-4" data-testid="folder-preview">
          <FolderBadge icon={icon} color={color} size={64} />
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{name.trim() || '폴더 이름'}</p>
            <p className="text-sm text-sub">{iconLabel(icon)}</p>
          </div>
        </div>

        <label className="block">
          <span className="font-semibold">폴더 이름 <span className="text-danger">*</span></span>
          <input className="mt-2 h-13 w-full rounded-2xl border border-line bg-card px-4 text-[17px] outline-none focus:border-primary" value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 선물할 소품, 겨울 옷" maxLength={30} autoFocus={!id} />
        </label>

        <fieldset>
          <legend className="font-semibold">색상</legend>
          <div className="mt-3 flex flex-wrap gap-3">
            {FOLDER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`색상 ${c}`}
                aria-pressed={color === c}
                className={`flex h-11 w-11 items-center justify-center rounded-full ${color === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-bg' : ''}`}
                style={{ background: c }}
              >
                {color === c && <Check size={20} color="white" strokeWidth={3} />}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-semibold">아이콘</legend>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {FOLDER_ICONS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setIcon(n)}
                aria-pressed={icon === n}
                aria-label={iconLabel(n)}
                className={`flex flex-col items-center gap-1 rounded-2xl py-2.5 ${icon === n ? 'bg-surface ring-2 ring-primary' : 'active:bg-surface'}`}
              >
                <FolderBadge icon={n} color={color} size={48} />
                <span className="text-xs text-sub">{iconLabel(n)}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-danger" role="alert">{error}</p>}

        <div className="pb-safe fixed inset-x-0 bottom-0 bg-bg/95 px-5 pt-3 pb-4">
          <button type="submit" disabled={saving} className="mx-auto flex h-14 w-full max-w-xl items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-white disabled:opacity-60">
            <KnitIcon name={id ? 'basket' : 'folderAdd'} size={22} /> {id ? '저장' : '폴더 만들기'}
          </button>
        </div>
      </form>
    </div>
  )
}

/** 완료 작품 보관함 */
export function ArchivePage() {
  const counters = useLiveQuery(() => db.counters.filter((c) => Boolean(c.completedAt)).toArray(), [])
  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="완료 작품 보관함" back="/" />
      <div className="mx-auto max-w-xl px-4">
        <div className="mb-2 flex items-center gap-3 px-1">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-surface text-primary-strong">
            <KnitIcon name="finished" size={26} />
          </span>
          <p className="text-sm text-sub">완성한 작품의 단수, 작업 시간, 도안, 일지, 재료 기록을 그대로 보관해요. 메뉴에서 언제든 진행 중으로 되돌릴 수 있어요.</p>
        </div>
        <CounterCollection
          counters={counters}
          scope="archive"
          empty={
            <div className="mt-12 flex flex-col items-center text-center">
              <p className="text-lg font-semibold">아직 완성한 작품이 없어요</p>
              <p className="mt-2 text-sub">카운터 화면 메뉴에서 '완료 처리'를 누르면 여기로 옮겨져요.</p>
            </div>
          }
        />
      </div>
    </div>
  )
}
