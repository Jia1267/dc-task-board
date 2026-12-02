import { FastForward, LogOut, Plus, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { DcBoard, DonePage, Overview } from './components/Boards'
import { Avatar, Field, Sheet, btn, inputCls } from './components/bits'
import { Login } from './components/Login'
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
  const open = useCallback((id: number) => setPanel({ kind: 'task', id }), [])
  const close = useCallback(() => setPanel(null), [])

  const openCount = (dcId: string) => tasks.filter((t) => t.dcId === dcId && ['today', 'open'].includes(taskState(t, n))).length
  const tabs: { route: Route; label: string; count?: number }[] = [
    { route: { page: 'overview' }, label: '总览' },
    ...dcs.map((d) => ({ route: { page: 'dc', id: d.id } as Route, label: d.name, count: openCount(d.id) })),
    { route: { page: 'done' }, label: '已完成' },
  ]
  const isActive = (r: Route) => href(r) === href(route)

  return (
    <div className="min-h-dvh pb-24 sm:pb-8">
      <DemoBar />
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:flex-nowrap">
          <a href="#/" className="flex shrink-0 items-center gap-2 font-semibold">
            <img src="./favicon.svg" alt="" className="size-7" />
            <span>数据中心任务面板</span>
          </a>
          <nav className="order-last -mx-1 flex w-full min-w-0 gap-1 overflow-x-auto px-1 [scrollbar-width:none] sm:order-none sm:mx-0 sm:w-auto sm:flex-1 sm:px-0">
            {tabs.map((t) => (
              <a
                key={href(t.route)}
                href={href(t.route)}
                aria-current={isActive(t.route) ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${
                  isActive(t.route) ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.label}
                {t.count !== undefined && <span className="rounded-full bg-slate-200/80 px-1.5 text-xs text-slate-600">{t.count}</span>}
              </a>
            ))}
            {me.role === 'admin' && (
              <button onClick={() => setPanel({ kind: 'addDc' })} className="flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-500 hover:bg-slate-100">
                <Plus className="size-4" /> 数据中心
              </button>
            )}
          </nav>
          <div className="hidden sm:block">
            <button onClick={() => setPanel({ kind: 'new' })} className={btn.primary}>
              <Plus className="size-4" /> 发布任务
            </button>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0 sm:border-l sm:border-slate-200 sm:pl-3">
            <Avatar user={me} />
            <div className="hidden text-xs leading-tight md:block">
              <div className="font-medium">{me.name}</div>
              <div className="text-slate-500">{me.dept}</div>
            </div>
            <button onClick={logout} title="退出，换一个演示账号" aria-label="退出登录" className="rounded p-1.5 text-slate-500 hover:bg-slate-100">
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 py-5">
        {route.page === 'overview' && <Overview onOpen={open} />}
        {route.page === 'dc' && <DcBoard dcId={route.id} onOpen={open} />}
        {route.page === 'done' && <DonePage onOpen={open} />}
      </main>

      {/* 手机：发布按钮固定在底部，单手可点 */}
      <button
        onClick={() => setPanel({ kind: 'new' })}
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-5 py-3 text-sm font-medium text-white shadow-lg sm:hidden"
      >
        <Plus className="size-5" /> 发布任务
      </button>

      {panel?.kind === 'task' && <TaskDrawer id={panel.id} onClose={close} onEdit={() => setPanel({ kind: 'edit', id: panel.id })} />}
      {panel?.kind === 'new' && <TaskForm defaultDc={route.page === 'dc' ? route.id : me.dcId} onClose={close} onSaved={open} />}
      {panel?.kind === 'edit' && <TaskForm editId={panel.id} onClose={() => open(panel.id)} onSaved={open} />}
      {panel?.kind === 'addDc' && <AddDc onClose={close} />}
    </div>
  )
}

/** 演示条：说明数据存在哪，并能快进到 03:00 看自动归档 */
function DemoBar() {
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
    <div className="bg-slate-900 text-slate-200 text-xs">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2">
        <span className="rounded bg-amber-400 px-1.5 py-0.5 font-semibold text-slate-900">样板</span>
        <span>
          美中时间 <b className="font-mono text-white">{fmtCT(n)}</b>
          {offset !== 0 && <span className="text-amber-300">（已快进）</span>} · 下一次归档 {fmtCT(nextRollover(n))}
        </span>
        <span className="hidden text-slate-400 md:inline">数据只存在你的浏览器里，别人看不到你的改动</span>
        <span className="ml-auto flex gap-1">
          <button onClick={ff} className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10">
            <FastForward className="size-3.5" /> 快进到下一个 03:00
          </button>
          <button
            onClick={() => {
              reset()
              toast('演示数据已恢复到初始状态，时钟回到现在')
            }}
            className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10"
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
    <Sheet
      title="添加数据中心"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className={btn.ghost}>取消</button>
          <button onClick={save} disabled={!ok} className={btn.primary}>添加并打开面板</button>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <Field label="名称" required>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：New Jersey" className={inputCls} />
        </Field>
        <Field label="代码" required hint={taken ? '这个代码已被使用' : '2–5 个英文字母，会显示在任务卡片上'}>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="例如：NJ" className={inputCls} />
        </Field>
        <p className="text-xs text-slate-500">正式版里，机房人员从公司账号同步；样板会自动生成一个值班账号，方便你登录试用。</p>
      </div>
    </Sheet>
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
    <div className="fixed inset-x-0 top-3 z-50 flex justify-center px-4 sm:top-auto sm:bottom-6">
      <div key={t.id} role="status" className="flex max-w-lg items-center gap-3 rounded-lg bg-slate-900 px-4 py-3 text-sm text-white shadow-xl">
        <span className="flex-1">{t.text}</span>
        {t.undo && (
          <button
            onClick={() => {
              t.undo!()
              clear()
            }}
            className="shrink-0 font-medium text-amber-300 hover:underline"
          >
            撤销
          </button>
        )}
        <button onClick={clear} aria-label="关闭提示" className="shrink-0 text-slate-400 hover:text-white">
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}
