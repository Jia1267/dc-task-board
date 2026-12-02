import { ArrowRight, CheckCircle2, Highlighter, Inbox, Search } from 'lucide-react'
import { useState } from 'react'
import { fmtCT } from '../domain/cycle'
import { byPriority, canWork, taskState } from '../domain/task'
import type { DataCenter, Task, TaskState, User } from '../domain/types'
import { useMe, useNow, useStore } from '../store'
import { href } from '../ui'
import { TaskCard } from './TaskCard'

/* ---------- 筛选 ---------- */

type Filter = 'all' | 'mine' | 'created' | 'urgent'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'mine', label: '指派给我' },
  { id: 'created', label: '我发布的' },
  { id: 'urgent', label: '紧急/高' },
]

function useFilter(me: User) {
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const match = (t: Task) => {
    if (filter === 'mine' && t.assigneeId !== me.id) return false
    if (filter === 'created' && t.creatorId !== me.id) return false
    if (filter === 'urgent' && !(t.urgency === 'P1' || t.urgency === 'P2')) return false
    if (q) {
      const s = q.toLowerCase()
      return `${t.id} ${t.title} ${t.target} ${t.description}`.toLowerCase().includes(s)
    }
    return true
  }
  const bar = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1 ring-1 ring-slate-200">
        {FILTERS.filter((f) => f.id !== 'mine' || me.role === 'tech').map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${filter === f.id ? 'bg-brand-600 font-medium text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      <label className="relative min-w-0 basis-full sm:basis-auto sm:flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜索编号、标题、服务器…"
          className="w-full rounded-lg border-0 bg-white py-2 pl-8 pr-3 text-sm ring-1 ring-slate-200 outline-none focus:ring-2 focus:ring-brand-500"
        />
      </label>
    </div>
  )
  return { match, bar, active: filter !== 'all' || q !== '' }
}

/* ---------- 分区 ---------- */

const SECTIONS: Record<Exclude<TaskState, 'archived'>, { title: string; icon: typeof Inbox; empty: string; tone: string }> = {
  today: { title: '今天做', icon: Highlighter, empty: '还没有人圈选今天的任务', tone: 'text-amber-700' },
  open: { title: '待处理', icon: Inbox, empty: '没有待处理的任务', tone: 'text-slate-600' },
  doneToday: { title: '今天已划掉', icon: CheckCircle2, empty: '今天还没有划掉的任务', tone: 'text-green-700' },
}

function Section({ state, tasks, onOpen, showDc, hint }: { state: keyof typeof SECTIONS; tasks: Task[]; onOpen: (id: number) => void; showDc?: boolean; hint?: string }) {
  const s = SECTIONS[state]
  const Icon = s.icon
  return (
    <section>
      <h3 className={`mb-2 flex items-center gap-1.5 text-sm font-semibold ${s.tone}`}>
        <Icon className="size-4" />
        {s.title}
        <span className="rounded-full bg-white px-1.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200">{tasks.length}</span>
        {hint && <span className="ml-auto text-xs font-normal text-slate-400">{hint}</span>}
      </h3>
      {tasks.length ? (
        <div className="space-y-2">
          {tasks.map((t) => (
            <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} showDc={showDc} />
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-400">{s.empty}</p>
      )}
    </section>
  )
}

function useGrouped(dcId: string | null, match: (t: Task) => boolean) {
  const tasks = useStore((s) => s.tasks)
  const n = useNow()
  const g = { today: [] as Task[], open: [] as Task[], doneToday: [] as Task[] }
  for (const t of tasks) {
    if (dcId && t.dcId !== dcId) continue
    if (!match(t)) continue
    const st = taskState(t, n)
    if (st !== 'archived') g[st].push(t)
  }
  g.today.sort(byPriority)
  g.open.sort(byPriority)
  g.doneToday.sort((a, b) => b.doneAt! - a.doneAt!)
  return g
}

/* ---------- 总览：每个数据中心一列 ---------- */

export function Overview({ onOpen }: { onOpen: (id: number) => void }) {
  const me = useMe()
  const dcs = useStore((s) => s.dcs)
  const { match, bar } = useFilter(me)
  // 机房同事自己的数据中心放第一列
  const ordered = [...dcs].sort((a, b) => Number(b.id === me.dcId) - Number(a.id === me.dcId))
  return (
    <div className="space-y-4">
      {bar}
      <div className={`grid gap-4 ${dcs.length >= 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
        {ordered.map((dc) => (
          <DcColumn key={dc.id} dc={dc} match={match} onOpen={onOpen} />
        ))}
      </div>
    </div>
  )
}

function DcColumn({ dc, match, onOpen }: { dc: DataCenter; match: (t: Task) => boolean; onOpen: (id: number) => void }) {
  const me = useMe()
  const users = useStore((s) => s.users)
  const g = useGrouped(dc.id, match)
  const staff = users.filter((u) => u.dcId === dc.id)
  return (
    <div className={`rounded-xl bg-slate-200/50 p-3 sm:p-4 ${me.dcId === dc.id ? 'ring-2 ring-brand-500/40' : ''}`}>
      <header className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            {dc.name}
            <span className="rounded bg-white px-1.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200">{dc.code}</span>
            {me.dcId === dc.id && <span className="text-xs font-medium text-brand-600">我的机房</span>}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{staff.length ? staff.map((u) => u.name).join('、') : '暂无机房人员'}</p>
        </div>
        <a href={href({ page: 'dc', id: dc.id })} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
          打开面板 <ArrowRight className="size-3.5" />
        </a>
      </header>
      <div className="space-y-5">
        <Section state="today" tasks={g.today} onOpen={onOpen} />
        <Section state="open" tasks={g.open} onOpen={onOpen} />
        <Section state="doneToday" tasks={g.doneToday} onOpen={onOpen} hint="03:00 后进入已完成" />
      </div>
    </div>
  )
}

/* ---------- 单个数据中心面板：三列看板 ---------- */

export function DcBoard({ dcId, onOpen }: { dcId: string; onOpen: (id: number) => void }) {
  const me = useMe()
  const dc = useStore((s) => s.dcs.find((d) => d.id === dcId))
  const { match, bar } = useFilter(me)
  const g = useGrouped(dcId, match)
  if (!dc) return <p className="text-sm text-slate-500">找不到这个数据中心。<a className="text-brand-600 underline" href="#/">回到总览</a></p>
  const works = canWork(me, { dcId } as Task)
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          {dc.name} 面板 <span className="rounded bg-white px-1.5 text-sm font-medium text-slate-500 ring-1 ring-slate-200">{dc.code}</span>
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {works
            ? '从"待处理"里圈选今天能完成的任务，做完点左边的圆圈划掉。'
            : `你可以查看和写备注；圈选和划掉由 ${dc.name} 机房同事操作。`}
        </p>
      </div>
      {bar}
      <div className="grid gap-4 lg:grid-cols-3">
        <Section state="today" tasks={g.today} onOpen={onOpen} />
        <Section state="open" tasks={g.open} onOpen={onOpen} />
        <Section state="doneToday" tasks={g.doneToday} onOpen={onOpen} hint="03:00 后进入已完成" />
      </div>
    </div>
  )
}

/* ---------- 已完成组 ---------- */

export function DonePage({ onOpen }: { onOpen: (id: number) => void }) {
  const tasks = useStore((s) => s.tasks)
  const dcs = useStore((s) => s.dcs)
  const n = useNow()
  const [dc, setDc] = useState<string>('all')
  const list = tasks
    .filter((t) => taskState(t, n) === 'archived' && (dc === 'all' || t.dcId === dc))
    .sort((a, b) => b.doneAt! - a.doneAt!)
  const byDay = new Map<string, Task[]>()
  for (const t of list) {
    const day = fmtCT(t.doneAt!).slice(0, 5)
    byDay.set(day, [...(byDay.get(day) ?? []), t])
  }
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">已完成</h1>
        <p className="mt-1 text-sm text-slate-500">划掉的任务在第二天美中时间 03:00 后自动移到这里，按完成日期排列。</p>
      </div>
      <div className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1 ring-1 ring-slate-200 w-fit max-w-full">
        {[{ id: 'all', name: '全部' }, ...dcs].map((d) => (
          <button
            key={d.id}
            onClick={() => setDc(d.id)}
            aria-pressed={dc === d.id}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${dc === d.id ? 'bg-brand-600 font-medium text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {d.name}
          </button>
        ))}
      </div>
      {list.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-400">还没有归档的任务</p>}
      {[...byDay].map(([day, items]) => (
        <section key={day}>
          <h2 className="mb-2 text-sm font-semibold text-slate-600">
            {day} <span className="font-normal text-slate-400">· {items.length} 项</span>
          </h2>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {items.map((t) => (
              <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} showDc />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
