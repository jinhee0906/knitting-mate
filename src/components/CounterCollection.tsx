import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownUp, Copy, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { completeCounter, deleteCounter, duplicateCounter, moveCounters, reorderCounters, sortCounters, uncompleteCounter } from '../db/counters'
import { listFolders } from '../db/folders'
import { updateSettings, useSettings } from '../db/settings'
import type { Counter } from '../db/types'
import { KnitIcon } from '../icons/knit'
import { safe } from '../lib/errors'
import { ActionSheet } from './ActionSheet'
import { ConfirmDialog } from './ConfirmDialog'
import { CounterList, type ListMode } from './CounterList'
import { FolderPickerSheet } from './FolderPickerSheet'

interface Props {
  counters: Counter[] | undefined
  scope: 'all' | 'folder' | 'archive'
  empty: React.ReactNode
  /** 일반 모드에서만 보이는 떠 있는 버튼 (새 카운터) */
  fab?: React.ReactNode
}

/** 카운터 목록 + 메뉴, 선택 모드(일괄 이동), 정렬, 순서 바꾸기 */
export function CounterCollection({ counters, scope, empty, fab }: Props) {
  const navigate = useNavigate()
  const folders = useLiveQuery(() => listFolders(), [])
  const settings = useSettings()
  const [mode, setMode] = useState<ListMode>('normal')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [menuFor, setMenuFor] = useState<Counter | null>(null)
  const [moving, setMoving] = useState<string[] | null>(null)
  const [deleting, setDeleting] = useState<Counter | null>(null)
  const [sortOpen, setSortOpen] = useState(false)
  const [notice, setNotice] = useState('')

  if (counters === undefined) return null
  const archived = scope === 'archive'
  const sorted = archived
    ? [...counters].sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
    : sortCounters(counters, settings.counterSort)

  const flash = (msg: string) => {
    setNotice(msg)
    window.setTimeout(() => setNotice((m) => (m === msg ? '' : m)), 3000)
  }
  const exitSelect = () => {
    setMode('normal')
    setSelected(new Set())
  }
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const folderName = (id: string | null) => (id ? (folders?.find((f) => f.id === id)?.name ?? '폴더') : '폴더 없음')
  const movingCurrent = (() => {
    if (!moving) return undefined
    const set = new Set(moving.map((id) => counters.find((c) => c.id === id)?.folderId ?? null))
    return set.size === 1 ? [...set][0] : undefined
  })()

  if (sorted.length === 0) return <>{empty}</>

  return (
    <>
      <div className="flex h-11 items-center gap-2 px-1 text-sm">
        {mode === 'select' ? (
          <>
            <span className="flex-1 font-semibold">{selected.size}개 선택됨</span>
            <button type="button" onClick={() => setSelected(selected.size === sorted.length ? new Set() : new Set(sorted.map((c) => c.id)))} className="h-10 rounded-xl px-3 font-semibold text-primary-strong">
              {selected.size === sorted.length ? '모두 해제' : '모두 선택'}
            </button>
            <button type="button" onClick={exitSelect} className="h-10 rounded-xl bg-surface px-3 font-semibold">취소</button>
          </>
        ) : mode === 'reorder' ? (
          <>
            <span className="flex-1 text-sub">손잡이를 끌어 순서를 바꿔요. 바로 저장돼요.</span>
            <button type="button" onClick={() => setMode('normal')} className="h-10 rounded-xl bg-primary px-4 font-semibold text-white">완료</button>
          </>
        ) : (
          <>
            <span className="flex-1 text-sub">{archived ? `완료 ${sorted.length}개 · 최근 완료순` : `${sorted.length}개`}</span>
            {!archived && (
              <button type="button" onClick={() => setSortOpen(true)} className="flex h-10 items-center gap-1 rounded-xl px-2 font-semibold text-sub active:bg-surface" data-testid="sort-button">
                <ArrowDownUp size={16} /> {settings.counterSort === 'manual' ? '직접 정렬' : '최근 사용순'}
              </button>
            )}
            {!archived && (
              <button type="button" onClick={() => setMode('select')} className="h-10 rounded-xl px-3 font-semibold text-primary-strong active:bg-surface">
                선택
              </button>
            )}
          </>
        )}
      </div>

      <CounterList
        counters={sorted}
        mode={mode}
        selected={selected}
        onToggle={toggle}
        onMenu={setMenuFor}
        onReorder={(ids) => void safe(() => reorderCounters(ids))}
        folders={scope === 'all' || archived ? folders : undefined}
        archived={archived}
      />

      {mode === 'normal' && fab}

      {notice && (
        <p className="fixed inset-x-4 z-30 mx-auto max-w-md rounded-2xl bg-ink px-4 py-3 text-center text-sm font-semibold text-bg" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 150px)' }} role="status">
          {notice}
        </p>
      )}

      {mode === 'select' && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 px-4 pt-3 backdrop-blur">
          <div className="mx-auto mb-3 grid max-w-xl grid-cols-2 gap-3">
            <button
              type="button"
              disabled={selected.size === 0}
              onClick={() => setMoving([...selected])}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary font-bold text-white disabled:opacity-40"
            >
              <KnitIcon name="basket" size={22} /> 폴더로 이동
            </button>
            <button
              type="button"
              disabled={selected.size === 0}
              onClick={async () => {
                const ids = [...selected]
                for (const id of ids) await safe(() => completeCounter(id))
                exitSelect()
                flash(`${ids.length}개를 완료 작품 보관함으로 옮겼어요`)
              }}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-card font-bold disabled:opacity-40"
            >
              <KnitIcon name="finished" size={22} /> 완료 처리
            </button>
          </div>
        </div>
      )}

      <ActionSheet
        open={menuFor !== null}
        title={menuFor?.name}
        onClose={() => setMenuFor(null)}
        actions={
          menuFor
            ? [
                { label: '수정', icon: <Pencil size={20} />, onSelect: () => navigate(`/counter/${menuFor.id}/edit`) },
                ...(archived
                  ? [
                      {
                        label: '진행 중으로 복구',
                        icon: <RotateCcw size={20} />,
                        onSelect: async () => {
                          await safe(() => uncompleteCounter(menuFor.id))
                          flash(`'${menuFor.name}'을(를) 진행 중으로 되돌렸어요`)
                        },
                      },
                    ]
                  : [
                      { label: '복제', icon: <Copy size={20} />, onSelect: () => void safe(() => duplicateCounter(menuFor.id)) },
                      { label: '폴더로 이동', icon: <KnitIcon name="basket" size={20} />, onSelect: () => setMoving([menuFor.id]) },
                      {
                        label: '완료 처리',
                        icon: <KnitIcon name="finished" size={20} />,
                        onSelect: async () => {
                          await safe(() => completeCounter(menuFor.id))
                          flash(`'${menuFor.name}'을(를) 완료 작품 보관함으로 옮겼어요`)
                        },
                      },
                    ]),
                { label: '삭제', icon: <Trash2 size={20} />, danger: true, onSelect: () => setDeleting(menuFor) },
              ]
            : []
        }
      />
      <ActionSheet
        open={sortOpen}
        title="정렬"
        onClose={() => setSortOpen(false)}
        actions={[
          { label: `최근 사용순${settings.counterSort === 'recent' ? ' ✓' : ''}`, onSelect: () => void updateSettings({ counterSort: 'recent' }) },
          { label: `직접 정렬${settings.counterSort === 'manual' ? ' ✓' : ''}`, onSelect: () => void updateSettings({ counterSort: 'manual' }) },
          {
            label: '순서 바꾸기…',
            icon: <ArrowDownUp size={20} />,
            onSelect: async () => {
              if (settings.counterSort !== 'manual') {
                // 지금 보이는 순서(최근 사용순)를 직접 정렬의 시작 순서로 저장한다
                await safe(() => reorderCounters(sorted.map((c) => c.id)))
                await updateSettings({ counterSort: 'manual' })
              }
              setMode('reorder')
            },
          },
        ]}
      />
      <FolderPickerSheet
        open={moving !== null}
        title={moving && moving.length > 1 ? `${moving.length}개 카운터 이동` : `'${counters.find((c) => c.id === moving?.[0])?.name ?? ''}' 이동`}
        folders={folders ?? []}
        current={movingCurrent}
        onClose={() => setMoving(null)}
        onPick={async (folderId) => {
          const ids = moving!
          setMoving(null)
          await safe(() => moveCounters(ids, folderId))
          exitSelect()
          const what = ids.length > 1 ? `${ids.length}개를 ` : ''
          flash(folderId ? `${what}'${folderName(folderId)}' 폴더로 옮겼어요` : `${what}폴더에서 뺐어요. 전체 목록에 있어요`)
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        title={`'${deleting?.name}' 카운터를 삭제할까요?`}
        message="카운터와 변경 이력, 반복 구간이 삭제되고 되돌릴 수 없어요. 연결된 도안, 작업 일지, 작업 시간 기록, 실과 바늘 정보는 남아요."
        confirmLabel="삭제"
        danger
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await safe(() => deleteCounter(deleting.id))
          setDeleting(null)
        }}
      />
    </>
  )
}
