export interface SheetAction {
  label: string
  icon?: React.ReactNode
  danger?: boolean
  onSelect: () => void
}

export function ActionSheet({ open, title, actions, onClose }: { open: boolean; title?: string; actions: SheetAction[]; onClose: () => void }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30" onClick={onClose}>
      <div className="w-full max-w-xl rounded-t-3xl bg-card p-3 pb-safe border-t border-line" onClick={(e) => e.stopPropagation()} role="menu">
        {title && <p className="px-3 pt-2 pb-3 text-sm text-sub truncate">{title}</p>}
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            role="menuitem"
            onClick={() => {
              onClose()
              a.onSelect()
            }}
            className={`flex h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-[17px] font-medium active:bg-surface ${a.danger ? 'text-danger' : ''}`}
          >
            {a.icon}
            {a.label}
          </button>
        ))}
        <button type="button" onClick={onClose} className="mt-1 mb-2 h-14 w-full rounded-2xl bg-surface text-[17px] font-semibold">
          닫기
        </button>
      </div>
    </div>
  )
}
