import { Check, Pencil, Plus, Send, Undo2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { fmtCT, fmtRelative } from '../domain/cycle'
import { canEdit, canWork, carriedOver, isOverdue, taskState } from '../domain/task'
import { useMe, useNow, useStore } from '../store'
import { toast } from '../ui'
import { Avatar, Dialog, btn } from './bits'
import { UrgencyText, useTaskActions } from './TaskCard'

const QUICK = ['做了一半，明天继续', '等待备件', '需要客户确认时间', '已联系客户']

const STATE_LABEL = {
  today: { text: '今天', cls: 'bg-brand-50 text-brand-700' },
  open: { text: '待处理', cls: 'bg-slate-100 text-slate-700' },
  doneToday: { text: '今天已划掉', cls: 'bg-green-50 text-green-700' },
  archived: { text: '已完成', cls: 'bg-green-50 text-green-700' },
}

export function TaskDrawer({ id, onClose, onEdit }: { id: number; onClose: () => void; onEdit: () => void }) {
  const t = useStore((s) => s.tasks.find((x) => x.id === id))
  const users = useStore((s) => s.users)
  const dcs = useStore((s) => s.dcs)
  const addNote = useStore((s) => s.addNote)
  const me = useMe()
  const n = useNow()
  const { name, pick, done } = useTaskActions()
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  if (!t) return null

  const state = taskState(t, n)
  const mine = canWork(me, t)
  const assignee = users.find((u) => u.id === t.assigneeId)
  const dc = dcs.find((d) => d.id === t.dcId)
  const overdue = isOverdue(t, n)
  const send = () => {
    const v = text.trim()
    if (!v) return
    addNote(t.id, v)
    setText('')
    toast(`备注已添加，所有人都能看到`)
  }

  /* 一行元数据：只放有值的 */
  const meta: ReactNode[] = [
    <span key="dc">{dc?.name} 机房</span>,
    assignee && <span key="as">给 {assignee.name}</span>,
    t.due && (
      <span key="due" className={overdue ? 'font-semibold text-red-600' : ''}>
        截止 {fmtCT(t.due)}
        {overdue && '（已逾期）'}
      </span>
    ),
    <span key="by">{name(t.creatorId)} {fmtRelative(t.createdAt, n)}发布</span>,
  ].filter(Boolean)

  /* 详细字段：无边框描述列表，默认值不显示 */
  const facts: [string, ReactNode][] = [
    ['类型', t.subType === 'Other' ? t.type : `${t.type} · ${t.subType}`],
    ...(t.target ? [['对象', t.target] as [string, ReactNode]] : []),
    ...(t.quantity > 1 ? [['数量', t.quantity] as [string, ReactNode]] : []),
    ['编号', `#${t.id}`],
    ...(state === 'today' ? [['加入今天', name(t.pickedBy)] as [string, ReactNode]] : []),
    ...(t.doneAt ? [['划掉', `${name(t.doneBy)} · ${fmtCT(t.doneAt)}`] as [string, ReactNode]] : []),
  ]

  /* 底部：按状态只给一个主按钮，另一个是文字按钮 */
  let primary: ReactNode = null
  let secondary: ReactNode = null
  if (mine && state === 'open') {
    primary = (
      <button onClick={() => pick(t)} className={btn.primary}>
        <Plus className="size-4" /> 今天做
      </button>
    )
    secondary = <button onClick={() => done(t)} className={btn.text}>直接划掉</button>
  } else if (mine && state === 'today') {
    primary = (
      <button onClick={() => done(t)} className={btn.primary}>
        <Check className="size-4" /> 划掉：完成
      </button>
    )
    secondary = <button onClick={() => pick(t)} className={btn.text}>移回待处理</button>
  } else if (mine && state === 'doneToday') {
    primary = (
      <button onClick={() => done(t)} className={btn.outline}>
        <Undo2 className="size-4" /> 撤销划掉
      </button>
    )
  }

  return (
    <Dialog
      onClose={onClose}
      title={
        <span className="flex items-center gap-2 text-base">
          <span className={`rounded px-2 py-0.5 text-[13px] font-semibold ${STATE_LABEL[state].cls}`}>{STATE_LABEL[state].text}</span>
          {carriedOver(t, n) && <span className="rounded bg-slate-200/80 px-2 py-0.5 text-[13px] font-semibold text-slate-700">昨天没做完</span>}
        </span>
      }
      footer={
        primary || canEdit(me, t) ? (
          <>
            {canEdit(me, t) && (
              <button onClick={onEdit} className={btn.text}>
                <Pencil className="size-4" /> 修改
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
          <h2 className={`text-xl leading-snug ${t.doneAt ? 'struck text-slate-500' : 'font-semibold text-slate-900'}`}>
            {!t.doneAt && <UrgencyText t={t} />}
            {t.title}
          </h2>
          <p className="mt-1.5 flex flex-wrap gap-x-1.5 text-[13px] text-slate-600 [&>*+*]:before:mr-1.5 [&>*+*]:before:text-slate-300 [&>*+*]:before:content-['·']">{meta}</p>
          {!mine && state !== 'archived' && <p className="mt-2 text-[13px] text-slate-500">由 {dc?.name} 机房同事加入今天和划掉；你可以写备注。</p>}
        </div>

        {t.description && <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">{t.description}</p>}

        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-t border-slate-100 pt-4 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-[13px] text-slate-500">{k}</dt>
              <dd className="text-slate-800">{v}</dd>
            </div>
          ))}
        </dl>

        <section>
          <h3 className="text-sm font-bold text-slate-900">
            备注 <span className="font-semibold text-slate-500">{t.notes.length}</span>
          </h3>
          {t.notes.length > 0 && (
            <ol className="mt-3 space-y-3">
              {t.notes.map((note) => {
                const u = users.find((x) => x.id === note.by)
                return (
                  <li key={note.id} className="flex gap-3">
                    <Avatar user={u} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] text-slate-500">
                        <b className="font-semibold text-slate-800">{u?.name}</b> · {fmtCT(note.at)}
                      </div>
                      <p className="mt-0.5 text-[15px] text-slate-800">{note.text}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}

          <div className="mt-3 rounded-md border border-slate-300 focus-within:border-brand-600 focus-within:ring-1 focus-within:ring-brand-600">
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
              placeholder="写备注：进度、遇到的问题…（Enter 发送）"
              className="block w-full resize-none rounded-t-md bg-transparent px-3 py-2 text-[15px] outline-none placeholder:text-slate-400"
            />
            <div className="flex items-center gap-2 border-t border-slate-100 px-2 py-1.5">
              <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto">
                {QUICK.map((q) => (
                  <button
                    key={q}
                    onClick={() => {
                      setText(q)
                      inputRef.current?.focus()
                    }}
                    className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-200"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <button onClick={send} disabled={!text.trim()} className={`${btn.outline} shrink-0 px-3 py-1.5`}>
                <Send className="size-4" /> 发送
              </button>
            </div>
          </div>
        </section>
      </div>
    </Dialog>
  )
}
