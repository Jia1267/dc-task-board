import { Building2, CheckCircle2, ChevronsLeft, ChevronsRight, FastForward, LayoutDashboard, LogOut, Plus, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { DcBoard, DonePage, Overview } from './components/Boards'
import { Avatar, Dialog, OField, btn, oInput } from './components/bits'
import { Login, Logo } from './components/Login'
import { TaskDrawer } from './components/TaskDrawer'
import { TaskForm } from './components/TaskForm'
import { fmtCT, nextRollover } from './domain/cycle'
import { taskState } from './domain/task'
import { now, useMe, useNow, useStore } from './store'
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

function Shell() {
  const route = useRoute()
  const me = useMe()
  const dcs = useStore((s) => s.dcs)
  const tasks = useStore((s) => s.tasks)
  const logout = useStore((s) => s.logout)
  const n = useNow()
  const [panel, setPanel] = useState<Panel>(null)
  const [collapsed, setCollapsed] = useState(false)
  const open = useCallback((id: number) => setPanel({ kind: 'task', id }), [])
  const close = useCallback(() => setPanel(null), [])

  const openCount = (dcId: string) => tasks.filter((t) => t.dcId === dcId && ['today', 'open'].includes(taskState(t, n))).length
  const nav: { route: Route; label: string; short: string; icon: typeof Building2; count?: number; group?: string }[] = [
    { route: { page: 'overview' }, label: '总览', short: '总览', icon: LayoutDashboard },
    ...dcs.map((d) => ({ route: { page: 'dc', id: d.id } as Route, label: d.name, short: d.code, icon: Building2, count: openCount(d.id), group: '数据中心' })),
    { route: { page: 'done' }, label: '已完成', short: '已完成', icon: CheckCircle2 },
  ]
  const isActive = (r: Route) => href(r) === href(route)

  return (
    <div className="min-h-dvh">
      {/* 顶栏：深色，跟公司员工面板一致 */}
      <header className="sticky top-0 z-30 flex h-14 items-center bg-ink pr-3 text-white shadow-md">
        <a href="#/" className={`flex h-full shrink-0 items-center px-4 ${collapsed ? 'lg:w-16 lg:justify-center' : 'lg:w-64'}`}>
          <Logo compact={collapsed} />
        </a>
        <span className="hidden h-full items-center bg-brand-600 px-6 text-sm font-semibold tracking-wider sm:flex">任务面板</span>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden sm:block">
            <button onClick={() => setPanel({ kind: 'new' })} className={`${btn.primary} py-1.5`}>
              <Plus className="size-4" /> 发布任务
            </button>
          </div>
          <div className="flex items-center gap-2 rounded px-2 py-1">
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

      <DemoStrip />

      <div className="flex">
        {/* 左侧导航（电脑） */}
        <aside className={`sticky top-14 hidden h-[calc(100dvh-3.5rem)] shrink-0 flex-col border-r border-slate-200 bg-white lg:flex ${collapsed ? 'w-16' : 'w-64'}`}>
          <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
            {nav.map((item, i) => {
              const Icon = item.icon
              const showGroup = item.group && nav[i - 1]?.group !== item.group
              return (
                <div key={href(item.route)}>
                  {showGroup && !collapsed && <div className="px-3 pt-4 pb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">{item.group}</div>}
                  {showGroup && collapsed && <div className="mx-3 my-2 border-t border-slate-200" />}
                  <a
                    href={href(item.route)}
                    title={collapsed ? item.label : undefined}
                    aria-current={isActive(item.route) ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-[15px] transition-colors ${
                      isActive(item.route) ? 'bg-link-50 font-semibold text-link-600' : 'text-slate-700 hover:bg-slate-100'
                    } ${collapsed ? 'justify-center' : ''}`}
                  >
                    <Icon className={`size-5 shrink-0 ${isActive(item.route) ? '' : 'text-slate-500'}`} />
                    {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                    {!collapsed && item.count !== undefined && (
                      <span className={`rounded-full px-2 text-xs font-semibold ${isActive(item.route) ? 'bg-link-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{item.count}</span>
                    )}
                  </a>
                </div>
              )
            })}
            {me.role === 'admin' && (
              <button
                onClick={() => setPanel({ kind: 'addDc' })}
                title="添加数据中心"
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[15px] text-slate-500 hover:bg-slate-100 ${collapsed ? 'justify-center' : ''}`}
              >
                <Plus className="size-5" />
                {!collapsed && '添加数据中心'}
              </button>
            )}
          </nav>
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
            className="flex h-11 items-center justify-center border-t border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
          </button>
        </aside>

        <main className="min-w-0 flex-1 p-3 pb-32 sm:p-5 lg:p-6 lg:pb-8">
          {route.page === 'overview' && <Overview onOpen={open} />}
          {route.page === 'dc' && <DcBoard dcId={route.id} onOpen={open} />}
          {route.page === 'done' && <DonePage onOpen={open} />}
        </main>
      </div>

      {/* 手机：底部导航 + 发布按钮，单手可点 */}
      <button
        onClick={() => setPanel({ kind: 'new' })}
        className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] right-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-raised sm:hidden"
      >
        <Plus className="size-5" /> 发布任务
      </button>
      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {nav.map((item) => {
          const Icon = item.icon
          const active = isActive(item.route)
          return (
            <a
              key={href(item.route)}
              href={href(item.route)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${active ? 'font-semibold text-link-600' : 'text-slate-500'}`}
            >
              <Icon className="size-5" />
              {item.short}
              {item.count ? <span className="absolute top-1 left-1/2 ml-2 rounded-full bg-brand-600 px-1.5 text-[10px] font-semibold leading-4 text-white">{item.count}</span> : null}
            </a>
          )
        })}
      </nav>

      {panel?.kind === 'task' && <TaskDrawer id={panel.id} onClose={close} onEdit={() => setPanel({ kind: 'edit', id: panel.id })} />}
      {panel?.kind === 'new' && <TaskForm defaultDc={route.page === 'dc' ? route.id : me.dcId} onClose={close} onSaved={open} />}
      {panel?.kind === 'edit' && <TaskForm editId={panel.id} onClose={() => open(panel.id)} onSaved={open} />}
      {panel?.kind === 'addDc' && <AddDc onClose={close} />}
    </div>
  )
}

