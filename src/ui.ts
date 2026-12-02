import { useEffect, useState } from 'react'
import { create } from 'zustand'

/* ---------- 路由：hash 路由，GitHub Pages 不需要服务端配置 ---------- */

export type Route = { page: 'overview' } | { page: 'dc'; id: string } | { page: 'done' }

function parse(hash: string): Route {
  const [, page, id] = hash.replace(/^#/, '').split('/')
  if (page === 'dc' && id) return { page: 'dc', id }
  if (page === 'done') return { page: 'done' }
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

export const href = (r: Route) => (r.page === 'dc' ? `#/dc/${r.id}` : r.page === 'done' ? '#/done' : '#/')

/* ---------- 提示：说清发生了什么，可撤销的给撤销 ---------- */

interface Toast {
  id: number
  text: string
  undo?: () => void
}

export const useToast = create<{ toast: Toast | null; show: (text: string, undo?: () => void) => void; clear: () => void }>(
  (set) => ({
    toast: null,
    show: (text, undo) => set({ toast: { id: Date.now(), text, undo } }),
    clear: () => set({ toast: null }),
  }),
)
export const toast = (text: string, undo?: () => void) => useToast.getState().show(text, undo)
