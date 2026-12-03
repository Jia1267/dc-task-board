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

/**
 * 一个搜索框覆盖：编号、标题、对象、描述、备注、发布人 / 指派人 / 加入的人 / 划掉的人。
 * 空格分开的几个词要同时命中；「#12088」也能搜到编号。
 */
function useSearch(q: string) {
  const users = useStore((s) => s.users)
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.replace(/^#/, ''))
  const nm = (id: string | null) => users.find((u) => u.id === id)?.name ?? ''
  return (t: Task) => {
    if (words.length === 0) return true
    const hay = [t.id, t.title, t.target, t.description, ...t.notes.map((x) => x.text), nm(t.creatorId), nm(t.assigneeId), nm(t.pickedBy), nm(t.doneBy)].join(' ').toLowerCase()
    return words.every((w) => hay.includes(w))
  }
}

function useView() {
  const [view, setView] = useState<View>({ overdueOnly: false, q: '' })
  const search = useSearch(view.q)
  const match = (t: Task, n: number) => (!view.overdueOnly || isOverdue(t, n)) && search(t)
  return { view, setView, match }
}

/** 一直看得见的搜索框；有字时右侧给清除 */
function SearchBox({ value, onChange, label, className = '' }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return (
    <label className={`relative block ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-3 size-4 text-fg-2" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && value && (e.stopPropagation(), onChange(''))}
        aria-label={label}
        placeholder="搜编号、标题、备注、人名"
        className="h-10 w-full rounded-full border border-line bg-white pl-9 pr-10 text-sm outline-none placeholder:text-fg-3 focus:border-brand-600 focus:ring-1 focus:ring-brand-600"
      />
      {value && (
        <button onClick={() => onChange('')} aria-label="清除搜索" className="absolute right-0 top-0 flex size-10 items-center justify-center rounded-full text-fg-2 hover:text-fg">
          <X className="size-4" />
        </button>
      )}
    </label>
  )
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

/** 机房切换：跟公司 Hub 右上角的分段按钮一样。手机上不显示，切机房走底栏和「只看 X」 */
function DcSwitch({ value, onAddDc }: { value: string; onAddDc?: () => void }) {
  const dcs = useStore((s) => s.dcs)
  const me = useMe()
  const items = [{ id: 'all', label: '全部机房', to: href({ page: 'overview' }) }, ...dcs.map((d) => ({ id: d.id, label: d.name, to: href({ page: 'dc', id: d.id }) }))]
  return (
    <nav aria-label="切换数据中心" className="hidden justify-end sm:flex">
      <div className="flex overflow-hidden rounded-xl bg-white ring-1 ring-line">
        {items.map((it, i) => (
          <a
            key={it.id}
            href={it.to}
            aria-current={value === it.id ? 'page' : undefined}
            className={`flex min-h-11 items-center gap-1.5 whitespace-nowrap px-6 text-[15px] transition-colors ${i ? 'border-l border-line' : ''} ${
              value === it.id ? 'bg-brand-600 text-white' : 'text-fg hover:bg-brand-50'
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

/**
 * 带到看板里第一个「今天」或「待处理」区：看不全就滚过去，然后边框闪一下说"就是这里"。
 * 已经在屏幕上也闪，点了一定有回应。
 */
function showZone(zone: 'today' | 'open') {
  // 等清除筛选后的这次渲染完成再量位置
  setTimeout(() => {
    const el = document.querySelector<HTMLElement>(`[data-zone="${zone}"]`)
    if (!el) return
    const r = el.getBoundingClientRect()
    const navH = document.querySelector('nav.fixed')?.getBoundingClientRect().height ?? 0
    if (r.top < 72 || r.top > innerHeight - navH - 120) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.animate([{ boxShadow: '0 0 0 0 rgb(90 96 230 / 0)' }, { boxShadow: '0 0 0 3px rgb(90 96 230 / 0.9)', offset: 0.3 }, { boxShadow: '0 0 0 0 rgb(90 96 230 / 0)' }], { duration: 1100, easing: 'ease-out' })
  }, 30)
}

/**
 * 欢迎横幅：整块只讲当前在看的范围（某个机房 / 全部机房）。
 * 三个数字都是按钮：今天、待处理滚到对应的区；已逾期打开 / 关闭逾期筛选。
 * 手机上只留一行三个按钮。
 */
function Welcome({ dcId, view, setView }: { dcId?: string; view: View; setView: (v: View) => void }) {
  const me = useMe()
  const tasks = useStore((s) => s.tasks)
  const dcs = useStore((s) => s.dcs)
  const n = useNow()
  const scoped = tasks.filter((t) => !dcId || t.dcId === dcId)
  const today = scoped.filter((t) => taskState(t, n) === 'today').length
  const doneToday = scoped.filter((t) => taskState(t, n) === 'doneToday').length
  const open = scoped.filter((t) => taskState(t, n) === 'open').length
  const overdue = scoped.filter((t) => isOverdue(t, n)).length
  const scopeName = dcId ? (dcs.find((d) => d.id === dcId)?.name ?? '') : '全部机房'
  const who = dcId && dcId === me.dcId ? '' : `${scopeName} `
  const line = today ? `${who}今天还有 ${today} 条要做完` : doneToday ? `✓ ${who}今天的 ${doneToday} 条都划掉了` : `${who}今天还没有加入任务`

  const stats = [
    // 先清掉逾期筛选，这样看到的条数和按钮上的数字一致
    { key: 'today', label: '今天还剩', short: '今天', v: today, act: () => (setView({ ...view, overdueOnly: false }), showZone('today')), hint: '看今天的任务' },
    { key: 'open', label: '待处理', short: '待处理', v: open, act: () => (setView({ ...view, overdueOnly: false }), showZone('open')), hint: '看待处理的任务' },
    {
      key: 'overdue',
      label: '已逾期',
      short: '逾期',
      v: overdue,
      pressed: view.overdueOnly,
      act: () => setView({ ...view, overdueOnly: !view.overdueOnly }),
      hint: view.overdueOnly ? '显示全部任务' : '只看逾期的任务',
    },
  ]
  return (
    <section className="hub-banner flex items-center gap-6 rounded-2xl px-1.5 py-1.5 text-white sm:px-7 sm:py-5">
      <div className="hidden min-w-0 flex-1 sm:block">
        <p className="text-[13px] text-white/80">
          {dateFmt.format(n)} · 美中 {fmtCT(n).slice(6)} <span className="mx-1.5 text-white/40">|</span> {scopeName}
        </p>
        <h2 className="mt-1 truncate text-[28px] font-semibold leading-tight">Hello, {me.name.split(' ')[0]}</h2>
        <p className="mt-1 text-[15px] text-white/90">{line}</p>
      </div>
      <div className="flex flex-1 items-center sm:flex-none">
        {stats.map((st, i) => (
          <div key={st.key} className="flex flex-1 items-center sm:flex-none">
            {i > 0 && <span aria-hidden className="hidden h-10 w-px bg-white/25 sm:block" />}
            <button
              onClick={st.act}
              disabled={st.key === 'overdue' && !st.v && !st.pressed}
              aria-pressed={st.pressed}
              title={st.hint}
              className="group flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-sm transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white/80 disabled:hover:bg-transparent aria-pressed:bg-white/20 aria-pressed:ring-1 aria-pressed:ring-white/50 sm:min-w-[140px] sm:flex-col-reverse sm:gap-0.5 sm:px-4 sm:py-2"
            >
              <span className="flex items-center text-white/85 sm:text-[13px]">
                {st.key === 'overdue' && st.v > 0 && <span className="mr-1.5 inline-block size-1.5 rounded-full bg-[#ff8a8a]" />}
                <span className="sm:hidden">{st.short}</span>
                <span className="hidden sm:inline">{st.label}</span>
                <span className="ml-0.5 hidden opacity-60 group-hover:opacity-100 group-disabled:hidden sm:inline">›</span>
              </span>
              <span className="font-semibold tabular-nums sm:text-[30px] sm:leading-tight sm:tracking-tight">{st.v}</span>
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}

/** 当前筛选 / 搜索的文字说明；没有就是 undefined */
const filterLabel = (view: View) => [view.overdueOnly && '「已逾期」', view.q && `「${view.q}」`].filter(Boolean).join('和') || undefined

/** 列表上方一行：标题 + 生效中的筛选（一直看得见，可清除）+ 搜索 */
function Toolbar({ title, scopeName, view, setView }: { title: string; scopeName: string; view: View; setView: (v: View) => void }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2">
      <h2 className="mr-1 text-lg font-semibold text-fg sm:text-xl">{title}</h2>
      {view.overdueOnly && (
        <button onClick={() => setView({ ...view, overdueOnly: false })} aria-label="清除逾期筛选" className="inline-flex min-h-9 items-center gap-1 rounded-full bg-brand-600 px-3 text-sm text-white hover:bg-brand-700">
          只看已逾期 · 清除 <X className="size-3.5" />
        </button>
      )}
      <SearchBox value={view.q} onChange={(q) => setView({ ...view, q })} label={`在 ${scopeName} 中搜索`} className="min-w-40 flex-1 sm:ml-auto sm:max-w-80" />
    </div>
  )
}

/** 看板页顶部：机房切换（电脑）+ 欢迎横幅 + 标题行 */
function BoardTop({ dcId, onAddDc, title, view, setView }: { dcId?: string; onAddDc?: () => void; title: string; view: View; setView: (v: View) => void }) {
  const scopeName = useStore((s) => (dcId ? (s.dcs.find((d) => d.id === dcId)?.name ?? '') : '全部机房'))
  return (
    <>
      <DcSwitch value={dcId ?? 'all'} onAddDc={onAddDc} />
      <Welcome dcId={dcId} view={view} setView={setView} />
      <Toolbar title={title} scopeName={scopeName} view={view} setView={setView} />
    </>
  )
}

/** 筛选 / 搜索后某个区空了：说清楚是筛掉了，不是没有任务 */
function FilteredEmpty({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 border-t border-line-soft px-4 py-2 text-[13px] text-fg-2">
      没有符合{label}的任务
      <button onClick={onClear} className="min-h-9 font-semibold text-brand-600 hover:underline">
        清除筛选
      </button>
    </p>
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
function TodayBox({ dcId, today, done, onOpen, filter, onClear, className = '' }: { dcId: string; today: Task[]; done: Task[]; onOpen: (id: number) => void; filter?: string; onClear: () => void; className?: string }) {
  const me = useMe()
  const works = canWork(me, { dcId } as Task)
  const [showDone, setShowDone] = useState(() => matchMedia('(min-width: 1024px)').matches)
  const flash = useMotion((s) => done.some((t) => s.arrived.includes(t.id)))
  return (
    <section data-zone="today" className={`min-w-0 scroll-mt-24 overflow-hidden rounded-xl bg-brand-50 ring-1 ring-brand-100 ${className}`}>
      <h2 className="flex h-11 items-center gap-1.5 px-4 text-[15px] font-semibold text-brand-700">
        今天
        {(today.length > 0 || done.length > 0) && <span className="font-normal">· 还剩 {today.length}</span>}
        {/* 空的时候说明写在标题同一行，手机上省一行 */}
        {today.length === 0 && done.length === 0 && !filter && (
          <span className="truncate text-[13px] font-normal text-fg-2">· {works ? '从待处理里点「＋ 今天做」' : '还没有人加入任务'}</span>
        )}
      </h2>
      {today.length > 0 && (
        <div className="divide-y divide-brand-100 border-t border-brand-100">
          {today.map((t) => (
            <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} />
          ))}
        </div>
      )}
      {today.length === 0 && done.length === 0 && filter && <FilteredEmpty label={filter} onClear={onClear} />}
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
function PendingBox({ open, onOpen, filter, onClear, className = '' }: { open: Task[]; onOpen: (id: number) => void; filter?: string; onClear: () => void; className?: string }) {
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
    <section data-zone="open" className={`min-w-0 scroll-mt-24 overflow-hidden rounded-xl bg-white shadow-card ${className}`}>
      <h2 className="flex h-11 items-center gap-1.5 border-b border-line-soft px-4 text-[15px] font-semibold text-fg">
        待处理 <span className="font-normal text-fg-2">{open.length}</span>
      </h2>
      {carried.length > 0 && (
        <>
          <div className="flex items-center gap-2 pt-1 pl-3">
            <h3 className="flex items-center gap-1.5 text-[13px] text-amber-700"><span className="inline-block size-1.5 rounded-full bg-amber-500" />昨天没做完 {carried.length}</h3>
            {canWork(me, carried[0]) && (
              <button onClick={pickAll} className="ml-auto flex min-h-11 items-center gap-1 px-3 text-[13px] text-brand-600 hover:underline">
                <Plus className="size-4" />
                全部加入今天
              </button>
            )}
          </div>
          {list(carried)}
          {others.length > 0 && <h3 className="border-t border-line-soft px-3 pt-2.5 pb-1 text-[13px] text-fg-2">其他 {others.length}</h3>}
        </>
      )}
      {list(others)}
      {open.length === 0 && (filter ? <FilteredEmpty label={filter} onClear={onClear} /> : <p className="px-4 py-4 text-[13px] text-fg-2">没有待处理的任务</p>)}
    </section>
  )
}

/* ---------- 单个数据中心：左待处理、右今天（手机上今天在前） ---------- */

export function DcBoard({ dcId, onOpen, onAddDc }: { dcId: string; onOpen: (id: number) => void; onAddDc?: () => void }) {
  const dc = useStore((s) => s.dcs.find((d) => d.id === dcId))
  const { view, setView, match } = useView()
  const g = useGrouped(dcId, match)
  const filter = filterLabel(view)
  const clear = () => setView({ overdueOnly: false, q: '' })
  if (!dc) return <p className="text-sm text-fg-2">找不到这个数据中心。<a className="text-link-600 underline" href="#/">回到全部机房</a></p>
  return (
    <div className="space-y-3 sm:space-y-4">
      <BoardTop dcId={dcId} onAddDc={onAddDc} title={`${dc.name} 任务`} view={view} setView={setView} />
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:items-start">
        <PendingBox open={g.open} onOpen={onOpen} filter={filter} onClear={clear} className="order-2 lg:order-1" />
        <TodayBox dcId={dcId} today={g.today} done={g.done} onOpen={onOpen} filter={filter} onClear={clear} className="order-1 lg:sticky lg:top-20 lg:order-2" />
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
          <DcBlock key={dc.id} dc={dc} match={match} onOpen={onOpen} filter={filterLabel(view)} onClear={() => setView({ overdueOnly: false, q: '' })} />
        ))}
      </div>
    </div>
  )
}

function DcBlock({ dc, match, onOpen, filter, onClear }: { dc: DataCenter; match: (t: Task, n: number) => boolean; onOpen: (id: number) => void; filter?: string; onClear: () => void }) {
  const g = useGrouped(dc.id, match)
  return (
    <section className="space-y-2">
      <header className="flex items-center gap-2 px-1">
        <h2 className="text-base font-semibold text-fg">{dc.name}</h2>
        <span className="text-[13px] text-fg-2">{dc.code}</span>
        <a href={href({ page: 'dc', id: dc.id })} className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-[13px] text-brand-600 hover:bg-brand-50">
          只看 {dc.name} <ArrowRight className="size-4" />
        </a>
      </header>
      <TodayBox dcId={dc.id} today={g.today} done={g.done} onOpen={onOpen} filter={filter} onClear={onClear} />
      <PendingBox open={g.open} onOpen={onOpen} filter={filter} onClear={onClear} />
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
  const [q, setQ] = useState('')
  const search = useSearch(q)
  const archived = tasks.filter((t) => taskState(t, n) === 'archived' && search(t))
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
        <span className="text-[13px] text-fg-2 max-sm:hidden">每天美中 03:00 把前一天划掉的任务移到这里</span>
        <SearchBox value={q} onChange={setQ} label="在已完成中搜索" className="min-w-40 flex-1 sm:ml-auto sm:max-w-80" />
      </div>
      <ChipTabs
        items={[{ id: 'all', label: '全部', count: archived.length }, ...dcs.map((d) => ({ id: d.id, label: d.name, count: archived.filter((t) => t.dcId === d.id).length }))]}
        value={dc}
        onChange={setDc}
      />
      {list.length === 0 &&
        (q ? (
          <div className="rounded-xl bg-white shadow-card"><FilteredEmpty label={`「${q}」`} onClear={() => setQ('')} /></div>
        ) : (
          <p className="rounded-xl bg-white p-8 text-center text-sm text-fg-2 shadow-card">还没有归档的任务</p>
        ))}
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
  const [q, setQ] = useState('')
  const search = useSearch(q)
  const all = tasks.filter((t) => t.creatorId === me.id)
  const mine = all.filter(search)
  const active = mine.filter((t) => t.doneAt === null).sort((a, b) => b.createdAt - a.createdAt)
  const finished = mine.filter((t) => t.doneAt !== null).sort((a, b) => b.doneAt! - a.doneAt!)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:min-h-11">
        <PageTitle>我发的</PageTitle>
        <span className="text-[13px] text-fg-2 max-sm:hidden">你发布的任务有没有人领、做到哪一步，都在这里，不用再私聊问</span>
        {all.length > 0 && <SearchBox value={q} onChange={setQ} label="在我发的任务中搜索" className="min-w-40 flex-1 sm:ml-auto sm:max-w-80" />}
      </div>
      {all.length > 0 && mine.length === 0 && (
        <div className="rounded-xl bg-white shadow-card"><FilteredEmpty label={`「${q}」`} onClear={() => setQ('')} /></div>
      )}
      {all.length === 0 && (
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
