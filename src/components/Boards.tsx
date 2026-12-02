import { ArrowRight, ChevronDown, Search, X } from 'lucide-react'
import { useState } from 'react'
import { fmtCT } from '../domain/cycle'
import { byPriority, canWork, isOverdue, taskState } from '../domain/task'
import type { DataCenter, Task } from '../domain/types'
import { useMe, useNow, useStore } from '../store'
import { href } from '../ui'
import { ChipTabs, Panel } from './bits'
import { TaskCard } from './TaskCard'

/* ---------- 页头：一行状态 + 逾期提示 + 搜索图标 ---------- */

interface View {
  overdueOnly: boolean
  q: string
}

function useView() {
  const [view, setView] = useState<View>({ overdueOnly: false, q: '' })
  const match = (t: Task, n: number) => {
    if (view.overdueOnly && !isOverdue(t, n)) return false
    if (view.q) return `${t.id} ${t.title} ${t.target} ${t.description}`.toLowerCase().includes(view.q.toLowerCase())
    return true
  }
  return { view, setView, match }
}

function PageHeader({ title, dcId, view, setView }: { title: string; dcId?: string; view: View; setView: (v: View) => void }) {
  const tasks = useStore((s) => s.tasks)
  const n = useNow()
  const [searching, setSearching] = useState(false)
  const overdue = tasks.filter((t) => (!dcId || t.dcId === dcId) && isOverdue(t, n)).length

  return (
    // 手机上标题和时间在顶栏里，这一行只在有逾期时出现
    <div className={`${overdue > 0 ? 'flex' : 'hidden sm:flex'} flex-wrap items-center gap-x-3 gap-y-1 sm:min-h-11`}>
      <h1 className="hidden text-lg font-semibold text-slate-900 sm:block">{title}</h1>
      <span className="hidden text-[13px] text-slate-500 sm:inline">美中 {fmtCT(n).slice(6)} · 03:00 自动归档</span>
      {overdue > 0 && (
        <button
          onClick={() => setView({ ...view, overdueOnly: !view.overdueOnly })}
          aria-pressed={view.overdueOnly}
          className={`rounded px-2 py-0.5 text-[13px] font-semibold ${view.overdueOnly ? 'bg-red-600 text-white' : 'text-red-600 hover:bg-red-50'}`}
        >
          {view.overdueOnly ? `只看逾期 ${overdue} 条 · 显示全部` : `${overdue} 条逾期`}
        </button>
      )}
      <div className="ml-auto hidden items-center sm:flex">
        {searching ? (
          <label className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-slate-400" />
            <input
              autoFocus
              value={view.q}
              onChange={(e) => setView({ ...view, q: e.target.value })}
              placeholder="搜索标题、服务器、编号"
              className="w-56 rounded border border-slate-300 bg-white py-1.5 pl-8 pr-8 text-sm outline-none focus:border-brand-600 focus:ring-1 focus:ring-brand-600"
            />
            <button
              onClick={() => {
                setView({ ...view, q: '' })
                setSearching(false)
              }}
              aria-label="关闭搜索"
              className="absolute right-1.5 top-1.5 rounded p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="size-4" />
            </button>
          </label>
        ) : (
          <button onClick={() => setSearching(true)} aria-label="搜索任务" title="搜索" className="-my-1 rounded p-2 text-slate-500 hover:bg-slate-200/60">
            <Search className="size-5" />
          </button>
        )}
      </div>
    </div>
  )
}

/* ---------- 分组 ---------- */

function useGrouped(dcId: string, match: (t: Task, n: number) => boolean) {
  const tasks = useStore((s) => s.tasks)
  const n = useNow()
  const g = { today: [] as Task[], open: [] as Task[], done: [] as Task[] }
  for (const t of tasks) {
    if (t.dcId !== dcId || !match(t, n)) continue
    const st = taskState(t, n)
    if (st === 'today') g.today.push(t)
    else if (st === 'open') g.open.push(t)
    else if (st === 'doneToday') g.done.push(t)
  }
  g.today.sort(byPriority)
  g.open.sort(byPriority)
  g.done.sort((a, b) => b.doneAt! - a.doneAt!)
  return g
}

