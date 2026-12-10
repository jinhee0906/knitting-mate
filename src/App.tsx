import { useEffect } from 'react'
import { HashRouter, Outlet, Route, Routes } from 'react-router-dom'
import { BottomTabs } from './components/BottomTabs'
import { useSettings } from './db/settings'
import { CounterDetailPage } from './pages/CounterDetailPage'
import { CounterFormPage } from './pages/CounterFormPage'
import { CounterListPage } from './pages/CounterListPage'
import { HistoryPage } from './pages/HistoryPage'
import { GaugePage } from './pages/GaugePage'
import { JournalPage, MaterialsPage } from './pages/PlaceholderPages'
import { StitchPage } from './pages/StitchPage'
import { TimerPage } from './pages/TimerPage'
import { ToolsPage } from './pages/ToolsPage'
import { SettingsPage } from './pages/SettingsPage'

function TabLayout() {
  return (
    <>
      <Outlet />
      <BottomTabs />
    </>
  )
}

function ThemeSync() {
  const { theme } = useSettings()
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    const color = theme === 'dark' ? '#2a2521' : '#FAF8F4'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
  }, [theme])
  return null
}

export default function App() {
  return (
    <HashRouter>
      <ThemeSync />
      <Routes>
        <Route element={<TabLayout />}>
          <Route path="/" element={<CounterListPage />} />
          <Route path="/tools" element={<ToolsPage />} />
          <Route path="/journal" element={<JournalPage />} />
          <Route path="/materials" element={<MaterialsPage />} />
        </Route>
        <Route path="/counter/new" element={<CounterFormPage />} />
        <Route path="/counter/:id" element={<CounterDetailPage />} />
        <Route path="/counter/:id/edit" element={<CounterFormPage />} />
        <Route path="/counter/:id/history" element={<HistoryPage />} />
        <Route path="/tools/gauge" element={<GaugePage />} />
        <Route path="/tools/stitches" element={<StitchPage />} />
        <Route path="/tools/timer" element={<TimerPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<CounterListPage />} />
      </Routes>
    </HashRouter>
  )
}
