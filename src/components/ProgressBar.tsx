export function ProgressBar({ percent, color, reached, className = '' }: { percent: number; color: string; reached?: boolean; className?: string }) {
  return (
    <div
      className={`h-2.5 w-full overflow-hidden rounded-full bg-surface ${className}`}
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-[width] duration-300 ease-out"
        style={{ width: `${percent}%`, background: reached ? 'var(--km-success)' : color }}
      />
    </div>
  )
}
