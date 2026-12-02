import { ChevronDown, Info, X } from 'lucide-react'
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
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${m.chip}`}>
      <span className={`size-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  )
}

/* ---------- 卡片区块：对应公司面板的 "Workload Summary" 白色区块 ---------- */

export function Panel({ title, info, actions, children, className = '' }: { title?: ReactNode; info?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-md bg-white shadow-card ${className}`}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center gap-3 px-3 pt-3 pb-2 sm:px-5 sm:pt-4 sm:pb-3">
          <h2 className="flex items-center gap-1.5 text-lg font-semibold text-slate-800">
            {title}
            {info && (
              <span title={info} className="text-slate-400">
                <Info className="size-4" />
              </span>
            )}
          </h2>
          {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

/** 概况数字块：浅色图标方块 + 数字 + 标签。手机上四个排一行，只留数字和标签 */
export function StatTile({ icon: Icon, tone, value, label }: { icon: typeof Info; tone: string; value: ReactNode; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-md bg-white px-1 py-2.5 text-center shadow-card ring-1 ring-slate-100 xl:flex-row xl:gap-4 xl:p-4 xl:text-left">
      <span className={`hidden size-12 shrink-0 items-center justify-center rounded-lg xl:flex ${tone}`}>
        <Icon className="size-6" />
      </span>
      <div className="min-w-0">
        <div className="text-xl font-semibold leading-none tabular-nums text-slate-800 xl:text-2xl">{value}</div>
        <div className="mt-1.5 flex items-center justify-center gap-1 text-xs leading-tight text-slate-500 xl:justify-start xl:text-sm">
          <span className={`rounded p-0.5 xl:hidden ${tone}`}><Icon className="size-3" /></span>
          {label}
        </div>
      </div>
    </div>
  )
}

/* ---------- 居中弹窗（电脑）/ 全屏（手机），跟公司 "Task #45483" 弹窗同一结构 ---------- */

export function Dialog({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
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
    <div className="fixed inset-0 z-40 flex items-stretch justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-slate-900/45" onClick={onClose} />
      <div
        role="dialog"
        aria-modal
        className={`relative flex w-full flex-col bg-white shadow-2xl sm:max-h-[92dvh] sm:rounded-md ${wide ? 'sm:max-w-3xl' : 'sm:max-w-2xl'}`}
      >
        <header className="flex items-center gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1 text-xl font-semibold text-slate-800">{title}</div>
          <button onClick={onClose} aria-label="关闭" className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="size-5" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && (
          <footer className="flex items-center gap-3 border-t border-slate-200 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">{footer}</footer>
        )}
      </div>
    </div>
  )
}

/* ---------- 描边浮动标签输入框（Material outlined） ---------- */

export function OField({ label, required, children, error, hint, readOnly, className = '' }: { label: string; required?: boolean; children: ReactNode; error?: string; hint?: string; readOnly?: boolean; className?: string }) {
  return (
    <div className={className}>
      <fieldset
        className={`group relative rounded border px-3 pb-2 transition-colors ${
          error
            ? 'border-red-500'
            : readOnly
              ? 'border-slate-200 bg-slate-50/50'
              : 'border-slate-300 hover:border-slate-500 focus-within:border-brand-600 focus-within:ring-1 focus-within:ring-brand-600 focus-within:hover:border-brand-600'
        }`}
      >
        <legend className={`-ml-1 px-1 text-xs ${error ? 'text-red-600' : 'text-slate-500 group-focus-within:text-brand-600'}`}>
          {label}
          {required && <span className="text-red-500"> *</span>}
        </legend>
        {children}
      </fieldset>
      {(error || hint) && <p className={`mt-1 px-3 text-xs ${error ? 'text-red-600' : 'text-slate-400'}`}>{error || hint}</p>}
    </div>
  )
}

export const oInput = 'block w-full bg-transparent py-0.5 text-[15px] text-slate-800 outline-none placeholder:text-slate-400'

export function OSelect({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${oInput} cursor-pointer appearance-none pr-6`}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-0 top-1 size-4 text-slate-500" />
    </div>
  )
}

/* ---------- 按钮：紫色主按钮 / 描边 / 文字按钮 ---------- */

const base = 'inline-flex items-center justify-center gap-1.5 rounded px-4 py-2 text-sm font-semibold tracking-wide transition-colors disabled:cursor-not-allowed disabled:opacity-50'
export const btn = {
  primary: `${base} bg-brand-600 text-white shadow-sm hover:bg-brand-700`,
  success: `${base} bg-green-600 text-white shadow-sm hover:bg-green-700`,
  outline: `${base} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`,
  text: `${base} px-3 text-brand-600 hover:bg-brand-50`,
}

/** 过滤标签：跟公司 "To-do List" 的 All / Support / Operation 一样 */
export function ChipTabs<T extends string>({ items, value, onChange }: { items: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto">
      {items.map((it) => (
        <button
          key={it.id}
          onClick={() => onChange(it.id)}
          aria-pressed={value === it.id}
          className={`shrink-0 whitespace-nowrap rounded px-4 py-1.5 text-sm transition-colors ${
            value === it.id ? 'bg-brand-600 font-semibold text-white shadow-sm' : 'bg-white text-slate-700 shadow-card ring-1 ring-slate-200 hover:bg-slate-50'
          }`}
        >
          {it.label}
          {it.count !== undefined && <span className={value === it.id ? 'ml-1.5 text-brand-100' : 'ml-1.5 text-slate-400'}>{it.count}</span>}
        </button>
      ))}
    </div>
  )
}
