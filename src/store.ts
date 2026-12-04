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
  /** 每个人上次确认过的周期：03:00 后第一次打开时告诉他自己机房变了什么 */
  lastSeen: Record<string, string>
  /** 每个人打开过的任务，用来去掉"新"标记 */
  opened: Record<string, number[]>
  /** 每个结束了的周期，在 03:00 那一刻各机房的变化（之后再加入今天也不改这里的数字） */
  summaries: Record<string, Record<string, { archived: number; back: number }>>

  login: (id: string) => void
  logout: () => void
  createTask: (t: NewTask) => number
  updateTask: (id: number, t: NewTask) => void
  togglePick: (id: number) => void
  /** 撤销用：把加入今天的状态恢复成操作前的样子（包括"昨天没做完"） */
  restorePick: (id: number, cycle: string | null, by: string | null) => void
  toggleDone: (id: number) => void
  addNote: (id: number, text: string) => void
  addDc: (name: string, code: string, tz: string) => string
  fastForward: () => void
  reset: () => void
  markSeen: (cycle: string) => void
  markOpened: (id: number) => void
  /** 给刚结束的周期拍一张快照；已经拍过就不动 */
  snapshot: (cycle: string) => void
}

/** 本机模式的后端地址（npm run local 时设置）；GitHub Pages 演示没有，继续用浏览器本地数据 */
export const API = import.meta.env.VITE_API as string | undefined

export const now = () => Date.now() + useStore.getState().clockOffset

const fresh = () => ({
  dcs: SEED_DCS,
  users: SEED_USERS,
  tasks: seedTasks(Date.now()),
  clockOffset: 0,
  // 演示：所有账号都从"今天"开始，快进到 03:00 后每个人登录都能看到自己的变化摘要
  lastSeen: Object.fromEntries(SEED_USERS.map((u) => [u.id, cycleOf(Date.now())])),
  opened: {},
  summaries: {},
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

        restorePick: (id, cycle, by) => patch(id, () => ({ pickedCycle: cycle, pickedBy: by })),

        toggleDone: (id) =>
          patch(id, (t) => (t.doneAt ? { doneAt: null, doneBy: null } : { doneAt: now(), doneBy: me() })),

        addNote: (id, text) =>
          patch(id, (t) => ({
            notes: [...t.notes, { id: crypto.randomUUID(), by: me(), at: now(), text }],
          })),

        addDc: (name, code, tz) => {
          const id = code.toLowerCase()
          const dc = { id, name, code: code.toUpperCase(), tz }
          // 演示：新机房自动带一个值班账号，方便直接试用
          const tech: User = { id: `u-${id}`, name: `${name} On-call`, dept: `${name} DC`, role: 'tech', dcId: id }
          set((s) => ({ dcs: [...s.dcs, dc], users: [...s.users, tech], lastSeen: { ...s.lastSeen, [tech.id]: cycleOf(now()) } }))
          return id
        },

        fastForward: () => set({ clockOffset: nextRollover(now()) + 60_000 - Date.now() }),

        reset: () => set(fresh()),

        markSeen: (cycle) => set((s) => ({ lastSeen: { ...s.lastSeen, [me()]: cycle } })),

        snapshot: (cycle) =>
          set((s) => {
            if (s.summaries[cycle]) return s
            const byDc = Object.fromEntries(
              s.dcs.map((dc) => {
                const own = s.tasks.filter((t) => t.dcId === dc.id)
                return [
                  dc.id,
                  {
                    archived: own.filter((t) => t.doneAt !== null && cycleOf(t.doneAt) === cycle).length,
                    back: own.filter((t) => t.doneAt === null && t.pickedCycle === cycle).length,
                  },
                ]
              }),
            )
            return { summaries: { ...s.summaries, [cycle]: byDc } }
          }),

        markOpened: (id) =>
          set((s) => {
            const list = s.opened[me()] ?? []
            return list.includes(id) ? s : { opened: { ...s.opened, [me()]: [...list, id] } }
          }),
      }
    },
    // v4: English UI (subtypes renamed). Older local data is replaced by fresh demo data
    {
      name: API ? 'dc-task-board/local' : 'dc-task-board/v4',
      // 本机模式：任务在后端，浏览器只记个人状态
      partialize: (s) => (API ? { currentUserId: s.currentUserId, clockOffset: s.clockOffset, lastSeen: s.lastSeen, opened: s.opened, summaries: s.summaries } : s) as State,
    },
  ),
)

export function useMe(): User {
  const id = useStore((s) => s.currentUserId)
  const users = useStore((s) => s.users)
  return users.find((u) => u.id === id)!
}

// 演示：同一台电脑开两个标签页（面板 + Rocket 演示），一边改了另一边自动跟上
if (typeof window !== 'undefined' && !API)
  addEventListener('storage', (e) => {
    if (e.key === 'dc-task-board/v4') useStore.persist.rehydrate()
  })

/**
 * 本机模式（npm run local）：机房、账号、任务放在后端，所有人看同一份，
 * Rocket.Chat 机器人改了什么，这里实时跟上。浏览器里只留"谁登录了"这类个人状态。
 */
if (typeof window !== 'undefined' && API) {
  let applying = false
  const put = (path: string, body: unknown) =>
    fetch(`${API}${path}`, {
      method: 'PUT',
      // 谁改的：聊天卡片上会写「Tom undid the cross-off on the Task Board」
      headers: { 'content-type': 'application/json', 'x-board-user': useStore.getState().currentUserId ?? '' },
      body: JSON.stringify(body),
    }).catch(() =>
      toastLater("Couldn't save to the Task Board server — is it running? (npm run local)"),
    )
  const apply = (f: () => void) => {
    applying = true
    f()
    applying = false
  }
  fetch(`${API}/api/state`)
    .then((r) => r.json())
    .then((remote) => {
      const s = useStore.getState()
      if (remote.empty) put('/api/state', { dcs: s.dcs, users: s.users, tasks: s.tasks })
      else apply(() => useStore.setState({ dcs: remote.dcs, users: remote.users, tasks: remote.tasks }))
    })
    .catch(() => toastLater('Task Board server not reachable — showing local data only. Start it with npm run local'))

  useStore.subscribe((s, prev) => {
    if (applying || (s.tasks === prev.tasks && s.dcs === prev.dcs && s.users === prev.users)) return
    const before = new Map(prev.tasks.map((t) => [t.id, t]))
    const changed = s.tasks.filter((t) => before.get(t.id) !== t)
    // 加机房 / 重置演示：整份上传；平时只传改了的那几条
    if (s.dcs !== prev.dcs || s.users !== prev.users || changed.length > 5) put('/api/state', { dcs: s.dcs, users: s.users, tasks: s.tasks })
    else for (const t of changed) put(`/api/tasks/${t.id}`, t)
  })

  const es = new EventSource(`${API}/api/events`)
  es.onmessage = (e) => {
    const msg = JSON.parse(e.data)
    if (msg.type === 'task')
      apply(() =>
        useStore.setState((s) => ({
          tasks: s.tasks.some((t) => t.id === msg.task.id) ? s.tasks.map((t) => (t.id === msg.task.id ? msg.task : t)) : [msg.task, ...s.tasks],
        })),
      )
    if (msg.type === 'state') apply(() => useStore.setState({ dcs: msg.state.dcs, users: msg.state.users, tasks: msg.state.tasks }))
  }
}

/** 提示组件可能还没挂上，晚一拍再弹 */
function toastLater(text: string) {
  setTimeout(() => import('./ui').then((m) => m.toast(text)), 500)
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
