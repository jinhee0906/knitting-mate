import { useState } from 'react'
import { backupFileName, createBackup } from '../db/backup'
import { updateSettings } from '../db/settings'
import { reportError } from './errors'
import { saveFile } from './saveFile'

/** 전체 백업 파일 만들기 */
export function useBackup() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const run = async () => {
    setBusy(true)
    setMessage('')
    try {
      const now = new Date()
      const b = await createBackup(now)
      const text = JSON.stringify(b)
      const result = await saveFile(text, backupFileName(now))
      if (result === 'cancelled') {
        setMessage('백업 저장을 취소했어요.')
      } else {
        await updateSettings({ lastBackupAt: now.getTime() })
        const photos = b.counts.photos ?? 0
        setMessage(`백업 파일을 만들었어요 (카운터 ${b.counts.counters}개, 사진 ${photos}장 포함, ${(text.length / 1024 / 1024).toFixed(1)}MB).`)
      }
      return result !== 'cancelled'
    } catch (err) {
      reportError(err)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { run, busy, message }
}