/** 今天：浅紫底。没划掉的在上，划掉的原地沉底、可折叠 */
function TodayBox({ dcId, today, done, onOpen, className = '' }: { dcId: string; today: Task[]; done: Task[]; onOpen: (id: number) => void; className?: string }) {
  const me = useMe()
  const works = canWork(me, { dcId } as Task)
  const [showDone, setShowDone] = useState(() => matchMedia('(min-width: 1024px)').matches)
  return (
    <section className={`min-w-0 rounded-md bg-brand-50/60 p-2 sm:p-3 ${className}`}>
      <h2 className="flex items-baseline gap-2 px-1 pb-1.5 text-sm font-bold text-brand-700">
        今天
        <span className="font-semibold text-brand-700/70">
          {today.length + done.length} 条 · 剩 {today.length}
        </span>
      </h2>
      <div className="space-y-1.5">
        {today.map((t) => (
          <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} />
        ))}
        {today.length === 0 && done.length === 0 && (
          <p className="rounded-md border border-dashed border-brand-100 bg-white/60 px-3 py-4 text-center text-[13px] text-slate-500">
            {works ? '还没有任务。从待处理里点「＋ 今天做」' : '今天还没有人加入任务'}
          </p>
        )}
        {today.length === 0 && done.length > 0 && <p className="px-1 py-1 text-[13px] text-brand-700">今天的都做完了</p>}
      </div>
      {done.length > 0 && (
        <div className="mt-1.5">
          <button
            onClick={() => setShowDone((v) => !v)}
            aria-expanded={showDone}
            className="flex w-full items-center gap-1 rounded px-1 py-1.5 text-[13px] font-semibold text-slate-500 hover:text-slate-700"
          >
            <ChevronDown className={`size-4 transition-transform ${showDone ? '' : '-rotate-90'}`} />
            已划掉 {done.length}
          </button>
          {showDone && (
            <div className="space-y-0.5">
              {done.map((t) => (
                <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function PendingBox({ open, onOpen, className = '' }: { open: Task[]; onOpen: (id: number) => void; className?: string }) {
  return (
    <section className={`min-w-0 ${className}`}>
      <h2 className="flex items-baseline gap-2 px-1 pb-1.5 text-sm font-bold text-slate-900">
        待处理 <span className="font-semibold text-slate-500">{open.length}</span>
      </h2>
      <div className="space-y-1.5">
        {open.map((t) => (
          <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} />
        ))}
        {open.length === 0 && <p className="rounded-md border border-dashed border-slate-300 px-3 py-4 text-center text-[13px] text-slate-500">没有待处理的任务</p>}
      </div>
    </section>
  )
}

/* ---------- 单个数据中心：左待处理、右今天（手机上今天在前） ---------- */

export function DcBoard({ dcId, onOpen }: { dcId: string; onOpen: (id: number) => void }) {
  const dc = useStore((s) => s.dcs.find((d) => d.id === dcId))
  const { view, setView, match } = useView()
  const g = useGrouped(dcId, match)
  if (!dc) return <p className="text-sm text-slate-500">找不到这个数据中心。<a className="text-link-600 underline" href="#/">回到全部机房</a></p>
  return (
    <div className="space-y-2 sm:space-y-3">
      <PageHeader title={`${dc.name}（${dc.code}）`} dcId={dcId} view={view} setView={setView} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:items-start">
        <PendingBox open={g.open} onOpen={onOpen} className="order-2 rounded-md bg-white p-2 ring-1 ring-slate-200 sm:p-3 lg:order-1" />
        <TodayBox dcId={dcId} today={g.today} done={g.done} onOpen={onOpen} className="order-1 lg:sticky lg:top-[4.5rem] lg:order-2" />
      </div>
    </div>
  )
}

/* ---------- 全部机房：每个数据中心一块 ---------- */

export function Overview({ onOpen }: { onOpen: (id: number) => void }) {
  const dcs = useStore((s) => s.dcs)
  const { view, setView, match } = useView()
  return (
    <div className="space-y-3">
      <PageHeader title="全部机房" view={view} setView={setView} />
      <div className={`grid grid-cols-1 items-start gap-4 [&>*]:min-w-0 ${dcs.length >= 3 ? 'lg:grid-cols-2 2xl:grid-cols-3' : 'lg:grid-cols-2'}`}>
        {dcs.map((dc) => (
          <DcBlock key={dc.id} dc={dc} match={match} onOpen={onOpen} />
        ))}
      </div>
    </div>
  )
}

function DcBlock({ dc, match, onOpen }: { dc: DataCenter; match: (t: Task, n: number) => boolean; onOpen: (id: number) => void }) {
  const g = useGrouped(dc.id, match)
  return (
    <section className="rounded-md bg-white p-2 ring-1 ring-slate-200 sm:p-3">
      <header className="flex items-center gap-2 px-1 pb-2">
        <h2 className="text-base font-semibold text-slate-900">{dc.name}</h2>
        <span className="text-[13px] text-slate-500">{dc.code}</span>
        <a href={href({ page: 'dc', id: dc.id })} className="ml-auto inline-flex items-center gap-1 rounded px-2 py-1 text-[13px] font-semibold text-link-600 hover:bg-link-50">
          打开 <ArrowRight className="size-4" />
        </a>
      </header>
      <div className="space-y-3">
        <TodayBox dcId={dc.id} today={g.today} done={g.done} onOpen={onOpen} />
        <PendingBox open={g.open} onOpen={onOpen} className="px-0 sm:px-0" />
      </div>
    </section>
  )
}

/* ---------- 已完成组 ---------- */

export function DonePage({ onOpen }: { onOpen: (id: number) => void }) {
  const tasks = useStore((s) => s.tasks)
  const dcs = useStore((s) => s.dcs)
  const n = useNow()
  const [dc, setDc] = useState<string>('all')
  const archived = tasks.filter((t) => taskState(t, n) === 'archived')
  const list = archived.filter((t) => dc === 'all' || t.dcId === dc).sort((a, b) => b.doneAt! - a.doneAt!)
  const byDay = new Map<string, Task[]>()
  for (const t of list) {
    const day = fmtCT(t.doneAt!).slice(0, 5)
    byDay.set(day, [...(byDay.get(day) ?? []), t])
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:min-h-11">
        <h1 className="hidden text-lg font-semibold text-slate-900 sm:block">已完成</h1>
        <span className="text-[13px] text-slate-500">每天美中 03:00 把前一天划掉的任务移到这里</span>
      </div>
      <ChipTabs
        items={[{ id: 'all', label: '全部', count: archived.length }, ...dcs.map((d) => ({ id: d.id, label: d.name, count: archived.filter((t) => t.dcId === d.id).length }))]}
        value={dc}
        onChange={setDc}
      />
      {list.length === 0 && <Panel><p className="p-8 text-center text-sm text-slate-500">还没有归档的任务</p></Panel>}
      {[...byDay].map(([day, items]) => (
        <section key={day} className="rounded-md bg-white p-2 ring-1 ring-slate-200 sm:p-3">
          <h2 className="px-1 pb-1 text-sm font-bold text-slate-900">
            {day} <span className="font-semibold text-slate-500">{items.length} 条</span>
          </h2>
          <div className="grid gap-x-4 md:grid-cols-2">
            {items.map((t) => (
              <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} showDc />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
