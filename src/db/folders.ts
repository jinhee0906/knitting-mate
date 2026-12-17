import { db, newId } from './db'
import type { Folder } from './types'

export const FOLDER_COLORS = [
  '#A28D75', // 브라운
  '#C9A38B', // 로즈 베이지
  '#B8A57A', // 머스터드
  '#9AA58A', // 세이지
  '#8FA3A6', // 블루 그레이
  '#A592A8', // 라벤더
  '#C08F87', // 테라코타
  '#8C8279', // 토프
] as const

export interface FolderInput {
  name: string
  color: string
  icon: string
}

export class FolderError extends Error {}

function clean(input: FolderInput): FolderInput {
  const name = input.name.trim()
  if (!name) throw new FolderError('폴더 이름을 입력해 주세요.')
  if (name.length > 30) throw new FolderError('폴더 이름은 30자까지 쓸 수 있어요.')
  return { name, color: input.color || FOLDER_COLORS[0], icon: input.icon || 'basket' }
}

export async function listFolders(): Promise<Folder[]> {
  return db.folders.orderBy('order').toArray()
}

export async function createFolder(input: FolderInput): Promise<Folder> {
  const data = clean(input)
  const now = Date.now()
  return db.transaction('rw', db.folders, async () => {
    const last = await db.folders.orderBy('order').last()
    const folder: Folder = { id: newId(), ...data, order: (last?.order ?? -1) + 1, createdAt: now, updatedAt: now }
    await db.folders.add(folder)
    return folder
  })
}

export async function updateFolder(id: string, input: FolderInput): Promise<void> {
  const data = clean(input)
  const n = await db.folders.update(id, { ...data, updatedAt: Date.now() })
  if (!n) throw new FolderError('폴더를 찾을 수 없어요.')
}

/** 폴더 안 카운터 수 (진행 중, 완료) */
export async function folderCounts(id: string): Promise<{ active: number; completed: number }> {
  const list = await db.counters.where('folderId').equals(id).toArray()
  const completed = list.filter((c) => c.completedAt).length
  return { active: list.length - completed, completed }
}

/** 폴더만 지운다. 안에 있던 카운터(완료 작품 포함)는 폴더 미지정으로 바뀌고 다른 데이터는 그대로 남는다. */
export async function deleteFolder(id: string): Promise<number> {
  return db.transaction('rw', db.folders, db.counters, async () => {
    const moved = await db.counters.where('folderId').equals(id).modify({ folderId: null })
    await db.folders.delete(id)
    return moved
  })
}
