import { Check, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Folder } from '../db/types'
import { FolderBadge, KnitIcon } from '../icons/knit'

/** 옮길 폴더 고르기. null = 폴더 미지정(전체 목록에만) */
export function FolderPickerSheet({
  open,
  title,
  folders,
  current,
  onPick,
  onClose,
}: {
  open: boolean
  title: string
  folders: Folder[]
  /** 지금 들어 있는 폴더 (모두 같을 때만). undefined면 표시하지 않음 */
  current?: string | null
  onPick: (folderId: string | null) => void
  onClose: () => void
}) {
  if (!open) return null
  const row = (id: string | null, icon: React.ReactNode, label: string, sub?: string) => (
    <li key={id ?? 'none'}>
      <button type="button" onClick={() => onPick(id)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left active:bg-surface">
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{label}</span>
          {sub && <span className="block text-sm text-sub">{sub}</span>}
        </span>
        {current !== undefined && current === id && <Check size={20} className="text-primary-strong" />}
      </button>
    </li>
  )
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30" onClick={onClose}>
      <div
        className="flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-3xl border-t border-line bg-card p-4"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={title}
      >
        <div className="flex items-center justify-between px-1 pb-3">
          <h2 className="min-w-0 truncate text-lg font-bold">{title}</h2>
          <button type="button" aria-label="닫기" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full active:bg-surface">
            <X size={22} />
          </button>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {row(
            null,
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-surface text-sub">
              <KnitIcon name="stitch" size={24} />
            </span>,
            '폴더 없음',
            '전체 목록에만 보여요',
          )}
          {folders.map((f) => row(f.id, <FolderBadge icon={f.icon} color={f.color} size={44} />, f.name))}
        </ul>
        <Link to="/folder/new" className="mt-3 flex h-12 items-center justify-center gap-2 rounded-2xl bg-surface font-semibold">
          <KnitIcon name="folderAdd" size={20} /> 새 폴더 만들기
        </Link>
      </div>
    </div>
  )
}
