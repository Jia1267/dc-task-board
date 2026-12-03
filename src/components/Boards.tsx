import { ArrowRight, ChevronDown, Plus, Search, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { fmtCT } from '../domain/cycle'
import { byPriority, canWork, carriedOver, isOverdue, taskState } from '../domain/task'
import type { DataCenter, Task } from '../domain/types'
import { useMe, useNow, useStore } from '../store'
import { href, toast, useMotion } from '../ui'
import { ChipTabs } from './bits'
import { TaskCard } from './TaskCard'

/* ---------- 页头：标题 + 时间 + 搜索；有逾期时一条红色横条 ---------- */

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

/** 电脑上的页标题；手机上标题在顶栏里 */
function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <h1 className="hidden text-xl font-semibold text-fg sm:block">{children}</h1>
      {sub && <span className="hidden text-[13px] text-fg-2 sm:inline">{sub}</span>}
    </>
  )
}

/** 机房切换：跟公司 Hub 右上角的 DBM / CCS / HWY 分段按钮一样 */
function DcSwitch({ value, onAddDc }: { value: string; onAddDc?: () => void }) {
  const dcs = useStore((s) => s.dcs)
  const me = useMe()
  const items = [{ id: 'all', label: '全部机房', to: href({ page: 'overview' }) }, ...dcs.map((d) => ({ id: d.id, label: d.name, to: href({ page: 'dc', id: d.id }) }))]
  return (
    <nav aria-label="切换数据中心" className="no-scrollbar -mx-3 flex overflow-x-auto px-3 sm:mx-0 sm:justify-end sm:px-0">
      <div className="flex shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-line">
        {items.map((it, i) => (
          <a
            key={it.id}
            href={it.to}
            aria-current={value === it.id ? 'page' : undefined}
            className={`flex min-h-11 items-center gap-1.5 whitespace-nowrap px-4 text-[15px] transition-colors sm:px-6 ${i ? 'border-l border-line' : ''} ${
              value === it.id ? 'bg-brand-600 font-semibold text-white' : 'text-fg hover:bg-brand-50'
            }`}
          >
            {it.label}
            {it.id === me.dcId && <span className={`text-xs ${value === it.id ? 'text-white/80' : 'text-fg-2'}`}>我的</span>}
          </a>
        ))}
        {onAddDc && (
          <button onClick={onAddDc} aria-label="添加数据中心" title="添加数据中心" className="flex min-h-11 items-center border-l border-line px-3.5 text-fg-2 hover:bg-brand-50 hover:text-brand-600">
            <Plus className="size-4" />
          </button>
        )}
      </div>
    </nav>
  )
}

const dateFmt = new Intl.DateTimeFormat('zh-CN', { timeZone: 'America/Chicago', month: 'long', day: 'numeric', weekday: 'short' })

