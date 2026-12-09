import { BookOpen, Calculator, Hash, Package } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const TABS = [
  { to: '/', label: '카운터', icon: Hash, end: true },
  { to: '/tools', label: '도구', icon: Calculator },
  { to: '/journal', label: '기록장', icon: BookOpen },
  { to: '/materials', label: '재료', icon: Package },
]

export function BottomTabs() {
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur" aria-label="주요 메뉴">
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${isActive ? 'text-primary-strong' : 'text-sub'}`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={24} strokeWidth={isActive ? 2.4 : 1.8} />
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
