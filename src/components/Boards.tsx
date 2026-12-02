import { AlarmClock, ArrowRight, CheckCircle2, Highlighter, Inbox, Search } from 'lucide-react'
import { useState } from 'react'
import { fmtCT, nextRollover } from '../domain/cycle'
import { byPriority, canWork, isOverdue, taskState } from '../domain/task'
import type { DataCenter, Task, TaskState, User } from '../domain/types'
import { useMe, useNow, useStore } from '../store'
import { href } from '../ui'
import { ChipTabs, Panel, StatTile } from './bits'
import { TaskCard } from './TaskCard'

/* ---------- 筛选 ---------- */

type Filter = 'all' | 'mine' | 'created' | 'urgent'

function useFilter(me: User) {
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const match = (t: Task) => {
    if (filter === 'mine' && t.assigneeId !== me.id) return false
    if (filter === 'created' && t.creatorId !== me.id) return false
    if (filter === 'urgent' && !(t.urgency === 'P1' || t.urgency === 'P2')) return false
    if (q) return `${t.id} ${t.title} ${t.target} ${t.description}`.toLowerCase().includes(q.toLowerCase())
    return true
  }
  const items: { id: Filter; label: string }[] = [
    { id: 'all', label: '全部' },
    ...(me.role === 'tech' ? [{ id: 'mine' as const, label: '指派给我' }] : []),
    { id: 'created', label: '我发布的' },
    { id: 'urgent', label: '紧急 / 高' },
  ]
  const bar = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <ChipTabs items={items} value={filter} onChange={setFilter} />
      <label className="relative sm:ml-auto sm:w-72">
        <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜索编号、标题、服务器…"
          className="w-full rounded border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none hover:border-slate-500 focus:border-brand-600 focus:ring-1 focus:ring-brand-600"
        />
      </label>
    </div>
  )
  return { match, bar }
}

/* ---------- 统计 ---------- */

function useStats(dcId?: string) {
  const tasks = useStore((s) => s.tasks)
  const n = useNow()
  const s = { today: 0, open: 0, doneToday: 0, overdue: 0 }
  for (const t of tasks) {
    if (dcId && t.dcId !== dcId) continue
    const st = taskState(t, n)
    if (st !== 'archived') s[st]++
    if (isOverdue(t, n)) s.overdue++
  }
  return s
}

function Summary({ dcId, title }: { dcId?: string; title: string }) {
  const s = useStats(dcId)
  const n = useNow()
  return (
    <Panel title={title} info="按美中时间（America/Chicago）计算，每天 03:00 切换到新的一天">
      <p className="-mt-1 hidden px-5 text-sm text-slate-500 sm:block">
        美中时间 {fmtCT(n)} · 下一次自动归档 {fmtCT(nextRollover(n))}
      </p>
      <div className="grid grid-cols-4 gap-2 p-3 sm:gap-4 sm:p-5">
        <StatTile icon={Highlighter} tone="bg-amber-50 text-amber-600" value={s.today} label="今天做" />
        <StatTile icon={Inbox} tone="bg-link-50 text-link-600" value={s.open} label="待处理" />
        <StatTile icon={CheckCircle2} tone="bg-green-50 text-green-600" value={s.doneToday} label="已划掉" />
        <StatTile icon={AlarmClock} tone="bg-red-50 text-red-600" value={s.overdue} label="已逾期" />
      </div>
    </Panel>
  )
}

/* ---------- 分区 ---------- */

const SECTIONS: Record<Exclude<TaskState, 'archived'>, { title: string; icon: typeof Inbox; empty: string; tone: string; bar: string }> = {
  today: { title: '今天做', icon: Highlighter, empty: '还没有人圈选今天的任务', tone: 'text-amber-700', bar: 'bg-amber-400' },
  open: { title: '待处理', icon: Inbox, empty: '没有待处理的任务', tone: 'text-link-600', bar: 'bg-link-600' },
  doneToday: { title: '今天已划掉', icon: CheckCircle2, empty: '今天还没有划掉的任务', tone: 'text-green-700', bar: 'bg-green-500' },
}

function Section({ state, tasks, onOpen, hint, column }: { state: keyof typeof SECTIONS; tasks: Task[]; onOpen: (id: number) => void; hint?: string; column?: boolean }) {
  const s = SECTIONS[state]
  const Icon = s.icon
  return (
    <section className={column ? 'flex flex-col overflow-hidden rounded-md bg-canvas' : ''}>
      {column && <span className={`h-1 ${s.bar}`} />}
      <h3 className={`flex items-center gap-2 text-sm font-semibold ${s.tone} ${column ? 'px-3 pt-3 pb-2.5' : 'mb-2'}`}>
        <Icon className="size-4" />
        {s.title}
        <span className="rounded-full bg-white px-2 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">{tasks.length}</span>
        {hint && <span className="ml-auto text-xs font-normal text-slate-400">{hint}</span>}
      </h3>
      <div className={`space-y-2 ${column ? 'px-2 pb-2 sm:px-3 sm:pb-3' : ''}`}>
        {tasks.length ? (
          tasks.map((t) => <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} />)
        ) : (
          <p className="rounded-md border border-dashed border-slate-300 bg-white/50 px-3 py-5 text-center text-sm text-slate-400">{s.empty}</p>
        )}
      </div>
    </section>
  )
}

