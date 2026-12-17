import { useEffect, useMemo } from 'react'
import { HashRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { BottomTabs } from './components/BottomTabs'
import { Toaster } from './components/ui'
import { UpdateBanner } from './components/UpdateBanner'
import { useSettings } from './db/settings'
import { CounterDetailPage } from './pages/CounterDetailPage'
import { CounterFormPage } from './pages/CounterFormPage'
import { CounterListPage } from './pages/CounterListPage'
import { HistoryPage } from './pages/HistoryPage'
import { GaugePage } from './pages/GaugePage'
import { JournalEditPage } from './pages/JournalEditPage'
import { JournalPage } from './pages/JournalPage'
import { NeedleEditPage, YarnEditPage } from './pages/MaterialEditPages'
import { MaterialsPage } from './pages/MaterialsPage'
import { PatternEditPage, PatternRoute } from './pages/PatternEditPage'
import { PdfViewerPage } from './pages/PdfViewerPage'
import { StitchPage } from './pages/StitchPage'
import { TimerPage } from './pages/TimerPage'
import { ToolsPage } from './pages/ToolsPage'
import { PhotoManagePage } from './pages/PhotoManagePage'
import { RestorePage } from './pages/RestorePage'
import { SettingsPage } from './pages/SettingsPage'
import { IconPreviewPage } from './pages/IconPreviewPage'
import { ArchivePage, FolderFormPage, FolderPage } from './pages/FolderPages'

function TabLayout() {
  return (
    <>
      <Outlet />
      <BottomTabs />
    </>
  )
}

/** 같은 화면 종류로 이동해도(새 기록 → 새 기록 등) 입력 상태가 섞이지 않도록 이동마다 새로 그린다. */
let navCount = 0
function Fresh({ children }: { children: React.ReactElement }) {
  const location = useLocation()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const key = useMemo(() => ++navCount, [location])
  return <div key={key}>{children}</div>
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
      <Toaster />
      <UpdateBanner />
      <Routes>
        <Route element={<TabLayout />}>
          <Route path="/" element={<CounterListPage />} />
          <Route path="/tools" element={<ToolsPage />} />
          <Route path="/journal" element={<JournalPage />} />
          <Route path="/materials" element={<MaterialsPage />} />
        </Route>
        <Route path="/folder/new" element={<Fresh><FolderFormPage /></Fresh>} />
        <Route path="/folder/:id" element={<Fresh><FolderPage /></Fresh>} />
        <Route path="/folder/:id/edit" element={<Fresh><FolderFormPage /></Fresh>} />
        <Route path="/archive" element={<ArchivePage />} />
        <Route path="/counter/new" element={<Fresh><CounterFormPage /></Fresh>} />
        <Route path="/counter/:id" element={<Fresh><CounterDetailPage /></Fresh>} />
        <Route path="/counter/:id/edit" element={<Fresh><CounterFormPage /></Fresh>} />
        <Route path="/counter/:id/history" element={<Fresh><HistoryPage /></Fresh>} />
        <Route path="/tools/gauge" element={<GaugePage />} />
        <Route path="/tools/stitches" element={<StitchPage />} />
        <Route path="/tools/timer" element={<Fresh><TimerPage /></Fresh>} />
        <Route path="/journal/new" element={<Fresh><JournalEditPage /></Fresh>} />
        <Route path="/journal/:id" element={<Fresh><JournalEditPage /></Fresh>} />
        <Route path="/pattern/new" element={<Fresh><PatternEditPage /></Fresh>} />
        <Route path="/pattern/:id" element={<Fresh><PatternRoute /></Fresh>} />
        <Route path="/pdf/:id" element={<Fresh><PdfViewerPage /></Fresh>} />
        <Route path="/yarn/new" element={<Fresh><YarnEditPage /></Fresh>} />
        <Route path="/yarn/:id" element={<Fresh><YarnEditPage /></Fresh>} />
        <Route path="/needle/new" element={<Fresh><NeedleEditPage /></Fresh>} />
        <Route path="/needle/:id" element={<Fresh><NeedleEditPage /></Fresh>} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/settings/restore" element={<Fresh><RestorePage /></Fresh>} />
        <Route path="/settings/photos" element={<PhotoManagePage />} />
        <Route path="/settings/icons" element={<IconPreviewPage />} />
        <Route path="*" element={<CounterListPage />} />
      </Routes>
    </HashRouter>
  )
}
