import { useEffect, useState } from 'react'
import { create } from 'zustand'

/* ---------- 路由：hash 路由，GitHub Pages 不需要服务端配置 ---------- */

export type Route = { page: 'overview' } | { page: 'dc'; id: string } | { page: 'done' } | { page: 'mine' }

function parse(hash: string): Route {
  const [, page, id] = hash.replace(/^#/, '').split('/')
  if (page === 'dc' && id) return { page: 'dc', id }
  if (page === 'done') return { page: 'done' }
  if (page === 'mine') return { page: 'mine' }
  return { page: 'overview' }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash))
  useEffect(() => {
    const on = () => setRoute(parse(location.hash))
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return route
}

export const href = (r: Route) => (r.page === 'dc' ? `#/dc/${r.id}` : r.page === 'overview' ? '#/' : `#/${r.page}`)

/* ---------- 提示：说清发生了什么，可撤销的给撤销 ---------- */

interface Toast {
  id: number
  text: string
  undo?: () => void
  /** 划掉后顺手写一句结果（进今天的汇报） */
  result?: (text: string) => void
}

export const useToast = create<{ toast: Toast | null; dialogOpen: boolean; show: (text: string, undo?: () => void, result?: (text: string) => void) => void; clear: () => void }>(
  (set) => ({
    toast: null,
    dialogOpen: false,
    show: (text, undo, result) => set({ toast: { id: Date.now(), text, undo, result } }),
    clear: () => set({ toast: null }),
  }),
)
export const toast = (text: string, undo?: () => void, result?: (text: string) => void) => useToast.getState().show(text, undo, result)

/** 提示里用任务标题，不用编号；太长截断 */
export const short = (title: string) => (title.length > 24 ? ` “${title.slice(0, 24)}…” ` : ` “${title}” `)

/* ---------- 移动反馈：防连点 + 原位停留 ----------
 * 点「＋ 今天做」或勾掉后，这一行先在原位停一下（显示"✓ 已加入今天"或删除线），
 * 再收起；下面的行不会立刻顶上来，第二下也就不会落到别人的按钮上。
 */
export const STAY_MS = 700
export const COOLDOWN_MS = 400

export interface Ghost {
  from: 'open' | 'today'
  carried?: boolean
}
interface Motion {
  /** 原位停留的行：任务 id → 它原来所在的区（以及原来是否在"昨天没做完"组里） */
  ghosts: Record<number, Ghost>
  /** 刚到达新区的行，短暂高亮 */
  arrived: number[]
  last: number
}
export const useMotion = create<Motion>(() => ({ ghosts: {}, arrived: [], last: 0 }))

/** 返回 false 表示在冷却期内，这一下忽略 */
export function moving(id: number, ghost: Ghost): boolean {
  const s = useMotion.getState()
  if (Date.now() - s.last < COOLDOWN_MS) return false
  useMotion.setState({ last: Date.now(), ghosts: { ...s.ghosts, [id]: ghost } })
  setTimeout(() => {
    const { ghosts, arrived } = useMotion.getState()
    const rest = { ...ghosts }
    delete rest[id]
    useMotion.setState({ ghosts: rest, arrived: [...arrived, id] })
    setTimeout(() => useMotion.setState((m) => ({ arrived: m.arrived.filter((x) => x !== id) })), 700)
  }, STAY_MS)
  return true
}
