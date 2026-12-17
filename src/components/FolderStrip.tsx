import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../db/db'
import { listFolders } from '../db/folders'
import { FolderBadge, KnitIcon } from '../icons/knit'

/** 카운터 목록 위: 폴더, 완료 작품 보관함, 새 폴더 */
export function FolderStrip() {
  const folders = useLiveQuery(() => listFolders(), [])
  const counts = useLiveQuery(async () => {
    const map = new Map<string, number>()
    let done = 0
    await db.counters.each((c) => {
      if (c.completedAt) done++
      else if (c.folderId) map.set(c.folderId, (map.get(c.folderId) ?? 0) + 1)
    })
    return { map, done }
  }, [])
  if (!folders || !counts) return <div className="h-[104px]" />
  const tile = 'flex w-[84px] shrink-0 flex-col items-center gap-1.5 rounded-2xl py-2 active:bg-surface'
  return (
    <nav aria-label="폴더" className="-mx-4 overflow-x-auto px-4 pb-1" style={{ scrollbarWidth: 'none' }}>
      <ul className="flex gap-1">
        {folders.map((f) => (
          <li key={f.id}>
            <Link to={`/folder/${f.id}`} className={tile}>
              <FolderBadge icon={f.icon} color={f.color} size={52} />
              <span className="w-full truncate px-1 text-center text-[13px] font-semibold">{f.name}</span>
              <span className="-mt-1.5 text-xs text-sub">{counts.map.get(f.id) ?? 0}</span>
            </Link>
          </li>
        ))}
        <li>
          <Link to="/archive" className={tile} data-testid="archive-link">
            <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-surface text-primary-strong">
              <KnitIcon name="finished" size={30} />
            </span>
            <span className="w-full truncate px-1 text-center text-[13px] font-semibold">완료 보관함</span>
            <span className="-mt-1.5 text-xs text-sub">{counts.done}</span>
          </Link>
        </li>
        <li>
          <Link to="/folder/new" className={tile}>
            <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl border-2 border-dashed border-line text-sub">
              <KnitIcon name="folderAdd" size={28} />
            </span>
            <span className="w-full truncate px-1 text-center text-[13px] font-semibold text-sub">새 폴더</span>
          </Link>
        </li>
      </ul>
    </nav>
  )
}
