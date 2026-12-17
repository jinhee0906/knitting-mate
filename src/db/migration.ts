import Dexie, { type Table } from 'dexie'
import { BACKUP_APP, BACKUP_FORMAT, type BackupFile } from './backup'

/**
 * DB 업그레이드(v1 → v2) 직전 보관본.
 * 업그레이드는 새 필드만 채우고 기존 데이터를 지우지 않지만, 혹시 모를 문제에 대비해
 * 업그레이드가 건드리는 테이블을 먼저 별도 DB에 백업 파일 형식(JSON)으로 보관한다.
 * 설정 화면에서 파일로 저장하면 기존 '복원하기'로 그대로 되돌릴 수 있다.
 */
const DB_NAME = 'knitting-mate'
const SNAPSHOT_TABLES = ['counters', 'counterHistory', 'repeatRules', 'workSessions', 'activeTimer', 'settings'] as const

interface Snapshot {
  id: string
  createdAt: number
  fromVersion: number
  json: string
}

class UpgradeBackupDB extends Dexie {
  snapshots!: Table<Snapshot, string>
  constructor() {
    super('knitting-mate-upgrade-backup')
    this.version(1).stores({ snapshots: 'id, createdAt' })
  }
}
export const upgradeBackupDb = new UpgradeBackupDB()

/** 기존 DB가 v2보다 낮으면 보관본을 만든다. 실패해도 앱 실행은 막지 않는다. */
export async function snapshotBeforeUpgrade(targetVersion = 2, now = new Date(), dbName = DB_NAME): Promise<boolean> {
  try {
    if (!(await Dexie.exists(dbName))) return false
    const raw = new Dexie(dbName)
    await raw.open() // 버전을 선언하지 않고 현재 구조 그대로 연다
    try {
      if (raw.verno >= targetVersion) return false
      const data: BackupFile['data'] = {}
      const counts: Record<string, number> = {}
      for (const t of SNAPSHOT_TABLES) {
        if (!raw.tables.some((x) => x.name === t)) continue
        const rows = await raw.table(t).toArray()
        data[t] = rows
        counts[t] = rows.length
      }
      const backup: BackupFile = { app: BACKUP_APP, formatVersion: BACKUP_FORMAT, schemaVersion: Math.max(1, Math.round(raw.verno)), exportedAt: now.toISOString(), counts, data }
      await upgradeBackupDb.snapshots.put({ id: `v${raw.verno}`, createdAt: now.getTime(), fromVersion: raw.verno, json: JSON.stringify(backup) })
      return true
    } finally {
      raw.close()
    }
  } catch (err) {
    console.warn('업그레이드 전 보관본을 만들지 못했어요', err)
    return false
  }
}

export async function listUpgradeSnapshots(): Promise<Snapshot[]> {
  try {
    return await upgradeBackupDb.snapshots.orderBy('createdAt').reverse().toArray()
  } catch {
    return []
  }
}
