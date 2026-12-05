import { ArrowRight, ChevronDown, Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { TIME_ZONE, cycleOf, fmtCT, fromZoneInput } from '../domain/cycle'
import { planText, reportText } from '../domain/dailyPost'
import { TASK_TYPES, byPriority, canWork, carriedOver, isOverdue, taskState } from '../domain/task'
import type { DataCenter, Task, TaskState } from '../domain/types'
import { API, useMe, useNow, useStore } from '../store'
import { href, toast, useMotion } from '../ui'
import { ChipTabs, Dialog, OField, OSelect, btn, oInput } from './bits'
import { TaskCard } from './TaskCard'

/* ---------- Search & filters ---------- */

/** Advanced filter fields, same set as the company Task List */
interface Adv {
  id: string
  subject: string
  comment: string
  type: string
  subType: string
  status: '' | TaskState
  dc: string
  assignee: string
  creator: string
  from: string
  to: string
}
const NO_ADV: Adv = { id: '', subject: '', comment: '', type: '', subType: '', status: '', dc: '', assignee: '', creator: '', from: '', to: '' }
const advCount = (a: Adv) => Object.values(a).filter(Boolean).length
const UNASSIGNED = '__none'
const DAY = 86_400_000

const STATUS_TEXT: Record<TaskState, string> = { open: 'Pending', today: 'Today', doneToday: 'Done today', archived: 'Closed' }

interface View {
  overdueOnly: boolean
  q: string
  adv: Adv
}
const NO_VIEW: View = { overdueOnly: false, q: '', adv: NO_ADV }

/**
 * Quick search covers: ID, subject, target, description, comments, and people
 * (poster / assignee / who picked it / who crossed it off).
 * Space-separated words must all match; "#12088" matches the ID.
 */
function useSearch(q: string, adv: Adv = NO_ADV) {
  const users = useStore((s) => s.users)
  const n = useNow()
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.replace(/^#/, ''))
  const nm = (id: string | null) => users.find((u) => u.id === id)?.name ?? ''
  const has = (text: string, v: string) => text.toLowerCase().includes(v.trim().toLowerCase())
  return (t: Task) => {
    if (words.length) {
      const hay = [t.id, t.title, t.target, t.description, ...t.notes.map((x) => x.text), nm(t.creatorId), nm(t.assigneeId), nm(t.pickedBy), nm(t.doneBy)].join(' ').toLowerCase()
      if (!words.every((w) => hay.includes(w))) return false
    }
    const a = adv
    if (a.id && !String(t.id).includes(a.id.trim().replace(/^#/, ''))) return false
    if (a.subject && !has(t.title, a.subject)) return false
    if (a.comment && !has([t.description, ...t.notes.map((x) => x.text)].join(' '), a.comment)) return false
    if (a.type && t.type !== a.type) return false
    if (a.subType && t.subType !== a.subType) return false
    if (a.status && taskState(t, n) !== a.status) return false
    if (a.dc && t.dcId !== a.dc) return false
    if (a.assignee && (a.assignee === UNASSIGNED ? t.assigneeId !== null : t.assigneeId !== a.assignee)) return false
    if (a.creator && t.creatorId !== a.creator) return false
    if (a.from && t.createdAt < fromZoneInput(`${a.from}T00:00`, TIME_ZONE)) return false
    if (a.to && t.createdAt >= fromZoneInput(`${a.to}T00:00`, TIME_ZONE) + DAY) return false
    return true
  }
}

function useView() {
  const [view, setView] = useState<View>(NO_VIEW)
  const search = useSearch(view.q, view.adv)
  const match = (t: Task, n: number) => (!view.overdueOnly || isOverdue(t, n)) && search(t)
  return { view, setView, match }
}

/** What is currently narrowing the list, in words; undefined when nothing is */
const filterLabel = (view: View) => {
  const c = advCount(view.adv)
  return [view.overdueOnly && 'Overdue', view.q && `"${view.q}"`, c && `${c} filter${c > 1 ? 's' : ''}`].filter(Boolean).join(' + ') || undefined
}

/** Always-visible quick search; a clear button appears once there is text */
function SearchBox({ value, onChange, label, className = '' }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return (
    <label className={`relative block ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-3 size-4 text-fg-2" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && value && onChange('')}
        aria-label={label}
        placeholder={matchMedia('(min-width: 640px)').matches ? 'Search ID, subject, comment, name' : 'Search tasks'}
        className="h-10 w-full rounded-full border border-line bg-white pl-9 pr-10 text-sm outline-none placeholder:text-fg-3 focus:border-brand-600 focus:ring-1 focus:ring-brand-600"
      />
      {value && (
        <button onClick={() => onChange('')} aria-label="Clear search" className="absolute right-0 top-0 flex size-10 items-center justify-center rounded-full text-fg-2 hover:text-fg">
          <X className="size-4" />
        </button>
      )}
    </label>
  )
}

/**
 * Quick search + Filter button. The filter panel starts collapsed (like the company Task List);
 * opened, it shows one field per column. Results update as you type.
 * Put inside a flex-wrap row: the panel takes a full line below.
 */
/** board: the board only lists Pending / Today / Done today — Closed tasks live on the Closed page, so that status isn't offered */
function FilterBar({ q, setQ, adv, setAdv, label, hide = [], board }: { q: string; setQ: (v: string) => void; adv: Adv; setAdv: (a: Adv) => void; label: string; hide?: ('status' | 'dc')[]; board?: boolean }) {
  const [open, setOpen] = useState(false)
  const users = useStore((s) => s.users)
  const dcs = useStore((s) => s.dcs)
  const count = advCount(adv)
  const set = <K extends keyof Adv>(k: K) => (v: Adv[K]) => setAdv({ ...adv, [k]: v, ...(k === 'type' ? { subType: '' } : {}) })
  const subTypes = adv.type ? TASK_TYPES[adv.type] : [...new Set(Object.values(TASK_TYPES).flat())]
  const text = (k: 'id' | 'subject' | 'comment', lbl: string, numeric?: boolean) => (
    <OField label={lbl}>
      <input value={adv[k]} onChange={(e) => set(k)(e.target.value)} inputMode={numeric ? 'numeric' : undefined} className={oInput} />
    </OField>
  )
  return (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:ml-auto sm:w-[26rem] sm:flex-none">
        <SearchBox value={q} onChange={setQ} label={label} className="min-w-0 flex-1" />
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={count ? `Filter, ${count} applied` : 'Filter'}
          className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors ${
            count || open ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-white text-fg ring-1 ring-line hover:bg-brand-50'
          }`}
        >
          <SlidersHorizontal className="size-4" />
          <span className="max-sm:sr-only">Filter</span>
          {count > 0 && <span className="rounded-full bg-white/25 px-1.5 text-xs tabular-nums">{count}</span>}
        </button>
      </div>
      {open && (
        <div className="basis-full rounded-xl bg-white p-3 ring-1 ring-line sm:p-4">
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 lg:grid-cols-3">
            {text('id', 'Task ID', true)}
            {text('subject', 'Subject')}
            {text('comment', 'Comment')}
            <OField label="Type">
              <OSelect value={adv.type} onChange={set('type')}>
                <option value="">Any</option>
                {Object.keys(TASK_TYPES).map((x) => <option key={x}>{x}</option>)}
              </OSelect>
            </OField>
            <OField label="SubType">
              <OSelect value={adv.subType} onChange={set('subType')}>
                <option value="">Any</option>
                {subTypes.map((x) => <option key={x}>{x}</option>)}
              </OSelect>
            </OField>
            {!hide.includes('status') && (
              <OField label="Status">
                <OSelect value={adv.status} onChange={(v) => set('status')(v as Adv['status'])}>
                  <option value="">Any</option>
                  {(Object.keys(STATUS_TEXT) as TaskState[]).filter((k) => !board || k !== 'archived').map((k) => <option key={k} value={k}>{STATUS_TEXT[k]}</option>)}
                </OSelect>
              </OField>
            )}
            {!hide.includes('dc') && (
              <OField label="Data Center">
                <OSelect value={adv.dc} onChange={set('dc')}>
                  <option value="">Any</option>
                  {dcs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </OSelect>
              </OField>
            )}
            <OField label="Assignee">
              <OSelect value={adv.assignee} onChange={set('assignee')}>
                <option value="">Any</option>
                <option value={UNASSIGNED}>Unassigned (whole DC)</option>
                {users.filter((u) => u.role === 'tech').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </OSelect>
            </OField>
            <OField label="Created By">
              <OSelect value={adv.creator} onChange={set('creator')}>
                <option value="">Anyone</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </OSelect>
            </OField>
            <OField label="Created From">
              <input type="date" value={adv.from} max={adv.to || undefined} onChange={(e) => set('from')(e.target.value)} className={oInput} />
            </OField>
            <OField label="Created To">
              <input type="date" value={adv.to} min={adv.from || undefined} onChange={(e) => set('to')(e.target.value)} className={oInput} />
            </OField>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-fg-2">{count ? `${count} filter${count > 1 ? 's' : ''} applied · results update as you type` : 'Results update as you type'}</span>
            <button onClick={() => setAdv(NO_ADV)} disabled={!count} className={`${btn.outline} ml-auto`}>
              Clear
            </button>
            <button onClick={() => setOpen(false)} className={btn.primary}>
              Done
            </button>
          </div>
        </div>
      )}
    </>
  )
}

/** Page title on desktop; on phones the title lives in the top bar */
function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <h1 className="hidden text-xl font-semibold text-fg sm:block">{children}</h1>
      {sub && <span className="hidden text-[13px] text-fg-2 sm:inline">{sub}</span>}
    </>
  )
}

/** Data center switch: segmented control like the company Hub. Hidden on phones (bottom nav + "Open X" instead) */
function DcSwitch({ value, onAddDc }: { value: string; onAddDc?: () => void }) {
  const dcs = useStore((s) => s.dcs)
  const me = useMe()
  const items = [{ id: 'all', label: 'All DCs', to: href({ page: 'overview' }) }, ...dcs.map((d) => ({ id: d.id, label: d.name, to: href({ page: 'dc', id: d.id }) }))]
  return (
    <nav aria-label="Switch data center" className="hidden justify-end sm:flex">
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
            {it.id === me.dcId && <span className={`text-xs ${value === it.id ? 'text-white/80' : 'text-fg-2'}`}>Mine</span>}
          </a>
        ))}
        {onAddDc && (
          <button onClick={onAddDc} aria-label="Add data center" title="Add data center" className="flex min-h-11 items-center border-l border-line px-3.5 text-fg-2 hover:bg-brand-50 hover:text-brand-600">
            <Plus className="size-4" />
          </button>
        )}
      </div>
    </nav>
  )
}

const dateFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric' })

/**
 * Take the user to the first "Today" or "Pending" zone: scroll if it is not fully visible,
 * then flash its border to say "here". Flashes even when already visible, so a click always answers.
 */
function showZone(zone: 'today' | 'open') {
  // wait for the render that clears the filter before measuring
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
 * Welcome banner, scoped to what is being viewed (one DC / all DCs).
 * The three numbers are buttons: Today and Pending scroll to their zone; Overdue toggles the overdue filter.
 * Phones get a single row of three buttons.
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
  const scopeName = dcId ? (dcs.find((d) => d.id === dcId)?.name ?? '') : 'All DCs'
  const who = dcId && dcId === me.dcId ? '' : `${scopeName}: `
  const plural = (k: number) => `${k} task${k > 1 ? 's' : ''}`
  const line = today ? `${who}${plural(today)} left to finish today` : doneToday ? `✓ ${who}all ${plural(doneToday)} done today` : `${who}nothing picked for today yet`

  const clearOverdue = { ...view, overdueOnly: false }
  const stats = [
    // clear the overdue filter first so the list matches the number on the button
    { key: 'today', label: 'Left today', short: 'Today', v: today, act: () => (setView(clearOverdue), showZone('today')), hint: "Show today's tasks" },
    { key: 'open', label: 'Pending', short: 'Pending', v: open, act: () => (setView(clearOverdue), showZone('open')), hint: 'Show pending tasks' },
    {
      key: 'overdue',
      label: 'Overdue',
      short: 'Overdue',
      v: overdue,
      pressed: view.overdueOnly,
      act: () => setView({ ...view, overdueOnly: !view.overdueOnly }),
      hint: view.overdueOnly ? 'Show all tasks' : 'Show overdue tasks only',
    },
  ]
  return (
    <section className="hub-banner flex items-center gap-6 rounded-2xl px-1.5 py-1.5 text-white sm:px-7 sm:py-5">
      <div className="hidden min-w-0 flex-1 sm:block">
        <p className="text-[13px] text-white/80">
          {dateFmt.format(n)} · {fmtCT(n).slice(6)} CT <span className="mx-1.5 text-white/40">|</span> {scopeName}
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

/** Row above the lists: title + active overdue filter (always visible, clearable) + search & filter */
function Toolbar({ title, scopeName, view, setView, single }: { title: string; scopeName: string; view: View; setView: (v: View) => void; single: boolean }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2">
      <h2 className="mr-1 text-lg font-semibold text-fg sm:text-xl">{title}</h2>
      {view.overdueOnly && (
        <button onClick={() => setView({ ...view, overdueOnly: false })} aria-label="Clear overdue filter" className="inline-flex min-h-9 items-center gap-1 rounded-full bg-brand-600 px-3 text-sm text-white hover:bg-brand-700">
          Overdue only · Clear <X className="size-3.5" />
        </button>
      )}
      <FilterBar q={view.q} setQ={(q) => setView({ ...view, q })} adv={view.adv} setAdv={(adv) => setView({ ...view, adv })} label={`Search ${scopeName}`} hide={single ? ['dc'] : []} board />
    </div>
  )
}

/** Board header: DC switch (desktop) + welcome banner + toolbar */
function BoardTop({ dcId, onAddDc, title, view, setView }: { dcId?: string; onAddDc?: () => void; title: string; view: View; setView: (v: View) => void }) {
  const scopeName = useStore((s) => (dcId ? (s.dcs.find((d) => d.id === dcId)?.name ?? '') : 'All DCs'))
  return (
    <>
      <DcSwitch value={dcId ?? 'all'} onAddDc={onAddDc} />
      <Welcome dcId={dcId} view={view} setView={setView} />
      <Toolbar title={title} scopeName={scopeName} view={view} setView={setView} single={!!dcId} />
    </>
  )
}

/** A zone emptied by search / filters: say it was filtered out, not that there are no tasks */
function FilteredEmpty({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 border-t border-line-soft px-4 py-2 text-[13px] text-fg-2">
      No tasks match {label}
      <button onClick={onClear} className="min-h-9 font-semibold text-brand-600 hover:underline">
        Clear filters
      </button>
    </p>
  )
}

/* ---------- Grouping ---------- */

function useGrouped(dcId: string, match: (t: Task, n: number) => boolean) {
  const tasks = useStore((s) => s.tasks)
  const ghosts = useMotion((s) => s.ghosts)
  const n = useNow()
  const g = { today: [] as Task[], open: [] as Task[], done: [] as Task[] }
  for (const t of tasks) {
    if (t.dcId !== dcId || !match(t, n)) continue
    // a row that just moved stays in its old zone for a moment before leaving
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

/** Today: light purple zone. Unfinished rows on top; crossed-off ones fold into "Crossed off N" */
function TodayBox({ dcId, today, done, onOpen, filter, onClear, className = '' }: { dcId: string; today: Task[]; done: Task[]; onOpen: (id: number) => void; filter?: string; onClear: () => void; className?: string }) {
  const me = useMe()
  const works = canWork(me, { dcId } as Task)
  const [showDone, setShowDone] = useState(() => matchMedia('(min-width: 1024px)').matches)
  const flash = useMotion((s) => done.some((t) => s.arrived.includes(t.id)))
  return (
    <section data-zone="today" className={`min-w-0 scroll-mt-24 overflow-hidden rounded-xl bg-brand-50 ring-1 ring-brand-100 ${className}`}>
      <h2 className="flex h-11 items-center gap-1.5 px-4 text-[15px] font-semibold text-brand-700">
        Today
        {(today.length > 0 || done.length > 0) && <span className="font-normal">· {today.length} left</span>}
        {/* when empty, the hint shares the title line to save a row on phones */}
        {today.length === 0 && done.length === 0 && !filter && (
          <span className="truncate text-[13px] font-normal text-fg-2">· {works ? 'Tap “+ Today” on a pending task' : 'Nobody has picked a task yet'}</span>
        )}
        {(today.length > 0 || done.length > 0) && <DailyPost dcId={dcId} />}
      </h2>
      {today.length > 0 && (
        <div className="divide-y divide-brand-100 border-t border-brand-100">
          {today.map((t) => (
            <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} />
          ))}
        </div>
      )}
      {today.length === 0 && done.length === 0 && filter && <FilteredEmpty label={filter} onClear={onClear} />}
      {today.length === 0 && done.length > 0 && <p className="border-t border-brand-100 px-4 py-3 text-sm text-brand-700">Everything for today is done</p>}
      {done.length > 0 && (
        <div className="border-t border-brand-100">
          <button
            // 刚划掉的那行会挪到这里：落进来的这一下点击不算，免得把整组收起来
            onClick={() => !flash && setShowDone((v) => !v)}
            aria-expanded={showDone}
            className={`flex min-h-11 w-full items-center gap-1 px-3 text-[13px] font-semibold text-fg-2 hover:text-fg ${flash ? 'animate-[arrive_700ms_ease-out]' : ''}`}
          >
            <ChevronDown className={`size-4 transition-transform ${showDone ? '' : '-rotate-90'}`} />
            Crossed off {done.length}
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

/**
 * 「今日安排」和「完成汇报」：按群里原来的格式生成文字。
 * 本机模式（npm run local）由机器人直接发到机房频道；GitHub Pages 演示没有后端，就复制到剪贴板。
 * 用的是没过滤的今天任务，搜索框里的过滤不影响发出去的内容。
 */
function DailyPost({ dcId }: { dcId: string }) {
  const tasks = useStore((s) => s.tasks)
  const dc = useStore((s) => s.dcs.find((d) => d.id === dcId))!
  const n = useNow()
  const [busy, setBusy] = useState<'' | 'plan' | 'report'>('')
  const [preview, setPreview] = useState<{ label: string; count: number; text: string } | null>(null)
  const copy = async () => {
    if (!preview) return
    try {
      await navigator.clipboard.writeText(preview.text)
      toast(`Copied ${preview.label} (${preview.count} tasks) — paste it into the ${dc.name} group`)
      setPreview(null)
    } catch {
      toast("Couldn't copy — select the text and copy it yourself")
    }
  }
  const channel = `#${dc.name.toLowerCase().replace(/\s+/g, '-')}-dc`
  const send = async (kind: 'plan' | 'report') => {
    const label = kind === 'plan' ? "today's plan" : "today's report"
    if (!API) {
      const list = tasks.filter((t) => t.dcId === dcId && ['today', 'doneToday'].includes(taskState(t, n)))
      // 先给人看要发的内容，再由他点 Copy
      setPreview({ label, count: list.length, text: (kind === 'plan' ? planText : reportText)(dc, cycleOf(n), list, n) })
      return
    }
    setBusy(kind)
    try {
      const r = await fetch(`${API}/api/post`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dcId, kind }) }).then((x) => x.json())
      if (!r.ok) toast(`Not posted — ${r.error}`)
      else
        // 发错了（点错机房、还没写完结果）可以撤回：机器人删掉刚发的那几条
        toast(`Posted ${label} to ${r.channel}: ${kind === 'plan' ? `${r.count} tasks` : `${r.done} of ${r.count} done`}`, async () => {
          const u = await fetch(`${API}/api/post/undo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channel: r.channel }) })
            .then((x) => x.json())
            .catch(() => ({ error: "the Task Board server isn't running" }))
          toast(u.ok ? `Removed ${label} from ${r.channel}` : `Couldn't remove it — ${u.error}`)
        })
    } catch {
      toast("Not posted — the Task Board server isn't running (npm run local)")
    } finally {
      setBusy('')
    }
  }
  const b = 'rounded-md px-2 py-1 text-[13px] font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-50'
  return (
    <span className="ml-auto flex shrink-0 items-center gap-0.5">
      {/* 写清去哪儿：本机模式发到频道，演示站复制到剪贴板 */}
      <span className="mr-0.5 text-[13px] font-normal text-brand-700">
        {API ? (
          <>
            Post<span className="max-sm:hidden"> to {channel}</span>:
          </>
        ) : (
          <>
            Copy<span className="max-sm:hidden"> for the group</span>:
          </>
        )}
      </span>
      <button className={b} disabled={!!busy} onClick={() => send('plan')} title={API ? `Post today's ${dc.name} plan to ${channel} in Rocket.Chat` : `Copy today's ${dc.name} plan to paste into the group`}>
        {busy === 'plan' ? 'Posting…' : 'Plan'}
      </button>
      <button className={b} disabled={!!busy} onClick={() => send('report')} title={API ? `Post what was done today to ${channel} in Rocket.Chat` : `Copy what was done today to paste into the group`}>
        {busy === 'report' ? 'Posting…' : 'Report'}
      </button>
      {preview && (
        <Dialog
          title={<span className="text-base">{preview.label[0].toUpperCase() + preview.label.slice(1)} · {dc.name}</span>}
          onClose={() => setPreview(null)}
          footer={
            <div className="ml-auto flex gap-1">
              <button onClick={() => setPreview(null)} className={btn.text}>Close</button>
              <button onClick={copy} className={btn.primary}>Copy to paste in the group</button>
            </div>
          }
        >
          <pre className="whitespace-pre-wrap p-5 font-sans text-[14px] font-normal leading-relaxed text-fg select-all">{preview.text}</pre>
        </Dialog>
      )}
    </span>
  )
}

/** Pending: white list. Tasks picked yesterday but not finished are grouped under one sub-heading */
function PendingBox({ open, onOpen, filter, onClear, className = '' }: { open: Task[]; onOpen: (id: number) => void; filter?: string; onClear: () => void; className?: string }) {
  const n = useNow()
  const ghosts = useMotion((s) => s.ghosts)
  const carried = open.filter((t) => (ghosts[t.id] ? ghosts[t.id].carried : carriedOver(t, n)))
  const others = open.filter((t) => !carried.includes(t))
  const me = useMe()
  const togglePick = useStore((s) => s.togglePick)
  const restorePick = useStore((s) => s.restorePick)
  /** Put all carried-over tasks back into Today at once; clicks in the next 400ms are ignored so they don't land on rows moving up */
  const pickAll = () => {
    const before = carried.map((t) => ({ ...t }))
    const ids = before.map((t) => t.id)
    useMotion.setState({ last: Date.now() })
    ids.forEach(togglePick)
    toast(`Added ${ids.length} carried-over task${ids.length > 1 ? 's' : ''} to Today`, () => before.forEach((t) => restorePick(t.id, t.pickedCycle, t.pickedBy)))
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
        Pending <span className="font-normal text-fg-2">{open.length}</span>
      </h2>
      {carried.length > 0 && (
        <>
          <div className="flex items-center gap-2 pt-1 pl-3">
            <h3 className="flex items-center gap-1.5 text-[13px] text-amber-700"><span className="inline-block size-1.5 rounded-full bg-amber-500" />Carried over from yesterday {carried.length}</h3>
            {canWork(me, carried[0]) && (
              <button onClick={pickAll} className="ml-auto flex min-h-11 items-center gap-1 px-3 text-[13px] text-brand-600 hover:underline">
                <Plus className="size-4" />
                Add all to Today
              </button>
            )}
          </div>
          {list(carried)}
          {others.length > 0 && <h3 className="border-t border-line-soft px-3 pt-2.5 pb-1 text-[13px] text-fg-2">Others {others.length}</h3>}
        </>
      )}
      {list(others)}
      {open.length === 0 && (filter ? <FilteredEmpty label={filter} onClear={onClear} /> : <p className="px-4 py-4 text-[13px] text-fg-2">No pending tasks</p>)}
    </section>
  )
}

/* ---------- One data center: Pending left, Today right (Today first on phones) ---------- */

export function DcBoard({ dcId, onOpen, onAddDc }: { dcId: string; onOpen: (id: number) => void; onAddDc?: () => void }) {
  const dc = useStore((s) => s.dcs.find((d) => d.id === dcId))
  const { view, setView, match } = useView()
  const g = useGrouped(dcId, match)
  const filter = filterLabel(view)
  const clear = () => setView(NO_VIEW)
  if (!dc) return <p className="text-sm text-fg-2">This data center doesn't exist. <a className="text-link-600 underline" href="#/">Back to All DCs</a></p>
  return (
    <div className="space-y-3 sm:space-y-4">
      <BoardTop dcId={dcId} onAddDc={onAddDc} title={`${dc.name} Tasks`} view={view} setView={setView} />
      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:items-start">
        <PendingBox open={g.open} onOpen={onOpen} filter={filter} onClear={clear} className="order-2 lg:order-1" />
        <TodayBox dcId={dcId} today={g.today} done={g.done} onOpen={onOpen} filter={filter} onClear={clear} className="order-1 lg:sticky lg:top-20 lg:order-2" />
      </div>
    </div>
  )
}

/* ---------- All DCs: one group per data center; each group can be collapsed ---------- */

export function Overview({ onOpen, onAddDc }: { onOpen: (id: number) => void; onAddDc?: () => void }) {
  const dcs = useStore((s) => s.dcs)
  const { view, setView, match } = useView()
  return (
    <div className="space-y-3 sm:space-y-4">
      <BoardTop onAddDc={onAddDc} title="All Tasks" view={view} setView={setView} />
      <div className={`grid grid-cols-1 items-start gap-x-6 gap-y-3 sm:gap-y-5 [&>*]:min-w-0 ${dcs.length >= 3 ? 'lg:grid-cols-2 2xl:grid-cols-3' : 'lg:grid-cols-2'}`}>
        {dcs.map((dc) => (
          <DcBlock key={dc.id} dc={dc} match={match} onOpen={onOpen} filter={filterLabel(view)} onClear={() => setView(NO_VIEW)} />
        ))}
      </div>
    </div>
  )
}

function DcBlock({ dc, match, onOpen, filter, onClear }: { dc: DataCenter; match: (t: Task, n: number) => boolean; onOpen: (id: number) => void; filter?: string; onClear: () => void }) {
  const g = useGrouped(dc.id, match)
  // collapsed: only the header row stays, with counts, so the next DC is one scroll away
  const [folded, setFolded] = useState(false)
  return (
    <section className="space-y-2">
      <header className="flex items-center gap-1 px-1">
        <button
          onClick={() => setFolded(!folded)}
          aria-expanded={!folded}
          aria-label={`${folded ? 'Expand' : 'Collapse'} ${dc.name}`}
          className="-ml-2 flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg px-2 text-left hover:bg-brand-50"
        >
          <ChevronDown className={`size-5 shrink-0 text-fg-2 transition-transform ${folded ? '-rotate-90' : ''}`} />
          <h2 className="text-base font-semibold text-fg">{dc.name}</h2>
          <span className="text-[13px] text-fg-2">{dc.code}</span>
          {folded && (
            <span className="truncate text-[13px] text-fg-2">
              · {g.today.length} today · {g.open.length} pending
            </span>
          )}
        </button>
        <a href={href({ page: 'dc', id: dc.id })} className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-[13px] text-brand-600 hover:bg-brand-50">
          Open {dc.name} <ArrowRight className="size-4" />
        </a>
      </header>
      {!folded && (
        <>
          <TodayBox dcId={dc.id} today={g.today} done={g.done} onOpen={onOpen} filter={filter} onClear={onClear} />
          <PendingBox open={g.open} onOpen={onOpen} filter={filter} onClear={onClear} />
        </>
      )}
    </section>
  )
}

/* ---------- Closed ---------- */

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

const dayFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric' })

export function DonePage({ onOpen }: { onOpen: (id: number) => void }) {
  const tasks = useStore((s) => s.tasks)
  const dcs = useStore((s) => s.dcs)
  const n = useNow()
  const [dc, setDc] = useState<string>('all')
  const [q, setQ] = useState('')
  const [adv, setAdv] = useState(NO_ADV)
  const search = useSearch(q, adv)
  const filtering = !!q || advCount(adv) > 0
  const archived = tasks.filter((t) => taskState(t, n) === 'archived' && search(t))
  const list = archived.filter((t) => dc === 'all' || t.dcId === dc).sort((a, b) => b.doneAt! - a.doneAt!)
  const byDay = new Map<string, Task[]>()
  for (const t of list) {
    const day = dayFmt.format(t.doneAt!)
    byDay.set(day, [...(byDay.get(day) ?? []), t])
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:min-h-11">
        <PageTitle>Closed</PageTitle>
        <span className="text-[13px] text-fg-2 max-sm:hidden">Tasks crossed off each day move here at 3:00 AM CT</span>
        <FilterBar q={q} setQ={setQ} adv={adv} setAdv={setAdv} label="Search closed tasks" hide={['status', 'dc']} />
      </div>
      <ChipTabs
        items={[{ id: 'all', label: 'All', count: archived.length }, ...dcs.map((d) => ({ id: d.id, label: d.name, count: archived.filter((t) => t.dcId === d.id).length }))]}
        value={dc}
        onChange={setDc}
      />
      {list.length === 0 &&
        (filtering ? (
          <div className="rounded-xl bg-white shadow-card"><FilteredEmpty label={filterLabel({ overdueOnly: false, q, adv })!} onClear={() => (setQ(''), setAdv(NO_ADV))} /></div>
        ) : (
          <p className="rounded-xl bg-white p-8 text-center text-sm text-fg-2 shadow-card">No closed tasks yet</p>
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

/* ---------- My Posts: posters check who picked their task up and how far it got ---------- */

export function MinePage({ onOpen, onNew }: { onOpen: (id: number) => void; onNew: () => void }) {
  const me = useMe()
  const tasks = useStore((s) => s.tasks)
  const [q, setQ] = useState('')
  const [adv, setAdv] = useState(NO_ADV)
  const search = useSearch(q, adv)
  const all = tasks.filter((t) => t.creatorId === me.id)
  const mine = all.filter(search)
  const active = mine.filter((t) => t.doneAt === null).sort((a, b) => b.createdAt - a.createdAt)
  const finished = mine.filter((t) => t.doneAt !== null).sort((a, b) => b.doneAt! - a.doneAt!)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:min-h-11">
        <PageTitle>My Posts</PageTitle>
        <span className="text-[13px] text-fg-2 max-sm:hidden">Who picked up your tasks and how far they got — no need to message anyone</span>
        {all.length > 0 && <FilterBar q={q} setQ={setQ} adv={adv} setAdv={setAdv} label="Search my posts" />}
      </div>
      {all.length > 0 && mine.length === 0 && (
        <div className="rounded-xl bg-white shadow-card"><FilteredEmpty label={filterLabel({ overdueOnly: false, q, adv })!} onClear={() => (setQ(''), setAdv(NO_ADV))} /></div>
      )}
      {all.length === 0 && (
        <div className="rounded-xl bg-white p-8 text-center shadow-card">
          <p className="text-sm text-fg-2">You haven't posted any tasks yet</p>
          <button onClick={onNew} className="mt-3 min-h-11 px-3 text-sm font-semibold text-brand-600 hover:underline">
            Post your first task
          </button>
        </div>
      )}
      {active.length > 0 && (
        <ListSection title="Not finished" count={active.length}>
          {active.map((t) => (
            <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} showDc mode="mine" />
          ))}
        </ListSection>
      )}
      {finished.length > 0 && (
        <ListSection title="Crossed off / Closed" count={finished.length}>
          {finished.map((t) => (
            <TaskCard key={t.id} task={t} onOpen={() => onOpen(t.id)} showDc mode="mine" />
          ))}
        </ListSection>
      )}
    </div>
  )
}
