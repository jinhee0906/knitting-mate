export function ComingSoon({ phase, items }: { phase: string; items: string[] }) {
  return (
    <div className="rounded-3xl border border-dashed border-line bg-surface/60 p-6">
      <p className="font-semibold">{phase}에서 추가될 기능이에요</p>
      <ul className="mt-3 space-y-2 text-[15px] text-sub">
        {items.map((i) => (
          <li key={i} className="flex gap-2">
            <span aria-hidden>·</span>
            {i}
          </li>
        ))}
      </ul>
    </div>
  )
}
