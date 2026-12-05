import { Building2, CheckCircle2, ChevronDown, FastForward, House, LayoutGrid, LogOut, Plus, RotateCcw, Send, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { DcBoard, DonePage, MinePage, Overview } from './components/Boards'
import { Avatar, Dialog, OField, OSelect, btn, oInput } from './components/bits'
import { Login, Logo } from './components/Login'
import { RocketDemo } from './components/RocketDemo'
import { TaskDrawer } from './components/TaskDrawer'
import { TaskForm } from './components/TaskForm'
import { US_ZONES, cycleOf, cycleStart, fmtCT, nextRollover } from './domain/cycle'
import { useMe, useNow, useStore } from './store'
import { href, toast, useRoute, useToast, type Route } from './ui'

export default function App() {
  const loggedIn = useStore((s) => s.currentUserId !== null && s.users.some((u) => u.id === s.currentUserId))
  // #/rc/12084：Rocket.Chat 手机端演示，整屏显示，不带面板的顶栏
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => setHash(location.hash)
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  const rc = hash.match(/^#\/rc\/(\d+)/)
  return (
    <>
      {!loggedIn ? <Login /> : rc ? <RocketDemo key={rc[1]} taskId={Number(rc[1])} /> : <Shell />}
      <ToastView />
    </>
  )
}

type Panel = { kind: 'task'; id: number } | { kind: 'new' } | { kind: 'edit'; id: number } | { kind: 'addDc' } | null

/**
 * 03:00 后第一次打开：页头下方一条横条，说清楚自己机房变了什么。
 * 是状态汇报，不是一闪而过的提示：留着，点"知道了"才关。
 */
function RolloverBanner() {
  const n = useNow()
  const me = useMe()
  const cycle = cycleOf(n)
  const lastSeen = useStore((s) => s.lastSeen[me.id])
  const dcs = useStore((s) => s.dcs)
  const markSeen = useStore((s) => s.markSeen)
  const snapshot = useStore((s) => s.snapshot)
  const summary = useStore((s) => (lastSeen ? s.summaries[lastSeen] : undefined))
  // 没有记录的账号：从今天开始算，不弹
  useEffect(() => {
    if (!lastSeen) markSeen(cycle)
  }, [lastSeen, cycle, markSeen])
  // 刚过 03:00 第一次渲染就把数字定住：之后有人重新加入今天，摘要也不变
  useEffect(() => {
    snapshot(cycleOf(cycleStart(n) - 1))
    if (lastSeen && lastSeen !== cycle) snapshot(lastSeen)
  }, [n, lastSeen, cycle, snapshot])
  if (!lastSeen || lastSeen === cycle || !summary) return null

  const scope = me.dcId ? dcs.filter((d) => d.id === me.dcId) : dcs
  const lines = scope.map((dc) => {
    const { archived, back } = summary[dc.id] ?? { archived: 0, back: 0 }
    return `${dc.name}: ${archived} moved to Closed, ${back} back to Pending`
  })
  return (
    <div role="status" className="mb-3 flex items-center gap-3 rounded-xl bg-brand-50 px-3 py-1.5 text-[13px] text-fg ring-1 ring-brand-100 sm:mb-4 sm:items-start sm:px-4 sm:py-3 sm:text-sm">
      <div className="flex-1">
        <b className="font-semibold">New day (3:00 AM CT): </b>
        {lines.join('; ')}. 
        {me.dcId && <span className="max-sm:hidden">Unfinished tasks are under “Carried over from yesterday” in Pending — add them to Today again.</span>}
      </div>
      <button onClick={() => markSeen(cycle)} className="min-h-11 shrink-0 rounded-lg px-2 font-semibold text-brand-600 hover:bg-brand-100 sm:-my-2.5">
        Got it
      </button>
    </div>
  )
}

function Shell() {
  const route = useRoute()
  const me = useMe()
  const dcs = useStore((s) => s.dcs)
  const logout = useStore((s) => s.logout)
  const n = useNow()
  const [panel, setPanel] = useState<Panel>(null)
  const markOpened = useStore((s) => s.markOpened)
  const open = useCallback(
    (id: number) => {
      setPanel({ kind: 'task', id })
      markOpened(id)
    },
    [markOpened],
  )
  // 弹窗打开时占一条浏览器历史：手机的返回键 / 浏览器后退先关弹窗，不跳页面
  const close = useCallback(() => (history.state?.panel ? history.back() : setPanel(null)), [])
  const hasPanel = panel !== null
  useEffect(() => {
    if (!hasPanel) return
    if (!history.state?.panel) history.pushState({ panel: true }, '')
    const on = () => setPanel(null)
    addEventListener('popstate', on)
    return () => removeEventListener('popstate', on)
  }, [hasPanel])

  // 任务直达链接 #/task/12088（从 Rocket.Chat 点进来）：回到任务所在机房，并打开这个任务
  useEffect(() => {
    const go = () => {
      const m = location.hash.match(/^#\/task\/(\d+)/)
      if (!m) return
      const id = Number(m[1])
      const t = useStore.getState().tasks.find((x) => x.id === id)
      if (!t) {
        location.replace('#/')
        toast(`Task #${id} not found. In this demo, data lives in each person's own browser, so tasks others just posted don't show up here`)
        return
      }
      location.replace(href({ page: 'dc', id: t.dcId }))
      open(id)
    }
    go()
    addEventListener('hashchange', go)
    return () => removeEventListener('hashchange', go)
  }, [open])

  // 机房同事打开时直接进自己的机房
  useEffect(() => {
    if (me.dcId && (location.hash === '' || location.hash === '#/')) location.replace(href({ page: 'dc', id: me.dcId }))
  }, [me.dcId])

  const isActive = (r: Route) => href(r) === href(route)
  const myDc = dcs.find((d) => d.id === me.dcId)
  const routeDc = route.page === 'dc' ? dcs.find((d) => d.id === route.id) : undefined
  const pageTitle = route.page === 'done' ? 'Closed' : route.page === 'mine' ? 'My Posts' : routeDc ? `${routeDc.name} (${routeDc.code})` : 'All DCs'
  const boardRoute: Route = myDc ? { page: 'dc', id: myDc.id } : { page: 'overview' }
  const onBoard = route.page === 'overview' || route.page === 'dc'
  const addDc = me.role === 'admin' ? () => setPanel({ kind: 'addDc' }) : undefined

  /* 电脑顶栏中间的导航：跟公司 Hub 的 Workspace / Live Chat / Ticket 一样 */
  const top: { route: Route; label: string; icon: typeof Building2; active: boolean }[] = [
    { route: boardRoute, label: 'Task Board', icon: LayoutGrid, active: onBoard },
    { route: { page: 'mine' }, label: 'My Posts', icon: Send, active: route.page === 'mine' },
    { route: { page: 'done' }, label: 'Closed', icon: CheckCircle2, active: route.page === 'done' },
  ]

  /* 手机底部导航：格数固定，不随机房数量变化 */
  const bottom: { route: Route; label: string; icon: typeof Building2 }[] = [
    ...(myDc ? [{ route: { page: 'dc', id: myDc.id } as Route, label: 'My DC', icon: House }] : []),
    { route: { page: 'overview' }, label: 'All DCs', icon: LayoutGrid },
    { route: { page: 'mine' }, label: 'My Posts', icon: Send },
    { route: { page: 'done' }, label: 'Closed', icon: CheckCircle2 },
  ]

  return (
    <div className="hub-bg min-h-dvh">
      <header className="hub-bg sticky top-0 z-30 text-white">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-2 px-3 sm:h-16 sm:px-5">
          <a href={href(boardRoute)} className="flex shrink-0 items-center">
            <Logo hideTextOnPhone />
          </a>
          {/* 手机：顶栏直接写当前页面 */}
          <div className="min-w-0 leading-tight sm:hidden">
            <div className="truncate text-[15px] font-semibold">{pageTitle}</div>
            <div className="truncate text-[11px] text-white/75">{fmtCT(n).slice(6)} CT</div>
          </div>
          <DemoBadge />
          <nav aria-label="Main navigation" className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-2 lg:flex">
            {top.map((item) => (
              <a
                key={item.label}
                href={href(item.route)}
                aria-current={item.active ? 'page' : undefined}
                className={`flex h-11 items-center gap-2 rounded-xl px-5 text-base transition-colors ${
                  item.active ? 'bg-white text-brand-600 shadow-sm' : 'text-white hover:bg-white/15'
                }`}
              >
                <item.icon className="size-5" />
                {item.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <button onClick={() => setPanel({ kind: 'new' })} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-white/60 px-2.5 text-sm font-semibold text-white hover:bg-white/15 sm:h-10 sm:gap-1.5 sm:px-3.5">
              <Plus className="size-4" /> New<span className="max-sm:hidden"> Task</span>
            </button>
            <div className="flex items-center gap-2 px-1.5" title={`${me.name} · ${me.dept}`}>
              <Avatar user={me} />
              <span className="hidden text-[15px] md:inline">{me.name}</span>
            </div>
            <button onClick={logout} title="Sign out to switch demo account" aria-label="Sign out" className="rounded-lg p-2 text-white/80 hover:bg-white/15 hover:text-white">
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] sm:px-3 sm:pb-3">
        {/* 大圆角白色面板，浮在蓝紫底色上 */}
        <div className="min-h-[calc(100dvh-3.5rem)] rounded-t-3xl bg-white px-3 pt-4 pb-24 sm:min-h-[calc(100dvh-4.75rem)] sm:rounded-3xl sm:p-6 lg:pb-6">
          <RolloverBanner />
          {route.page === 'overview' && <Overview onOpen={open} onAddDc={addDc} />}
          {route.page === 'dc' && <DcBoard key={route.id} dcId={route.id} onOpen={open} onAddDc={addDc} />}
          {route.page === 'done' && <DonePage onOpen={open} />}
          {route.page === 'mine' && <MinePage onOpen={open} onNew={() => setPanel({ kind: 'new' })} />}
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {bottom.map((item) => {
          const Icon = item.icon
          // 看别的机房时算在「全部机房」下面；当前页是底栏里唯一的紫色
          const active = item.label === 'All DCs' ? route.page === 'overview' || (route.page === 'dc' && route.id !== me.dcId) : isActive(item.route)
          return (
            <a
              key={item.label}
              href={href(item.route)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${active ? 'font-semibold text-brand-600' : 'text-fg-2'}`}
            >
              <Icon className="size-5" />
              {item.label}
            </a>
          )
        })}
      </nav>

      {panel?.kind === 'task' && <TaskDrawer id={panel.id} onClose={close} onEdit={() => setPanel({ kind: 'edit', id: panel.id })} />}
      {panel?.kind === 'new' && <TaskForm defaultDc={route.page === 'dc' ? route.id : me.dcId} onClose={close} onSaved={open} />}
      {panel?.kind === 'edit' && <TaskForm editId={panel.id} onClose={() => open(panel.id)} onSaved={open} />}
      {panel?.kind === 'addDc' && (
        <AddDc
          onClose={close}
          onDone={(id) => {
            // 用新机房的页面替换掉弹窗占的那条历史
            setPanel(null)
            location.replace(href({ page: 'dc', id }))
          }}
        />
      )}
    </div>
  )
}

/** 样板角标：点开是演示控制（快进到 03:00 / 重置） */
function DemoBadge() {
  const n = useNow()
  const fastForward = useStore((s) => s.fastForward)
  const reset = useStore((s) => s.reset)
  const offset = useStore((s) => s.clockOffset)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const on = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    addEventListener('mousedown', on)
    return () => removeEventListener('mousedown', on)
  }, [open])

  return (
    <div ref={ref} className="relative ml-1 sm:ml-3">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        // 看起来要像能点的按钮：上司自己也要找得到"快进到 3:00 AM"
        className={`flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border px-2 py-1 text-[12px] font-semibold ${offset ? 'border-amber-300 bg-amber-300 text-amber-950' : 'border-white/50 bg-white/10 text-white hover:bg-white/20'}`}
      >
        Demo<span className="max-sm:hidden">{offset ? ' · fast-forwarded' : ' controls'}</span>
        <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="z-40 bg-white p-4 text-fg shadow-raised max-sm:fixed max-sm:inset-x-3 max-sm:top-14 sm:absolute sm:left-0 sm:top-9 sm:w-72 rounded-xl">
          <p className="text-sm font-semibold text-neutral-900">Demo controls</p>
          <p className="mt-1 text-[13px] leading-relaxed text-neutral-500">
            Data is saved only in your browser; nobody else sees your changes. Now {fmtCT(n)} CT, next auto-archive {fmtCT(nextRollover(n))} CT.
          </p>
          <div className="mt-3 grid gap-2">
            <button
              onClick={() => {
                fastForward()
                setOpen(false)
              }}
              className={btn.primary}
            >
              <FastForward className="size-4" /> Fast-forward to next 3:00 AM
            </button>
            <button
              onClick={() => {
                reset()
                setOpen(false)
                toast('Demo data restored and clock back to now')
              }}
              className={btn.outline}
            >
              <RotateCcw className="size-4" /> Reset demo data
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function AddDc({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const addDc = useStore((s) => s.addDc)
  const dcs = useStore((s) => s.dcs)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [tz, setTz] = useState('America/Chicago')
  const taken = dcs.some((d) => d.id === code.trim().toLowerCase())
  const ok = name.trim() && /^[A-Za-z]{2,5}$/.test(code.trim()) && !taken
  const save = () => {
    if (!ok) return
    const id = addDc(name.trim(), code.trim(), tz)
    toast(`Added ${name.trim()} and a demo account “${name.trim()} On-call”`)
    onDone(id)
  }
  return (
    <Dialog
      title="Add data center"
      onClose={onClose}
      footer={
        <button onClick={save} disabled={!ok} className={`${btn.primary} ml-auto`}>
          Add and open
        </button>
      }
    >
      <div className="grid gap-5 p-6 sm:grid-cols-2">
        <OField label="Name" required>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. New Jersey" className={oInput} />
        </OField>
        <OField label="Code" required error={taken ? 'This code is already used' : undefined} hint="2–5 letters">
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. NJ" className={oInput} />
        </OField>
        <OField label="Local time zone" hint="Due times are shown to DC staff in this zone" className="sm:col-span-2">
          <OSelect value={tz} onChange={setTz}>
            {Object.entries(US_ZONES).map(([z, abbr]) => (
              <option key={z} value={z}>
                {abbr} · {z}
              </option>
            ))}
          </OSelect>
        </OField>
        <p className="text-sm text-neutral-500 sm:col-span-2">In production, DC staff come from company accounts. The demo creates an on-call account so you can sign in and try it.</p>
      </div>
    </Dialog>
  )
}

function ToastView() {
  const t = useToast((s) => s.toast)
  const clear = useToast((s) => s.clear)
  const dialogOpen = useToast((s) => s.dialogOpen)
  const [result, setResult] = useState('')
  /** 正在写结果时不自动消失 */
  const [writing, setWriting] = useState(false)
  useEffect(() => {
    setResult('')
    setWriting(false)
  }, [t?.id])
  useEffect(() => {
    if (!t || writing) return
    const timer = setTimeout(clear, t.result ? 8000 : t.undo ? 5000 : t.text.length > 70 ? 7000 : 3500)
    return () => clearTimeout(timer)
  }, [t, clear, writing])
  if (!t) return null
  const save = () => {
    const v = result.trim()
    if (v) t.result!(v)
    else clear()
  }
  return (
    // 弹窗打开时放到顶部，不挡住备注输入框和底部按钮
    <div className={`fixed inset-x-0 z-50 flex justify-center px-4 ${dialogOpen ? 'top-3' : 'bottom-20 lg:bottom-6'}`}>
      <div key={t.id} role="status" className="flex max-w-lg flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-ink px-4 py-3 text-sm text-white shadow-raised">
        <span className="flex-1">{t.text}</span>
        {t.undo && (
          <button
            onClick={() => {
              t.undo!()
              clear()
            }}
            className="-my-2 min-h-11 shrink-0 rounded-lg px-3 font-semibold text-amber-300 hover:bg-white/10"
          >
            Undo
          </button>
        )}
        <button onClick={clear} aria-label="Dismiss" className="-my-2 -mr-2 flex size-11 shrink-0 items-center justify-center text-white/50 hover:text-white">
          <X className="size-4" />
        </button>
        {t.result && (
          <form
            className="flex w-full items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
          >
            <input
              value={result}
              onChange={(e) => setResult(e.target.value)}
              onFocus={() => setWriting(true)}
              onBlur={() => setWriting(!!result.trim())}
              placeholder="Result for today's report (optional)"
              className="min-h-10 min-w-0 flex-1 rounded bg-white/10 px-3 text-white outline-none placeholder:text-white/50 focus:ring-1 focus:ring-white/60"
            />
            <button type="submit" disabled={!result.trim()} className="min-h-10 shrink-0 rounded-lg bg-white px-3 font-semibold text-ink disabled:opacity-40">
              Save
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
