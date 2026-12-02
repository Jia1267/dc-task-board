import { CheckCircle2, Highlighter, Send } from 'lucide-react'
import { useStore } from '../store'
import { Avatar } from './bits'

export function Login() {
  const users = useStore((s) => s.users)
  const dcs = useStore((s) => s.dcs)
  const login = useStore((s) => s.login)

  const groups = [
    { title: '发布任务的同事', list: users.filter((u) => u.role !== 'tech') },
    ...dcs.map((dc) => ({ title: `${dc.name} 机房`, list: users.filter((u) => u.dcId === dc.id) })),
  ].filter((g) => g.list.length)

  return (
    <div className="min-h-dvh grid lg:grid-cols-[1fr_520px]">
      <section className="hidden lg:flex flex-col justify-between bg-brand-600 text-white p-12">
        <div className="flex items-center gap-2 font-semibold">
          <img src="./favicon.svg" alt="" className="size-7" /> 数据中心任务面板
        </div>
        <div className="max-w-md">
          <h1 className="text-3xl font-semibold leading-tight">
            所有机房任务，
            <br />
            放在一个大家都看得见的地方。
          </h1>
          <ol className="mt-10 space-y-6 text-brand-100">
            <li className="flex gap-3">
              <Send className="size-5 shrink-0 text-white" />
              <span><b className="text-white">发布</b>：任何同事都能发任务，并指定给某个数据中心。</span>
            </li>
            <li className="flex gap-3">
              <Highlighter className="size-5 shrink-0 text-white" />
              <span><b className="text-white">圈选</b>：机房同事圈出今天要做的，会高亮显示。</span>
            </li>
            <li className="flex gap-3">
              <CheckCircle2 className="size-5 shrink-0 text-white" />
              <span><b className="text-white">划掉</b>：做完一项划一项，美中时间凌晨 03:00 后自动进入"已完成"。</span>
            </li>
          </ol>
        </div>
        <p className="text-sm text-brand-100">样板演示 · 数据只保存在你的浏览器</p>
      </section>

      <section className="flex flex-col justify-center p-6 sm:p-10 bg-white">
        <h2 className="text-xl font-semibold">选择一个演示账号登录</h2>
        <p className="mt-1 text-sm text-slate-500">正式版会直接使用公司面板账号登录，这里点一下就能体验不同角色。</p>
        <div className="mt-6 space-y-5">
          {groups.map((g) => (
            <div key={g.title}>
              <h3 className="text-xs font-medium text-slate-500 mb-2">{g.title}</h3>
              <div className="grid sm:grid-cols-2 gap-2">
                {g.list.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => login(u.id)}
                    className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-left hover:border-brand-500 hover:bg-brand-50 transition-colors"
                  >
                    <Avatar user={u} />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium truncate">{u.name}</span>
                      <span className="block text-xs text-slate-500 truncate">
                        {u.dept}
                        {u.role === 'tech' ? ' · 可圈选/划掉' : ' · 可发布任务'}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
