import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { SEED_DCS, SEED_USERS, seedTasks } from './data/seed'
import { cycleOf, nextRollover } from './domain/cycle'
import type { DataCenter, Task, User } from './domain/types'

/**
 * 样板阶段：数据保存在浏览器本地（localStorage），每个人看到的是自己那份。
 * 正式接入公司系统时，只需要把下面这些 action 换成调用后端接口。
 */
export type NewTask = Omit<
  Task,
  'id' | 'creatorId' | 'createdAt' | 'pickedCycle' | 'pickedBy' | 'doneAt' | 'doneBy' | 'notes'
>

interface State {
  dcs: DataCenter[]
  users: User[]
  tasks: Task[]
  currentUserId: string | null
  /** 仅演示用：把时钟往后拨，用来展示 03:00 切换 */
  clockOffset: number
  /** 上次打开面板时所在的周期，用于 03:00 后第一次打开时告诉用户变了什么 */
  lastSeenCycle: string | null

  login: (id: string) => void
  logout: () => void
  createTask: (t: NewTask) => number
  updateTask: (id: number, t: NewTask) => void
  togglePick: (id: number) => void
  toggleDone: (id: number) => void
  addNote: (id: number, text: string) => void
  addDc: (name: string, code: string) => string
  fastForward: () => void
  reset: () => void
  markSeen: (cycle: string) => void
}

export const now = () => Date.now() + useStore.getState().clockOffset

const fresh = () => ({
  dcs: SEED_DCS,
  users: SEED_USERS,
  tasks: seedTasks(Date.now()),
  clockOffset: 0,
})

export const useStore = create<State>()(
  persist(
    (set, get): State => {
      const me = () => get().currentUserId!
      const patch = (id: number, f: (t: Task) => Partial<Task>) =>
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...f(t) } : t)) }))

      return {
        ...fresh(),
        currentUserId: null,
        lastSeenCycle: null,

        login: (id) => set({ currentUserId: id }),
        logout: () => set({ currentUserId: null }),

        createTask: (input) => {
          const id = Math.max(0, ...get().tasks.map((t) => t.id)) + 1
          const task: Task = {
            ...input,
            id,
            creatorId: me(),
            createdAt: now(),
            pickedCycle: null,
            pickedBy: null,
            doneAt: null,
            doneBy: null,
            notes: [],
          }
          set((s) => ({ tasks: [task, ...s.tasks] }))
          return id
        },

        updateTask: (id, input) => patch(id, () => input),

        togglePick: (id) =>
          patch(id, (t) =>
            t.pickedCycle === cycleOf(now())
              ? { pickedCycle: null, pickedBy: null }
              : { pickedCycle: cycleOf(now()), pickedBy: me() },
          ),

        toggleDone: (id) =>
          patch(id, (t) => (t.doneAt ? { doneAt: null, doneBy: null } : { doneAt: now(), doneBy: me() })),

        addNote: (id, text) =>
          patch(id, (t) => ({
            notes: [...t.notes, { id: crypto.randomUUID(), by: me(), at: now(), text }],
          })),

        addDc: (name, code) => {
          const id = code.toLowerCase()
          const dc = { id, name, code: code.toUpperCase() }
          // 演示：新机房自动带一个值班账号，方便直接试用
          const tech: User = { id: `u-${id}`, name: `${name} 值班`, dept: `${name} 机房`, role: 'tech', dcId: id }
          set((s) => ({ dcs: [...s.dcs, dc], users: [...s.users, tech] }))
          return id
        },

        fastForward: () => set({ clockOffset: nextRollover(now()) + 60_000 - Date.now() }),

        reset: () => set({ ...fresh(), lastSeenCycle: cycleOf(Date.now()) }),

        markSeen: (cycle) => set({ lastSeenCycle: cycle }),
      }
    },
    { name: 'dc-task-board/v1' },
  ),
)

export function useMe(): User {
  const id = useStore((s) => s.currentUserId)
  const users = useStore((s) => s.users)
  return users.find((u) => u.id === id)!
}

/** 当前时间，每 30 秒刷新一次；演示拨钟后立即刷新 */
export function useNow(): number {
  const offset = useStore((s) => s.clockOffset)
  const [t, setT] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setT(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return t + offset
}
