import { Check, Copy, Pencil, Plus, Send, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { fmtCT, fmtIn, fmtRelative, tzAbbr } from '../domain/cycle'
import { canEdit, canWork, carriedOver, taskState } from '../domain/task'
import { useMe, useNow, useStore } from '../store'
import { toast } from '../ui'
import { Avatar, Dialog, btn } from './bits'
import { UrgencyText, dueLabel, useTaskActions } from './TaskCard'
import type { User } from '../domain/types'

const QUICK = ['Half done, continuing tomorrow', 'Waiting for parts', 'Need customer to confirm a time', 'Customer contacted']
/** 没发出的备注按"人 + 任务"留着，关掉详情再打开还在（刷新页面后不保留） */
const drafts = new Map<string, string>()
/** 正在打开着的详情 */
const openDrafts = new Set<string>()
/** 电脑宽度才提示 Enter 发送；手机键盘的回车不是"发送"的意思，提示只会误导 */
const wide = () => matchMedia('(min-width: 1024px)').matches

const STATE_LABEL = {
  today: { text: 'Today', cls: 'bg-brand-50 text-brand-700' },
  open: { text: 'Pending', cls: 'bg-neutral-100 text-neutral-700' },
  doneToday: { text: 'Done today', cls: 'bg-green-50 text-green-700' },
  archived: { text: 'Closed', cls: 'bg-green-50 text-green-700' },
}

export function TaskDrawer({ id, onClose, onEdit }: { id: number; onClose: () => void; onEdit: () => void }) {
  const t = useStore((s) => s.tasks.find((x) => x.id === id))
  const users = useStore((s) => s.users)
  const dcs = useStore((s) => s.dcs)
  const addNote = useStore((s) => s.addNote)
  const me = useMe()
  const n = useNow()
  const { name, pick, done } = useTaskActions()
  const key = `${me.id}:${id}`
  const [text, setTextState] = useState(() => drafts.get(key) ?? '')
  /** 打开时就带着上次没发的草稿 */
  const [restored] = useState(() => drafts.has(key))
  const setText = (v: string) => {
    setTextState(v)
    if (v.trim()) drafts.set(key, v)
    else drafts.delete(key)
  }
  // 不管是点 X、按 Esc、点遮罩还是手机返回手势关掉，只要还有没发的字就说一声。
  // 延后一拍再看：开发模式下 React 会"卸载→马上重新挂载"一次，那次不算关闭
  useEffect(() => {
    openDrafts.add(key)
    return () => {
      openDrafts.delete(key)
      setTimeout(() => {
        if (!openDrafts.has(key) && drafts.get(key)) toast('Note not sent yet — saved as a draft. Open this task again to send it')
      })
    }
  }, [key])
  const inputRef = useRef<HTMLTextAreaElement>(null)
  if (!t) return null

  const state = taskState(t, n)
  const mine = canWork(me, t)
  const assignee = users.find((u) => u.id === t.assigneeId)
  const dc = dcs.find((d) => d.id === t.dcId)
  const tz = dc?.tz ?? 'America/Chicago'
  const due = t.due ? dueLabel(t.due, n, dc) : null
  const send = () => {
    const v = text.trim()
    if (!v) return
    addNote(t.id, v)
    setText('')
    toast('Note added — everyone can see it')
  }

  /* 一行元数据：只放有值的 */
  const meta: ReactNode[] = [
    <span key="dc">{dc?.name} DC</span>,
    assignee && <span key="as">Assigned to {assignee.name}</span>,
    t.due && due && (
      <span key="due" className={due.cls}>
        Due {fmtIn(t.due, tz)} {tzAbbr(tz)}
        {due.cls && ` (${due.text})`}
      </span>
    ),
    <span key="by">Posted by {name(t.creatorId)} {fmtRelative(t.createdAt, n)}</span>,
  ].filter(Boolean)

  /* 详细字段：无边框描述列表，默认值不显示 */
  const facts: [string, ReactNode][] = [
    ['Type', t.subType === 'Other' ? t.type : `${t.type} · ${t.subType}`],
    ...(t.target ? [['Object', t.target] as [string, ReactNode]] : []),
    ...(t.quantity > 1 ? [['Quantity', t.quantity] as [string, ReactNode]] : []),
    ...(state === 'today' ? [['Picked by', name(t.pickedBy)] as [string, ReactNode]] : []),
    ...(t.doneAt ? [['Crossed off', `${name(t.doneBy)} · ${fmtCT(t.doneAt)}`] as [string, ReactNode]] : []),
  ]

  /* 底部：按状态只给一个主按钮，另一个是文字按钮 */
  let primary: ReactNode = null
  let secondary: ReactNode = null
  if (mine && state === 'open') {
    primary = (
      <button onClick={() => pick(t)} className={btn.primary}>
        <Plus className="size-4" /> Add to Today
      </button>
    )
    secondary = <button onClick={() => done(t)} className={btn.text}>Cross off now</button>
  } else if (mine && state === 'today') {
    primary = (
      <button onClick={() => done(t)} className={btn.primary}>
        <Check className="size-4" /> Cross off: done
      </button>
    )
    secondary = <button onClick={() => pick(t)} className={btn.outline}>Back to Pending</button>
  } else if (mine && state === 'doneToday') {
    primary = (
      <button onClick={() => done(t)} className={btn.outline}>
        <Undo2 className="size-4" /> Undo cross-off
      </button>
    )
  }

  return (
    <Dialog
      onClose={onClose}
      title={
        <span className="flex items-center gap-2 text-base">
          <span className={`rounded px-2 py-0.5 text-[13px] font-semibold ${STATE_LABEL[state].cls}`}>{STATE_LABEL[state].text}</span>
          <span className="text-[15px] font-normal tabular-nums text-fg-2">#{t.id}</span>
          {carriedOver(t, n) && <span className="text-[13px] text-amber-700">Carried over</span>}
        </span>
      }
      footer={
        primary || canEdit(me, t) ? (
          <>
            {canEdit(me, t) && (
              <button onClick={onEdit} className={btn.text}>
                <Pencil className="size-4" /> Edit
              </button>
            )}
            <div className="ml-auto flex items-center gap-1">
              {secondary}
              {primary}
            </div>
          </>
        ) : undefined
      }
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div>
          <h2 className={`text-xl leading-snug ${t.doneAt ? 'struck text-fg-2' : 'text-fg'}`}>
            {!t.doneAt && <UrgencyText t={t} />}
            {t.title}
          </h2>
          <p className="mt-1.5 flex flex-wrap gap-x-1.5 text-[13px] text-neutral-600 [&>*+*]:before:mr-1.5 [&>*+*]:before:text-neutral-300 [&>*+*]:before:content-['·']">{meta}</p>
          {!mine && state !== 'archived' && <p className="mt-2 text-[13px] text-neutral-500">{dc?.name} DC staff pick and cross off this task; you can add notes.</p>}
          <RcShare
            id={t.id}
            title={t.title}
            facts={[STATE_LABEL[state].text, `${dc?.name} DC`, assignee && `Assigned to ${assignee.name}`, due && !t.doneAt && due.text].filter(Boolean).join(' · ')}
            me={me}
          />
        </div>

        {t.description && <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-neutral-800">{t.description}</p>}

        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-t border-neutral-100 pt-4 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-[13px] text-neutral-500">{k}</dt>
              <dd className="text-neutral-800">{v}</dd>
            </div>
          ))}
        </dl>

        <section>
          <h3 className="text-sm font-bold text-neutral-900">
            Notes <span className="font-semibold text-neutral-500">{t.notes.length}</span>
          </h3>
          {t.notes.length > 0 && (
            <ol className="mt-3 space-y-3">
              {t.notes.map((note) => {
                const u = users.find((x) => x.id === note.by)
                return (
                  <li key={note.id} className="flex gap-3">
                    <Avatar user={u} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] text-neutral-500">
                        <b className="font-semibold text-neutral-800">{u?.name}</b> · {fmtCT(note.at)}
                      </div>
                      <p className="mt-0.5 text-[15px] text-neutral-800">{note.text}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}

          <div className="mt-3 flex items-end gap-1 rounded border border-line pr-1 focus-within:border-brand-600 focus-within:ring-1 focus-within:ring-brand-600">
            <textarea
              ref={inputRef}
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
              placeholder={wide() ? 'Add a note: progress, problems… (Enter to send)' : 'Add a note: progress, problems…'}
              className="block min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-[15px] outline-none placeholder:text-fg-3"
            />
            <button onClick={send} disabled={!text.trim()} aria-label="Send note" title="Send" className="mb-0.5 flex size-11 shrink-0 items-center justify-center rounded text-brand-600 hover:bg-brand-50 disabled:text-fg-3 disabled:hover:bg-transparent">
              <Send className="size-5" />
            </button>
          </div>
          {restored && text.trim() && <p className="mt-1.5 text-[13px] text-amber-700">Unsent draft from last time — tap send to post it</p>}
          {/* 快捷短语换行排列，全部看得见；点一下填进输入框（已经打了字就接在后面，不覆盖），再点发送 */}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK.map((q) => (
              <button
                key={q}
                onClick={() => {
                  setText(text.trim() ? `${text.trimEnd()} ${q}` : q)
                  inputRef.current?.focus()
                }}
                className="min-h-8 rounded-full bg-neutral-100 px-3 text-[13px] text-fg hover:bg-neutral-200"
              >
                {q}
              </button>
            ))}
          </div>
        </section>
      </div>
    </Dialog>
  )
}

/** 在 Rocket.Chat 里引用这个任务：复制一行带链接的文字，同事点链接直接打开这个任务 */
function RcShare({ id, title, facts, me }: { id: number; title: string; facts: string; me: User }) {
  const [show, setShow] = useState(false)
  const url = `${location.origin}${location.pathname}#/task/${id}`
  const ref = `[#${id} ${title}](${url})`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ref)
      toast(`Copied a link to #${id}. Paste it in Rocket.Chat; clicking it opens this task`)
    } catch {
      setShow(true)
      toast("Couldn't copy automatically — select the text below and copy it")
    }
  }
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <button onClick={copy} className={`${btn.outline} min-h-11`}>
          <Copy className="size-4" /> Copy link for Rocket.Chat
        </button>
        <button onClick={() => setShow(!show)} aria-expanded={show} className="min-h-11 px-1 text-[13px] text-brand-600 hover:underline">
          {show ? 'Hide preview' : 'How does it look in Rocket.Chat?'}
        </button>
      </div>
      {show && (
        <div className="mt-2 rounded-xl bg-neutral-50 p-3 ring-1 ring-line">
          <p className="text-[12px] text-fg-2">How it looks in Rocket.Chat (preview — not connected yet)</p>
          <div className="mt-2 flex gap-2.5">
            <Avatar user={me} />
            <div className="min-w-0 flex-1 text-[14px]">
              <b className="font-semibold text-fg">{me.name}</b>
              <p className="mt-0.5 text-fg">
                <span className="text-brand-600 underline">#{id} {title}</span> can this be done today?
              </p>
              <div className="mt-1.5 border-l-[3px] border-brand-500 bg-white py-1.5 pr-2 pl-2.5 text-[13px]">
                <div className="font-semibold text-fg">#{id} {title}</div>
                <div className="text-fg-2">{facts}</div>
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-[12px] leading-5 text-fg-2">
            Today: the button copies the line below, which becomes a clickable link when pasted. Once connected, a bot adds the task status card shown above.
          </p>
          <code className="mt-1 block break-all rounded bg-white px-2 py-1 text-[12px] text-fg select-all ring-1 ring-line">{ref}</code>
        </div>
      )}
    </div>
  )
}
