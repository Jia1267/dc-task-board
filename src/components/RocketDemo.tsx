import { ArrowLeft, Check, MessageSquare, Plus, Send, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { fmtRelative } from '../domain/cycle'
import { canWork, taskState } from '../domain/task'
import type { User } from '../domain/types'
import { useMe, useNow, useStore } from '../store'
import { short, toast } from '../ui'
import { Avatar } from './bits'
import { dueLabel } from './TaskCard'

/** by：发消息的人的账号 id，'bot' 是面板机器人 */
type Msg = { key: number; by: string; text?: string; taskId?: number }

const STATUS = {
  today: ['Today', 'bg-brand-50 text-brand-700'],
  open: ['Pending', 'bg-neutral-100 text-neutral-700'],
  doneToday: ['Done today', 'bg-green-50 text-green-700'],
  archived: ['Closed', 'bg-green-50 text-green-700'],
} as const

let seq = 0

/**
 * 演示：Rocket.Chat 手机端里的任务卡片长什么样。
 * 卡片直接读写面板的数据——这里打勾，面板上就划掉；面板上改了，卡片自己变。
 * 真接入时，这张卡片由 Rocket.Chat App 发出，按钮和备注走同一套接口。
 */
export function RocketDemo({ taskId }: { taskId: number }) {
  const me = useMe()
  const task = useStore((s) => s.tasks.find((t) => t.id === taskId))
  const users = useStore((s) => s.users)
  const dc = useStore((s) => s.dcs.find((d) => d.id === task?.dcId))
  const [msgs, setMsgs] = useState<Msg[]>(() =>
    task
      ? [
          { key: ++seq, by: task.creatorId, text: `#${task.id} ${task.title} — can this be done today?` },
          { key: ++seq, by: 'bot', taskId: task.id },
        ]
      : [],
  )
  const [text, setText] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [msgs.length])

  const send = () => {
    const v = text.trim()
    if (!v) return
    const m = v.match(/^(?:\/task\s+)?#?(\d{3,})\b/)
    const next: Msg[] = [{ key: ++seq, by: me.id, text: v }]
    if (m) {
      const id = Number(m[1])
      const found = useStore.getState().tasks.some((t) => t.id === id)
      next.push(found ? { key: ++seq, by: 'bot', taskId: id } : { key: ++seq, by: 'bot', text: `Task #${id} not found on the board.` })
    }
    setMsgs((x) => [...x, ...next])
    setText('')
  }

  const channel = `${(dc?.name ?? 'dc').toLowerCase()}-dc`

  return (
    <div className="min-h-dvh bg-neutral-200 sm:py-6">
      <div className="mx-auto flex h-dvh max-w-[430px] flex-col bg-white sm:h-[calc(100dvh-3rem)] sm:overflow-hidden sm:rounded-2xl sm:shadow-xl sm:ring-1 sm:ring-black/10">
        <header className="flex items-center gap-2 border-b border-neutral-200 px-2 py-2">
          <a href={`#/task/${taskId}`} aria-label="Back to Task Board" className="flex size-11 items-center justify-center rounded-full text-fg hover:bg-neutral-100">
            <ArrowLeft className="size-5" />
          </a>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold text-fg"># {channel}</div>
            <div className="text-[12px] text-fg-2">Rocket.Chat · demo, not connected</div>
          </div>
        </header>

        <p className="bg-amber-50 px-4 py-2 text-[12px] leading-5 text-amber-900">
          The card below is live Task Board data: tick it here and the board changes too. Open the board in another tab to watch it update.
        </p>

        <div className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
          {msgs.length === 0 && <p className="text-center text-sm text-fg-2">Task #{taskId} not found. Type /task and a task number below.</p>}
          {msgs.map((m) => (
            <div key={m.key} className="flex gap-2.5">
              {m.by !== 'bot' ? (
                <Avatar user={users.find((u) => u.id === m.by)} />
              ) : (
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                  <Check className="size-4" strokeWidth={3} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[13px]">
                  <b className="font-semibold text-fg">{m.by === 'bot' ? 'Task Board' : users.find((u) => u.id === m.by)?.name}</b>
                  {m.by === 'bot' && <span className="ml-1.5 rounded bg-neutral-100 px-1 text-[11px] text-fg-2">BOT</span>}
                </div>
                {m.text && <p className="mt-0.5 text-[15px] leading-snug text-fg">{m.text}</p>}
                {m.taskId !== undefined && <LiveCard id={m.taskId} me={me} />}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <div className="flex items-end gap-1 border-t border-neutral-200 p-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
            placeholder="Message · try /task 12083"
            className="min-h-11 min-w-0 flex-1 rounded-full bg-neutral-100 px-4 text-[15px] outline-none focus:ring-2 focus:ring-brand-600"
          />
          <button onClick={send} disabled={!text.trim()} aria-label="Send message" className="flex size-11 shrink-0 items-center justify-center rounded-full text-brand-600 hover:bg-brand-50 disabled:text-fg-3">
            <Send className="size-5" />
          </button>
        </div>
      </div>
    </div>
  )
}

/** 机器人发的任务卡片：状态、最新备注、打勾 / 加入今天 / 写备注 */
function LiveCard({ id, me }: { id: number; me: User }) {
  const t = useStore((s) => s.tasks.find((x) => x.id === id))
  const users = useStore((s) => s.users)
  const dcs = useStore((s) => s.dcs)
  const togglePick = useStore((s) => s.togglePick)
  const toggleDone = useStore((s) => s.toggleDone)
  const addNote = useStore((s) => s.addNote)
  const n = useNow()
  const [noting, setNoting] = useState(false)
  const [note, setNote] = useState('')
  if (!t) return null

  const state = taskState(t, n)
  const dc = dcs.find((d) => d.id === t.dcId)
  const first = (uid: string | null) => (users.find((u) => u.id === uid)?.name ?? '—').split(' ')[0]
  const assignee = users.find((u) => u.id === t.assigneeId)
  const due = t.due && !t.doneAt ? dueLabel(t.due, n, dc) : null
  const mine = canWork(me, t)
  const isDone = t.doneAt !== null
  const [label, cls] = STATUS[state]

  const tick = () => {
    toggleDone(t.id)
    toast(isDone ? `Restored${short(t.title)}` : `Crossed off${short(t.title)}· the board shows it done`, () => toggleDone(t.id))
  }
  const today = () => {
    togglePick(t.id)
    toast(`Added${short(t.title)}to Today`, () => togglePick(t.id))
  }
  const sendNote = () => {
    const v = note.trim()
    if (!v) return
    addNote(t.id, v)
    setNote('')
    setNoting(false)
    toast('Note added — it shows on the board too')
  }

  return (
    <div className="mt-1.5 rounded-lg border-l-[3px] border-brand-500 bg-neutral-50 p-3 ring-1 ring-neutral-200">
      <div className="flex items-start gap-2.5">
        {mine && state !== 'archived' ? (
          <button
            onClick={tick}
            aria-label={isDone ? `Restore: ${t.title}` : `Cross off: ${t.title}`}
            className="-m-2 flex size-11 shrink-0 items-center justify-center"
          >
            <span className={`flex size-6 items-center justify-center rounded border-2 ${isDone ? 'border-green-600 bg-green-600 text-white' : 'border-fg-2 bg-white'}`}>
              {isDone && <Check className="size-4" strokeWidth={3} />}
            </span>
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 text-[12px]">
            <span className={`rounded px-1.5 py-px font-semibold ${cls}`}>{label}</span>
            <span className="tabular-nums text-fg-3">#{t.id}</span>
            {t.urgency === 'P1' && !isDone && <span className="font-semibold text-danger">Urgent</span>}
          </div>
          <a href={`#/task/${t.id}`} className={`mt-1 block text-[15px] font-semibold leading-snug hover:underline ${isDone ? 'struck text-fg-2' : 'text-fg'}`}>
            {t.title}
          </a>
          <div className="mt-0.5 text-[13px] text-fg-2">
            {[`${dc?.name} DC`, isDone ? `${first(t.doneBy)} crossed it off` : state === 'today' ? `${first(t.pickedBy)} is on it today` : assignee ? `Assigned to ${assignee.name}` : null]
              .filter(Boolean)
              .join(' · ')}
            {due && <span className={due.cls}> · {due.text}</span>}
          </div>
        </div>
      </div>

      {t.notes.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-neutral-200 pt-2">
          {t.notes.slice(-2).map((x) => (
            <li key={x.id} className="flex gap-1.5 text-[13px] leading-5 text-fg">
              <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-fg-2" />
              <span className="min-w-0">
                <b className="font-semibold">{first(x.by)}:</b> {x.text} <span className="text-fg-3">· {fmtRelative(x.at, n)}</span>
              </span>
            </li>
          ))}
          {t.notes.length > 2 && <li className="pl-5 text-[12px] text-fg-3">{t.notes.length - 2} earlier notes on the board</li>}
        </ul>
      )}

      {noting ? (
        <div className="mt-2 flex items-center gap-1 rounded-full bg-white pr-1 ring-1 ring-neutral-300 focus-within:ring-2 focus-within:ring-brand-600">
          <input
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendNote()}
            placeholder={`Note on #${t.id}`}
            className="min-h-10 min-w-0 flex-1 bg-transparent px-3 text-[14px] outline-none"
          />
          <button onClick={sendNote} disabled={!note.trim()} aria-label="Save note" className="flex size-9 items-center justify-center rounded-full text-brand-600 disabled:text-fg-3">
            <Send className="size-4" />
          </button>
        </div>
      ) : (
        state !== 'archived' && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {mine && state === 'open' && (
              <button onClick={today} className="inline-flex min-h-9 items-center gap-1 rounded-md border border-brand-600 px-3 text-[13px] font-semibold text-brand-600 hover:bg-brand-50">
                <Plus className="size-4" /> Today
              </button>
            )}
            {mine && state !== 'doneToday' && (
              <button onClick={tick} className="inline-flex min-h-9 items-center gap-1 rounded-md bg-brand-600 px-3 text-[13px] font-semibold text-white hover:bg-brand-700">
                <Check className="size-4" /> Done
              </button>
            )}
            {mine && state === 'doneToday' && (
              <button onClick={tick} className="inline-flex min-h-9 items-center gap-1 rounded-md border border-neutral-300 px-3 text-[13px] text-fg hover:bg-neutral-100">
                <Undo2 className="size-4" /> Undo
              </button>
            )}
            <button onClick={() => setNoting(true)} className="inline-flex min-h-9 items-center gap-1 rounded-md border border-neutral-300 px-3 text-[13px] text-fg hover:bg-neutral-100">
              <MessageSquare className="size-4" /> Note
            </button>
          </div>
        )
      )}
      {!mine && state !== 'archived' && <p className="mt-1.5 text-[12px] text-fg-2">Only {dc?.name} DC staff can tick this off.</p>}
    </div>
  )
}
