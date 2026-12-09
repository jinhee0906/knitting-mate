import { ChevronLeft, Settings } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

interface Props {
  title: string
  back?: boolean | string
  right?: React.ReactNode
  showSettings?: boolean
}

export function PageHeader({ title, back, right, showSettings }: Props) {
  const navigate = useNavigate()
  const goBack = () => {
    if (typeof back === 'string') navigate(back)
    else if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }
  return (
    <header className="pt-safe sticky top-0 z-20 bg-bg/95 backdrop-blur">
      <div className="flex h-14 items-center gap-1 px-2">
        {back ? (
          <button type="button" onClick={goBack} aria-label="뒤로" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-surface">
            <ChevronLeft size={26} />
          </button>
        ) : (
          <div className="w-3" />
        )}
        <h1 className="flex-1 truncate text-xl font-bold">{title}</h1>
        {right}
        {showSettings && (
          <Link to="/settings" aria-label="설정" className="flex h-11 w-11 items-center justify-center rounded-full text-sub active:bg-surface">
            <Settings size={22} />
          </Link>
        )}
      </div>
    </header>
  )
}