/** 欢迎横幅：跟公司 Hub 的 "Hello, Jia" 一样，右边三个数字说清这个范围里的现状 */
function Welcome({ dcId }: { dcId?: string }) {
  const me = useMe()
  const tasks = useStore((s) => s.tasks)
  const n = useNow()
  const scoped = tasks.filter((t) => !dcId || t.dcId === dcId)
  const today = scoped.filter((t) => taskState(t, n) === 'today').length
  const open = scoped.filter((t) => taskState(t, n) === 'open').length
  const overdue = scoped.filter((t) => isOverdue(t, n)).length
  const myToday = tasks.filter((t) => t.dcId === me.dcId && taskState(t, n) === 'today').length
  const mineLeft = tasks.filter((t) => t.creatorId === me.id && t.doneAt === null).length
  const line = me.dcId
    ? myToday
      ? `今天还有 ${myToday} 条要做完`
      : '今天还没加入任务，从待处理里挑'
    : mineLeft
      ? `你发的任务还有 ${mineLeft} 条没做完`
      : '有任务要机房做，点「发布任务」'
  const stats = [
    { label: '今天还剩', v: today },
    { label: '待处理', v: open },
    { label: '已逾期', v: overdue, alert: overdue > 0 },
  ]
  return (
    <section className="hub-banner flex items-center gap-3 rounded-2xl px-4 py-3 text-white sm:gap-6 sm:px-7 sm:py-6">
      <div className="min-w-0 flex-1">
        <p className="hidden text-[13px] text-white/85 sm:block">
          {dateFmt.format(n)} · 美中 {fmtCT(n).slice(6)} <span className="mx-1.5 text-white/50">|</span> {me.dept}
        </p>
        <h2 className="truncate text-lg font-semibold sm:mt-1 sm:text-[28px] sm:leading-tight">Hello, {me.name.split(' ')[0]}</h2>
        <p className="text-[13px] leading-snug text-white/90 sm:mt-1 sm:text-[15px]">{line}</p>
      </div>
      <dl className="flex shrink-0 text-center sm:divide-x sm:divide-white/30">
        {stats.map((st) => (
          <div key={st.label} className="flex flex-col-reverse px-2 sm:px-8">
            <dt className="text-[11px] text-white/85 sm:mt-1 sm:text-sm">{st.label}</dt>
            <dd className="text-xl font-semibold leading-tight sm:text-[32px]">
              {st.alert ? <span className="rounded-md bg-red-500 px-1.5 sm:px-2">{st.v}</span> : st.v}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** 列表上方一行：标题 + 胶囊筛选（全部 / 已逾期）+ 搜索。跟公司 Hub 的 To-do List 一样 */
function Toolbar({ title, dcId, view, setView }: { title: string; dcId?: string; view: View; setView: (v: View) => void }) {
  const tasks = useStore((s) => s.tasks)
  const n = useNow()
  const [searching, setSearching] = useState(false)
  const overdue = tasks.filter((t) => (!dcId || t.dcId === dcId) && isOverdue(t, n)).length
  const pill = (on: boolean, danger = false) =>
    `min-h-9 shrink-0 rounded-full px-4 text-sm transition-colors ${
      on ? (danger ? 'bg-red-600 font-semibold text-white' : 'bg-brand-600 font-semibold text-white') : danger ? 'bg-white text-red-600 ring-1 ring-red-200 hover:bg-red-50' : 'bg-white text-fg ring-1 ring-line hover:bg-brand-50'
    }`
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2">
      <h2 className="mr-1 text-lg font-semibold text-fg sm:text-xl">{title}</h2>
      <button onClick={() => setView({ ...view, overdueOnly: false })} aria-pressed={!view.overdueOnly} className={pill(!view.overdueOnly)}>
        全部
      </button>
      {overdue > 0 && (
        <button onClick={() => setView({ ...view, overdueOnly: true })} aria-pressed={view.overdueOnly} className={pill(view.overdueOnly, true)}>
          已逾期 {overdue}
        </button>
      )}
      <div className="ml-auto flex items-center">
        {searching ? (
          <label className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-fg-2" />
            <input
              autoFocus
              value={view.q}
              onChange={(e) => setView({ ...view, q: e.target.value })}
              placeholder="搜索标题、服务器、编号"
              className="h-9 w-48 rounded-full border border-line bg-white pl-8 pr-8 text-sm outline-none placeholder:text-fg-3 focus:border-brand-600 focus:ring-1 focus:ring-brand-600 sm:w-60"
            />
            <button
              onClick={() => {
                setView({ ...view, q: '' })
                setSearching(false)
              }}
              aria-label="关闭搜索"
              className="absolute right-2 top-2 rounded p-0.5 text-fg-2 hover:text-fg"
            >
              <X className="size-4" />
            </button>
          </label>
        ) : (
          <button onClick={() => setSearching(true)} aria-label="搜索任务" title="搜索" className="flex size-10 items-center justify-center rounded-full text-fg-2 hover:bg-brand-50 hover:text-brand-600">
            <Search className="size-5" />
          </button>
        )}
      </div>
    </div>
  )
}

/** 看板页顶部：机房切换 + 欢迎横幅 + 筛选行 */
function BoardTop({ dcId, onAddDc, title, view, setView }: { dcId?: string; onAddDc?: () => void; title: string; view: View; setView: (v: View) => void }) {
  return (
    <>
      <DcSwitch value={dcId ?? 'all'} onAddDc={onAddDc} />
      <Welcome dcId={dcId} />
      <Toolbar title={title} dcId={dcId} view={view} setView={setView} />
    </>
  )
}

/* ---------- 分组 ---------- */

function useGrouped(dcId: string, match: (t: Task, n: number) => boolean) {
  const tasks = useStore((s) => s.tasks)
  const ghosts = useMotion((s) => s.ghosts)
  const n = useNow()
  const g = { today: [] as Task[], open: [] as Task[], done: [] as Task[] }
  for (const t of tasks) {
    if (t.dcId !== dcId || !match(t, n)) continue
    // 刚移动的行先留在原来的区，原位停一下再过去
    const st = ghosts[t.id]?.from ?? taskState(t, n)
    if (st === 'today') g.today.push(t)
    else if (st === 'open') g.open.push(t)
    else if (st === 'doneToday') g.done.push(t)
  }
  g.today.sort(byPriority(n))
  g.open.sort(byPriority(n))
  g.done.sort((a, b) => b.doneAt! - a.doneAt!)
  return g
}

/** 今天：浅紫底，行直接铺在上面。没划掉的在上，划掉的收进"已划掉 N" */
function TodayBox({ dcId, today, done, onOpen, className = '' }: { dcId: string; today: Task[]; done: Task[]; onOpen: (id: number) => void; className?: string }) {
  const me = useMe()
  const works = canWork(me, { dcId } as Task)
  const [showDone, setShowDone] = useState(() => matchMedia('(min-width: 1024px)').matches)
  const flash = useMotion((s) => done.some((t) => s.arrived.includes(t.id)))
  return (
    <section className={`min-w-0 overflow-hidden rounded-xl bg-brand-50 ${className}`}>
      <h2 className="flex h-12 items-center gap-1.5 px-4 text-base font-semibold text-brand-700">
        今天
        {(today.length > 0 || done.length > 0) && <span className="font-normal">· 还剩 {today.length}</span>}
      </h2>
      {today.length > 0 && (
        <div className="divide-y divide-brand-100 border-t border-brand-100">
          {today.map((t) => (
            <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} />
          ))}
        </div>
      )}
      {today.length === 0 && done.length === 0 && (
        <p className="border-t border-brand-100 px-4 py-4 text-[13px] text-fg-2">{works ? '还没有任务。从待处理里点「＋ 今天做」' : '今天还没有人加入任务'}</p>
      )}
      {today.length === 0 && done.length > 0 && <p className="border-t border-brand-100 px-4 py-3 text-sm text-brand-700">今天的都做完了</p>}
      {done.length > 0 && (
        <div className="border-t border-brand-100">
          <button
            onClick={() => setShowDone((v) => !v)}
            aria-expanded={showDone}
            className={`flex min-h-11 w-full items-center gap-1 px-3 text-[13px] font-semibold text-fg-2 hover:text-fg ${flash ? 'animate-[arrive_700ms_ease-out]' : ''}`}
          >
            <ChevronDown className={`size-4 transition-transform ${showDone ? '' : '-rotate-90'}`} />
            已划掉 {done.length}
          </button>
          {showDone && (
            <div className="divide-y divide-brand-100 border-t border-brand-100">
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

/** 待处理：白底列表。昨天加入了今天但没做完的，归到同一个小标题下，不在每行挂标签 */
function PendingBox({ open, onOpen, className = '' }: { open: Task[]; onOpen: (id: number) => void; className?: string }) {
  const n = useNow()
  const ghosts = useMotion((s) => s.ghosts)
  const carried = open.filter((t) => (ghosts[t.id] ? ghosts[t.id].carried : carriedOver(t, n)))
  const others = open.filter((t) => !carried.includes(t))
  const me = useMe()
  const togglePick = useStore((s) => s.togglePick)
  const restorePick = useStore((s) => s.restorePick)
  /** 一次把昨天没做完的全部加回今天；之后 400ms 内的点击忽略，免得落到顶上来的行 */
  const pickAll = () => {
    const before = carried.map((t) => ({ ...t }))
    const ids = before.map((t) => t.id)
    useMotion.setState({ last: Date.now() })
    ids.forEach(togglePick)
    toast(`已把昨天没做完的 ${ids.length} 条加入今天`, () => before.forEach((t) => restorePick(t.id, t.pickedCycle, t.pickedBy)))
  }
  const list = (items: Task[]) => (
    <div className="divide-y divide-line-soft">
      {items.map((t) => (
        <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} />
      ))}
    </div>
  )
  return (
    <section className={`min-w-0 overflow-hidden rounded-xl bg-white shadow-card ${className}`}>
      <h2 className="flex h-12 items-center gap-1.5 border-b border-line-soft px-4 text-base font-semibold text-fg">
        待处理 <span className="font-normal text-fg-2">{open.length}</span>
      </h2>
      {carried.length > 0 && (
        <>
          <div className="flex items-center gap-2 pt-1 pl-3">
            <h3 className="text-[13px] font-semibold text-amber-700">昨天没做完 {carried.length}</h3>
            {canWork(me, carried[0]) && (
              <button onClick={pickAll} className="ml-auto flex min-h-11 items-center gap-1 px-3 text-[13px] font-semibold text-brand-600 hover:underline">
                <Plus className="size-4" />
                全部加入今天
              </button>
            )}
          </div>
          {list(carried)}
          {others.length > 0 && <h3 className="border-t border-line-soft px-3 pt-2.5 pb-1 text-[13px] font-semibold text-fg-2">其他 {others.length}</h3>}
        </>
      )}
      {list(others)}
      {open.length === 0 && <p className="px-4 py-4 text-[13px] text-fg-2">没有待处理的任务</p>}
    </section>
  )
}

/* ---------- 单个数据中心：左待处理、右今天（手机上今天在前） ---------- */

export function DcBoard({ dcId, onOpen, onAddDc }: { dcId: string; onOpen: (id: number) => void; onAddDc?: () => void }) {
  const dc = useStore((s) => s.dcs.find((d) => d.id === dcId))
  const { view, setView, match } = useView()
  const g = useGrouped(dcId, match)
  if (!dc) return <p className="text-sm text-fg-2">找不到这个数据中心。<a className="text-link-600 underline" href="#/">回到全部机房</a></p>
  return (
    <div className="space-y-3 sm:space-y-4">
      <BoardTop dcId={dcId} onAddDc={onAddDc} title={`${dc.name} 任务`} view={view} setView={setView} />
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:items-start">
        <PendingBox open={g.open} onOpen={onOpen} className="order-2 lg:order-1" />
        <TodayBox dcId={dcId} today={g.today} done={g.done} onOpen={onOpen} className="order-1 lg:sticky lg:top-20 lg:order-2" />
      </div>
    </div>
  )
}

/* ---------- 全部机房：每个数据中心一组，机房名只做分组标题 ---------- */

export function Overview({ onOpen, onAddDc }: { onOpen: (id: number) => void; onAddDc?: () => void }) {
  const dcs = useStore((s) => s.dcs)
  const { view, setView, match } = useView()
  return (
    <div className="space-y-3 sm:space-y-4">
      <BoardTop onAddDc={onAddDc} title="全部任务" view={view} setView={setView} />
      <div className={`grid grid-cols-1 items-start gap-x-6 gap-y-5 [&>*]:min-w-0 ${dcs.length >= 3 ? 'lg:grid-cols-2 2xl:grid-cols-3' : 'lg:grid-cols-2'}`}>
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
    <section className="space-y-2">
      <header className="flex items-center gap-2 px-1">
        <h2 className="text-base font-semibold text-fg">{dc.name}</h2>
        <span className="text-[13px] text-fg-2">{dc.code}</span>
        <a href={href({ page: 'dc', id: dc.id })} className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-brand-600 hover:bg-brand-50">
          打开 <ArrowRight className="size-4" />
        </a>
      </header>
      <TodayBox dcId={dc.id} today={g.today} done={g.done} onOpen={onOpen} />
      <PendingBox open={g.open} onOpen={onOpen} />
    </section>
  )
}

/* ---------- 已完成组 ---------- */

function ListSection({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl bg-white shadow-card">
      <h2 className="flex h-12 items-center gap-1.5 border-b border-line-soft px-4 text-base font-semibold text-fg">
        {title} <span className="font-normal text-fg-2">{count}</span>
      </h2>
      <div className="divide-y divide-line-soft">{children}</div>
    </section>
  )
}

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
        <PageTitle>已完成</PageTitle>
        <span className="text-[13px] text-fg-2">每天美中 03:00 把前一天划掉的任务移到这里</span>
      </div>
      <ChipTabs
        items={[{ id: 'all', label: '全部', count: archived.length }, ...dcs.map((d) => ({ id: d.id, label: d.name, count: archived.filter((t) => t.dcId === d.id).length }))]}
        value={dc}
        onChange={setDc}
      />
      {list.length === 0 && <p className="rounded-xl bg-white p-8 text-center text-sm text-fg-2 shadow-card">还没有归档的任务</p>}
      {[...byDay].map(([day, items]) => (
        <ListSection key={day} title={day} count={items.length}>
          {items.map((t) => (
            <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} showDc />
          ))}
        </ListSection>
      ))}
    </div>
  )
}

/* ---------- 我发的：发任务的人确认有没有人领、做到哪一步 ---------- */

export function MinePage({ onOpen, onNew }: { onOpen: (id: number) => void; onNew: () => void }) {
  const me = useMe()
  const tasks = useStore((s) => s.tasks)
  const mine = tasks.filter((t) => t.creatorId === me.id)
  const active = mine.filter((t) => t.doneAt === null).sort((a, b) => b.createdAt - a.createdAt)
  const finished = mine.filter((t) => t.doneAt !== null).sort((a, b) => b.doneAt! - a.doneAt!)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:min-h-11">
        <PageTitle>我发的</PageTitle>
        <span className="text-[13px] text-fg-2">你发布的任务有没有人领、做到哪一步，都在这里，不用再私聊问</span>
      </div>
      {mine.length === 0 && (
        <div className="rounded-xl bg-white p-8 text-center shadow-card">
          <p className="text-sm text-fg-2">你还没有发布过任务</p>
          <button onClick={onNew} className="mt-3 min-h-11 px-3 text-sm font-semibold text-brand-600 hover:underline">
            发布第一条任务
          </button>
        </div>
      )}
      {active.length > 0 && (
        <ListSection title="还没做完" count={active.length}>
          {active.map((t) => (
            <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} showDc mode="mine" />
          ))}
        </ListSection>
      )}
      {finished.length > 0 && (
        <ListSection title="已划掉 / 已完成" count={finished.length}>
          {finished.map((t) => (
            <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} showDc mode="mine" />
          ))}
        </ListSection>
      )}
    </div>
  )
}
