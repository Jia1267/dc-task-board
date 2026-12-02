import { Building2, CheckCircle2, ChevronsLeft, ChevronsRight, FastForward, House, LayoutGrid, LogOut, Plus, RotateCcw, Send, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { DcBoard, DonePage, MinePage, Overview } from './components/Boards'
import { Avatar, Dialog, OField, OSelect, btn, oInput } from './components/bits'
import { Login, Logo } from './components/Login'
import { TaskDrawer } from './components/TaskDrawer'
import { TaskForm } from './components/TaskForm'
import { US_ZONES, cycleOf, cycleStart, fmtCT, nextRollover } from './domain/cycle'
import { taskState } from './domain/task'
import { useMe, useNow, useStore } from './store'
import { href, toast, useRoute, useToast, type Route } from './ui'

export default function App() {
  const loggedIn = useStore((s) => s.currentUserId !== null && s.users.some((u) => u.id === s.currentUserId))
  return (
    <>
      {loggedIn ? <Shell /> : <Login />}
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
    return `${dc.name} ${archived} 条划掉的进入已完成，${back} 条没做完的回到待处理`
  })
  return (
    <div role="status" className="mb-3 flex items-start gap-3 rounded border-l-4 border-brand-600 bg-white px-4 py-3 text-sm shadow-card">
      <div className="flex-1">
        <b className="font-semibold">新的一天（美中 03:00）：</b>
        {lines.join('；')}。{me.dcId && '没做完的在待处理的「昨天没做完」里，需要重新加入今天。'}
      </div>
      <button onClick={() => markSeen(cycle)} className="-my-1.5 min-h-9 shrink-0 rounded px-2 font-semibold text-brand-600 hover:bg-brand-50">
        知道了
      </button>
    </div>
  )
}

