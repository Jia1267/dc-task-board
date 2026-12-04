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
  { icon: Send, title: 'Post', text: 'anyone with an account posts a task to a data center' },
  { icon: Plus, title: 'Today', text: "DC staff add what they'll finish today" },
  { icon: CheckCircle2, title: 'Cross off', text: 'check it when done; it moves to Closed after 3:00 AM CT' },
]

export function Login() {
  const users = useStore((s) => s.users)
  const dcs = useStore((s) => s.dcs)
  const login = useStore((s) => s.login)

  const groups = [
    { title: 'People who post tasks', list: users.filter((u) => u.role !== 'tech') },
    ...dcs.map((dc) => ({ title: `${dc.name} DC`, list: users.filter((u) => u.dcId === dc.id) })),
  ].filter((g) => g.list.length)

  return (
    <div className="hub-bg min-h-dvh">
      <header className="mx-auto flex h-14 max-w-6xl items-center px-4 sm:h-16 sm:px-6">
        <Logo />
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 rounded-t-3xl bg-white p-4 py-8 sm:mx-3 sm:rounded-3xl sm:p-8 lg:grid-cols-[1fr_1.25fr] lg:py-14 xl:mx-auto">
        <section className="lg:pt-6">
          <span className="inline-block rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">Demo</span>
          <h1 className="mt-3 text-3xl font-semibold leading-tight text-neutral-800">Data Center Task Board</h1>
          <p className="mt-2 text-neutral-500">Tasks that used to be sent to DC staff in private messages are now posted here, where everyone can see them.</p>
          <ol className="mt-6 space-y-2.5">
            {STEPS.map((s) => (
              <li key={s.title} className="flex items-center gap-2.5 text-[15px] text-fg-2">
                <s.icon className="size-4 shrink-0 text-brand-600" />
                <span>
                  <span className="text-fg">{s.title}</span>: {s.text}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-xl bg-white shadow-card">
          <div className="border-b border-neutral-200 px-6 py-4">
            <h2 className="text-lg font-semibold text-neutral-800">Sign in with a demo account</h2>
            <p className="mt-0.5 text-sm text-neutral-500">In production you sign in with your company account. Tap one to try a role.</p>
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
                        // keep a task link (#/task/123) or Rocket demo link (#/rc/123) so it opens after sign-in
                        if (!/^#\/(task|rc)\//.test(location.hash)) location.hash = u.dcId ? `#/dc/${u.dcId}` : '#/'
                        login(u.id)
                      }}
                      className="group flex items-center gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-brand-500 hover:bg-brand-50"
                    >
                      <Avatar user={u} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-neutral-800">{u.name}</span>
                        <span className="block truncate text-xs text-neutral-500">
                          {u.dept} · {u.role === 'tech' ? 'Picks & crosses off' : 'Posts tasks'}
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