function useGrouped(dcId: string, match: (t: Task) => boolean) {
  const tasks = useStore((s) => s.tasks)
  const n = useNow()
  const g = { today: [] as Task[], open: [] as Task[], doneToday: [] as Task[] }
  for (const t of tasks) {
    if (t.dcId !== dcId || !match(t)) continue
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
    <div className="space-y-5">
      <Summary title="今日概况" />
      {bar}
      <div className={`grid items-start gap-5 ${dcs.length >= 3 ? '2xl:grid-cols-3 lg:grid-cols-2' : 'lg:grid-cols-2'}`}>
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
    <Panel
      className={me.dcId === dc.id ? 'ring-2 ring-brand-600/30' : ''}
      title={
        <span className="flex flex-wrap items-center gap-2">
          {dc.name}
          <span className="rounded bg-slate-100 px-1.5 text-xs font-semibold text-slate-500">{dc.code}</span>
          {me.dcId === dc.id && <span className="rounded-full bg-brand-50 px-2 text-xs font-semibold text-brand-700">我的机房</span>}
        </span>
      }
      actions={
        <a href={href({ page: 'dc', id: dc.id })} className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-semibold text-link-600 hover:bg-link-50">
          打开面板 <ArrowRight className="size-4" />
        </a>
      }
    >
      <p className="-mt-1.5 px-3 text-xs text-slate-500 sm:px-5">{staff.length ? `机房人员：${staff.map((u) => u.name).join('、')}` : '暂无机房人员'}</p>
      <div className="space-y-5 p-3 sm:p-5">
        <Section state="today" tasks={g.today} onOpen={onOpen} />
        <Section state="open" tasks={g.open} onOpen={onOpen} />
        <Section state="doneToday" tasks={g.doneToday} onOpen={onOpen} hint="03:00 后进入已完成" />
      </div>
    </Panel>
  )
}

/* ---------- 单个数据中心面板：三列看板 ---------- */

export function DcBoard({ dcId, onOpen }: { dcId: string; onOpen: (id: number) => void }) {
  const me = useMe()
  const dc = useStore((s) => s.dcs.find((d) => d.id === dcId))
  const { match, bar } = useFilter(me)
  const g = useGrouped(dcId, match)
  if (!dc) return <p className="text-sm text-slate-500">找不到这个数据中心。<a className="text-link-600 underline" href="#/">回到总览</a></p>
  const works = canWork(me, { dcId } as Task)
  return (
    <div className="space-y-5">
      <Summary dcId={dcId} title={`${dc.name}（${dc.code}）今日概况`} />
      <Panel title="任务看板">
        <div className="space-y-4 px-3 pb-3 sm:px-5 sm:pb-5">
          <p className="-mt-1 text-sm text-slate-500">
            {works ? '从"待处理"里圈选今天能完成的任务，做完点左边的圆圈划掉。' : `你可以查看和写备注；圈选和划掉由 ${dc.name} 机房同事操作。`}
          </p>
          {bar}
          <div className="grid items-start gap-4 lg:grid-cols-3">
            <Section column state="today" tasks={g.today} onOpen={onOpen} />
            <Section column state="open" tasks={g.open} onOpen={onOpen} />
            <Section column state="doneToday" tasks={g.doneToday} onOpen={onOpen} hint="03:00 后归档" />
          </div>
        </div>
      </Panel>
    </div>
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
    <Panel title="已完成">
      <div className="space-y-5 px-3 pb-3 sm:px-5 sm:pb-5">
        <p className="-mt-1 text-sm text-slate-500">划掉的任务在第二天美中时间 03:00 后自动移到这里，按完成日期排列。</p>
        <ChipTabs
          items={[{ id: 'all', label: '全部', count: archived.length }, ...dcs.map((d) => ({ id: d.id, label: d.name, count: archived.filter((t) => t.dcId === d.id).length }))]}
          value={dc}
          onChange={setDc}
        />
        {list.length === 0 && <p className="rounded-md border border-dashed border-slate-300 p-8 text-center text-sm text-slate-400">还没有归档的任务</p>}
        {[...byDay].map(([day, items]) => (
          <section key={day}>
            <h3 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-slate-700">
              {day}
              <span className="font-normal text-slate-400">{items.length} 项</span>
              <span className="h-px flex-1 bg-slate-200" />
            </h3>
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {items.map((t) => (
                <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} showDc />
              ))}
            </div>
          </section>
        ))}
      </div>
    </Panel>
  )
}