/** 演示条：说明数据存在哪，并能快进到 03:00 看自动归档 */
function DemoStrip() {
  const n = useNow()
  const fastForward = useStore((s) => s.fastForward)
  const reset = useStore((s) => s.reset)
  const offset = useStore((s) => s.clockOffset)

  const ff = () => {
    const before = useStore.getState().tasks
    const doneToday = before.filter((t) => taskState(t, now()) === 'doneToday').length
    const picked = before.filter((t) => taskState(t, now()) === 'today').length
    fastForward()
    toast(`已快进到 ${fmtCT(now())}（美中）：${doneToday} 个划掉的任务进入"已完成"，${picked} 个圈选已清空，需要重新圈选`)
  }
  return (
    <div className="border-b border-amber-200 bg-amber-50 text-xs text-amber-900">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5">
        <span className="rounded bg-amber-400 px-1.5 py-0.5 font-bold text-amber-950">样板</span>
        <span>
          美中时间 <b className="tabular-nums">{fmtCT(n)}</b>
          {offset !== 0 && <b className="text-amber-700">（已快进）</b>} · 下一次自动归档 {fmtCT(nextRollover(n))}
        </span>
        <span className="hidden text-amber-800/70 md:inline">数据只存在你的浏览器里，别人看不到你的改动</span>
        <span className="ml-auto flex gap-1">
          <button onClick={ff} className="inline-flex items-center gap-1 rounded px-2 py-1 font-semibold hover:bg-amber-100">
            <FastForward className="size-3.5" /> 快进到下一个 03:00
          </button>
          <button
            onClick={() => {
              reset()
              toast('演示数据已恢复到初始状态，时钟回到现在')
            }}
            className="inline-flex items-center gap-1 rounded px-2 py-1 font-semibold hover:bg-amber-100"
          >
            <RotateCcw className="size-3.5" /> 重置演示
          </button>
        </span>
      </div>
    </div>
  )
}

function AddDc({ onClose }: { onClose: () => void }) {
  const addDc = useStore((s) => s.addDc)
  const dcs = useStore((s) => s.dcs)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const taken = dcs.some((d) => d.id === code.trim().toLowerCase())
  const ok = name.trim() && /^[A-Za-z]{2,5}$/.test(code.trim()) && !taken
  const save = () => {
    if (!ok) return
    const id = addDc(name.trim(), code.trim())
    toast(`已添加 ${name.trim()} 数据中心，并生成一个"${name.trim()} 值班"演示账号`)
    onClose()
    location.hash = href({ page: 'dc', id })
  }
  return (
    <Dialog
      title="添加数据中心"
      onClose={onClose}
      footer={
        <>
          <button onClick={onClose} className={btn.text}>取消</button>
          <button onClick={save} disabled={!ok} className={`${btn.primary} ml-auto`}>添加并打开面板</button>
        </>
      }
    >
      <div className="grid gap-5 p-6 sm:grid-cols-2">
        <OField label="名称" required>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：New Jersey" className={oInput} />
        </OField>
        <OField label="代码" required error={taken ? '这个代码已被使用' : undefined} hint="2–5 个英文字母，显示在任务卡片上">
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="例如：NJ" className={oInput} />
        </OField>
        <p className="text-sm text-slate-500 sm:col-span-2">正式版里，机房人员从公司账号同步；样板会自动生成一个值班账号，方便你登录试用。</p>
      </div>
    </Dialog>
  )
}

function ToastView() {
  const t = useToast((s) => s.toast)
  const clear = useToast((s) => s.clear)
  useEffect(() => {
    if (!t) return
    const timer = setTimeout(clear, t.undo ? 6000 : 4000)
    return () => clearTimeout(timer)
  }, [t, clear])
  if (!t) return null
  return (
    <div className="fixed inset-x-0 top-16 z-50 flex justify-center px-4 sm:top-auto sm:bottom-6">
      <div key={t.id} role="status" className="flex max-w-lg items-center gap-3 rounded-md bg-ink px-4 py-3 text-sm text-white shadow-raised">
        <span className="flex-1">{t.text}</span>
        {t.undo && (
          <button
            onClick={() => {
              t.undo!()
              clear()
            }}
            className="shrink-0 font-semibold tracking-wide text-amber-300 hover:underline"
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