function Shell() {
  const route = useRoute()
  const me = useMe()
  const dcs = useStore((s) => s.dcs)
  const tasks = useStore((s) => s.tasks)
  const logout = useStore((s) => s.logout)
  const n = useNow()
  const [panel, setPanel] = useState<Panel>(null)
  const [collapsed, setCollapsed] = useState(false)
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

  // 机房同事打开时直接进自己的机房
  useEffect(() => {
    if (me.dcId && (location.hash === '' || location.hash === '#/')) location.replace(href({ page: 'dc', id: me.dcId }))
  }, [me.dcId])

  const leftCount = (dcId: string) => tasks.filter((t) => t.dcId === dcId && ['today', 'open'].includes(taskState(t, n))).length
  const isActive = (r: Route) => href(r) === href(route)
  const myDc = dcs.find((d) => d.id === me.dcId)
  const routeDc = route.page === 'dc' ? dcs.find((d) => d.id === route.id) : undefined
  const pageTitle = route.page === 'done' ? '已完成' : route.page === 'mine' ? '我发的' : routeDc ? `${routeDc.name}（${routeDc.code}）` : '全部机房'

  /* 电脑侧栏：机房列表可以随机房数量增长 */
  const side: { route: Route; label: string; icon: typeof Building2; count?: number; group?: string }[] = [
    { route: { page: 'overview' }, label: '全部机房', icon: LayoutGrid },
    ...dcs.map((d) => ({ route: { page: 'dc', id: d.id } as Route, label: d.id === me.dcId ? `${d.name}（我的）` : d.name, icon: Building2, count: leftCount(d.id), group: '数据中心' })),
    { route: { page: 'mine' }, label: '我发的', icon: Send },
    { route: { page: 'done' }, label: '已完成', icon: CheckCircle2 },
  ]

  /* 手机底部导航：格数固定，不随机房数量变化 */
  const bottom: { route?: Route; label: string; icon: typeof Building2; action?: () => void }[] = [
    ...(myDc ? [{ route: { page: 'dc', id: myDc.id } as Route, label: '我的机房', icon: House }] : []),
    { route: { page: 'overview' }, label: '全部机房', icon: LayoutGrid },
    { label: '发布', icon: Plus, action: () => setPanel({ kind: 'new' }) },
    { route: { page: 'mine' }, label: '我发的', icon: Send },
    { route: { page: 'done' }, label: '已完成', icon: CheckCircle2 },
  ]

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 flex h-12 items-center bg-ink pr-2 text-white shadow-md sm:h-14 sm:pr-3">
        <a href="#/" className={`flex h-full shrink-0 items-center pr-2.5 pl-3 sm:px-4 ${collapsed ? 'lg:w-16 lg:justify-center' : 'lg:w-64'}`}>
          <Logo compact={collapsed} hideTextOnPhone />
        </a>
        {/* 手机：顶栏直接写当前页面，省掉页面里的标题行 */}
        <div className="min-w-0 leading-tight sm:hidden">
          <div className="truncate text-[15px] font-semibold">{pageTitle}</div>
          <div className="text-[11px] text-white/60">美中 {fmtCT(n).slice(6)} · 03:00 归档</div>
        </div>
        <span className="hidden h-full items-center bg-brand-600 px-6 text-sm font-semibold tracking-wider sm:flex">任务面板</span>
        <DemoBadge />
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <div className="hidden sm:block">
            <button onClick={() => setPanel({ kind: 'new' })} className={`${btn.primary} py-1.5`}>
              <Plus className="size-4" /> 发布任务
            </button>
          </div>
          <div className="flex items-center gap-2 px-1.5">
            <Avatar user={me} />
            <div className="hidden text-xs leading-tight md:block">
              <div className="font-semibold">{me.name}</div>
              <div className="text-white/60">{me.dept}</div>
            </div>
          </div>
          <button onClick={logout} title="退出，换一个演示账号" aria-label="退出登录" className="rounded p-2 text-white/70 hover:bg-white/10 hover:text-white">
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <div className="flex">
        <aside className={`sticky top-14 hidden h-[calc(100dvh-3.5rem)] shrink-0 flex-col border-r border-neutral-200 bg-white lg:flex ${collapsed ? 'w-16' : 'w-64'}`}>
          <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
            {side.map((item, i) => {
              const Icon = item.icon
              const showGroup = item.group && side[i - 1]?.group !== item.group
              return (
                <div key={href(item.route)}>
                  {showGroup && !collapsed && <div className="px-3 pt-4 pb-1.5 text-xs font-semibold uppercase tracking-wider text-fg-2">{item.group}</div>}
                  {showGroup && collapsed && <div className="mx-3 my-2 border-t border-neutral-200" />}
                  <a
                    href={href(item.route)}
                    title={collapsed ? item.label : undefined}
                    aria-current={isActive(item.route) ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-[15px] transition-colors ${
                      isActive(item.route) ? 'bg-link-50 font-semibold text-link-600' : 'text-neutral-700 hover:bg-neutral-100'
                    } ${collapsed ? 'justify-center' : ''}`}
                  >
                    <Icon strokeWidth={2.25} className={`size-5 shrink-0 ${isActive(item.route) ? '' : 'text-neutral-600'}`} />
                    {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                    {!collapsed && item.count !== undefined && (
                      <span title={`还没做完：今天 + 待处理共 ${item.count} 条`} aria-label={`还没做完 ${item.count} 条`} className={`rounded-full px-2 text-xs font-semibold ${isActive(item.route) ? 'bg-link-600 text-white' : 'bg-neutral-100 text-fg-2'}`}>{item.count}</span>
                    )}
                  </a>
                </div>
              )
            })}
            {me.role === 'admin' && (
              <button
                onClick={() => setPanel({ kind: 'addDc' })}
                title="添加数据中心"
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[15px] text-neutral-500 hover:bg-neutral-100 ${collapsed ? 'justify-center' : ''}`}
              >
                <Plus className="size-5" />
                {!collapsed && '添加数据中心'}
              </button>
            )}
          </nav>
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
            className="flex h-11 items-center justify-center border-t border-neutral-200 text-neutral-500 hover:bg-neutral-50"
          >
            {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
          </button>
        </aside>

        <main className="min-w-0 flex-1 px-2 pt-2 pb-24 sm:p-5 lg:p-6">
          <div className="mx-auto max-w-[1280px]">
            <RolloverBanner />
            {route.page === 'overview' && <Overview onOpen={open} />}
            {route.page === 'dc' && <DcBoard dcId={route.id} onOpen={open} />}
            {route.page === 'done' && <DonePage onOpen={open} />}
            {route.page === 'mine' && <MinePage onOpen={open} onNew={() => setPanel({ kind: 'new' })} />}
          </div>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {bottom.map((item) => {
          const Icon = item.icon
          const active = item.route ? isActive(item.route) : false
          const cls = `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${active ? 'font-semibold text-link-600' : item.action ? 'font-semibold text-brand-600' : 'text-neutral-500'}`
          return item.route ? (
            <a key={item.label} href={href(item.route)} aria-current={active ? 'page' : undefined} className={cls}>
              <Icon className="size-5" />
              {item.label}
            </a>
          ) : (
            <button key={item.label} onClick={item.action} className={cls}>
              <Icon className="size-5" />
              {item.label}
            </button>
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
        className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${offset ? 'border-amber-300 bg-amber-300 text-amber-950' : 'border-white/30 text-white/70 hover:border-white/60 hover:text-white'}`}
      >
        样板{offset ? ' · 已快进' : ''}
      </button>
      {open && (
        <div className="z-40 rounded bg-white p-4 text-fg shadow-raised max-sm:fixed max-sm:inset-x-3 max-sm:top-14 sm:absolute sm:left-0 sm:top-9 sm:w-72">
          <p className="text-sm font-semibold text-neutral-900">演示用</p>
          <p className="mt-1 text-[13px] leading-relaxed text-neutral-500">
            数据只保存在你的浏览器里，别人看不到你的改动。现在美中 {fmtCT(n)}，下一次自动归档 {fmtCT(nextRollover(n))}。
          </p>
          <div className="mt-3 grid gap-2">
            <button
              onClick={() => {
                fastForward()
                setOpen(false)
              }}
              className={btn.primary}
            >
              <FastForward className="size-4" /> 快进到下一个 03:00
            </button>
            <button
              onClick={() => {
                reset()
                setOpen(false)
                toast('演示数据已恢复，时钟回到现在')
              }}
              className={btn.outline}
            >
              <RotateCcw className="size-4" /> 重置演示数据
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
    toast(`已添加 ${name.trim()}，并生成一个"${name.trim()} 值班"演示账号`)
    onDone(id)
  }
  return (
    <Dialog
      title="添加数据中心"
      onClose={onClose}
      footer={
        <button onClick={save} disabled={!ok} className={`${btn.primary} ml-auto`}>
          添加并打开
        </button>
      }
    >
      <div className="grid gap-5 p-6 sm:grid-cols-2">
        <OField label="名称" required>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：New Jersey" className={oInput} />
        </OField>
        <OField label="代码" required error={taken ? '这个代码已被使用' : undefined} hint="2–5 个英文字母">
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="例如：NJ" className={oInput} />
        </OField>
        <OField label="当地时区" hint="截止时间按这个时区显示给机房同事" className="sm:col-span-2">
          <OSelect value={tz} onChange={setTz}>
            {Object.entries(US_ZONES).map(([z, abbr]) => (
              <option key={z} value={z}>
                {abbr} · {z}
              </option>
            ))}
          </OSelect>
        </OField>
        <p className="text-sm text-neutral-500 sm:col-span-2">正式版里，机房人员从公司账号同步；样板会自动生成一个值班账号，方便你登录试用。</p>
      </div>
    </Dialog>
  )
}

function ToastView() {
  const t = useToast((s) => s.toast)
  const clear = useToast((s) => s.clear)
  const dialogOpen = useToast((s) => s.dialogOpen)
  useEffect(() => {
    if (!t) return
    const timer = setTimeout(clear, t.undo ? 5000 : t.text.length > 30 ? 7000 : 3500)
    return () => clearTimeout(timer)
  }, [t, clear])
  if (!t) return null
  return (
    // 弹窗打开时放到顶部，不挡住备注输入框和底部按钮
    <div className={`fixed inset-x-0 z-50 flex justify-center px-4 ${dialogOpen ? 'top-3' : 'bottom-20 lg:bottom-6'}`}>
      <div key={t.id} role="status" className="flex max-w-lg items-center gap-3 rounded-md bg-ink px-4 py-3 text-sm text-white shadow-raised">
        <span className="flex-1">{t.text}</span>
        {t.undo && (
          <button
            onClick={() => {
              t.undo!()
              clear()
            }}
            className="shrink-0 font-semibold text-amber-300 hover:underline"
          >
            撤销
          </button>
        )}
        <button onClick={clear} aria-label="关闭提示" className="shrink-0 text-white/50 hover:text-white">
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}
