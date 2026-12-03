import { CheckCircle2, ChevronRight, Plus, Send } from 'lucide-react'
import { useStore } from '../store'
import { Avatar } from './bits'

export function Logo({ compact, hideTextOnPhone }: { compact?: boolean; hideTextOnPhone?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <img src="./favicon.svg" alt="" className="size-8" />
      {!compact && <span className={`text-lg font-bold leading-none text-white ${hideTextOnPhone ? 'hidden sm:inline' : ''}`}>Task Board</span>}
    </span>
  )
}

const STEPS = [
  { icon: Send, title: '发布', text: '有账号的同事都能发任务，指定数据中心' },
  { icon: Plus, title: '今天做', text: '机房同事把今天能完成的加入今天' },
  { icon: CheckCircle2, title: '划掉', text: '做完勾掉，美中 03:00 后进入已完成' },
]

export function Login() {
  const users = useStore((s) => s.users)
  const dcs = useStore((s) => s.dcs)
  const login = useStore((s) => s.login)

  const groups = [
    { title: '发布任务的同事', list: users.filter((u) => u.role !== 'tech') },
    ...dcs.map((dc) => ({ title: `${dc.name} 机房`, list: users.filter((u) => u.dcId === dc.id) })),
  ].filter((g) => g.list.length)

  return (
    <div className="hub-bg min-h-dvh">
      <header className="mx-auto flex h-14 max-w-6xl items-center px-4 sm:h-16 sm:px-6">
        <Logo />
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 rounded-t-3xl bg-white p-4 py-8 sm:mx-3 sm:rounded-3xl sm:p-8 lg:grid-cols-[1fr_1.25fr] lg:py-14 xl:mx-auto">
        <section className="lg:pt-6">
          <span className="inline-block rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">样板演示</span>
          <h1 className="mt-3 text-3xl font-semibold leading-tight text-neutral-800">数据中心任务面板</h1>
          <p className="mt-2 text-neutral-500">原来私聊给维护人员的任务，现在都发布在这里，大家都看得见。</p>
          <ol className="mt-8 space-y-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex items-center gap-4 rounded-xl bg-white p-4 shadow-card">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                  <s.icon className="size-5" />
                </span>
                <div>
                  <div className="font-semibold text-neutral-800">
                    {i + 1}. {s.title}
                  </div>
                  <div className="text-sm text-neutral-500">{s.text}</div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-xl bg-white shadow-card">
          <div className="border-b border-neutral-200 px-6 py-4">
            <h2 className="text-lg font-semibold text-neutral-800">选择演示账号登录</h2>
            <p className="mt-0.5 text-sm text-neutral-500">正式版直接用公司面板账号登录。点一下即可体验不同角色。</p>
          </div>
          <div className="space-y-5 p-6">
            {groups.map((g) => (
              <div key={g.title}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">{g.title}</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {g.list.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => {
                        location.hash = u.dcId ? `#/dc/${u.dcId}` : '#/'
                        login(u.id)
                      }}
                      className="group flex items-center gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-brand-500 hover:bg-brand-50"
                    >
                      <Avatar user={u} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-neutral-800">{u.name}</span>
                        <span className="block truncate text-xs text-neutral-500">
                          {u.dept} · {u.role === 'tech' ? '加入今天 / 划掉' : '发布任务'}
                        </span>
                      </span>
                      <ChevronRight className="size-4 text-neutral-300 group-hover:text-brand-600" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
