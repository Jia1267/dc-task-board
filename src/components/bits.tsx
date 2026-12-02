import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { URGENCY } from '../domain/task'
import type { Urgency, User } from '../domain/types'

const PALETTE = ['bg-violet-600', 'bg-sky-600', 'bg-emerald-600', 'bg-amber-600', 'bg-rose-600', 'bg-teal-600', 'bg-indigo-600']

export function Avatar({ user, size = 'md' }: { user?: User; size?: 'sm' | 'md' }) {
  const n = user ? [...user.id].reduce((a, c) => a + c.charCodeAt(0), 0) : 0
  const cls = size === 'sm' ? 'size-5 text-[10px]' : 'size-8 text-xs'
  return (
    <span
      title={user?.name}
      className={`${cls} ${PALETTE[n % PALETTE.length]} inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white`}
    >
      {user ? user.name.slice(0, 1).toUpperCase() : '?'}
    </span>
  )
}

export function UrgencyChip({ u }: { u: Urgency }) {
  const m = URGENCY[u]
  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${m.chip}`}>
      <span className={`size-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  )
}

/** 右侧抽屉（电脑）/ 全屏（手机） */
export function Sheet({ title, onClose, children, footer }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', on)
    document.body.style.overflow = 'hidden'
    return () => {
      removeEventListener('keydown', on)
      document.body.style.overflow = ''
    }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <div role="dialog" aria-modal className="relative flex h-full w-full sm:max-w-xl flex-col bg-white shadow-xl">
        <header className="flex items-center gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0 flex-1 font-semibold">{title}</div>
          <button onClick={onClose} aria-label="关闭" className="rounded p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="size-5" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</footer>}
      </div>
    </div>
  )
}

export function Field({ label, required, children, hint }: { label: string; required?: boolean; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  )
}

export const inputCls =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'

export const btn = {
  primary: 'inline-flex items-center justify-center gap-1.5 rounded-md bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50',
  ghost: 'inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50',
}
