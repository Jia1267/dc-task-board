import { Check, Highlighter, Pencil, Send, Undo2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { fmtCT, fmtRelative } from '../domain/cycle'
import { canEdit, canWork, isOverdue, taskState } from '../domain/task'
import { useMe, useNow, useStore } from '../store'
import { toast } from '../ui'
import { Avatar, Sheet, UrgencyChip, btn, inputCls } from './bits'
import { useTaskActions } from './TaskCard'

const QUICK = ['做了一半，明天继续', '等待备件', '需要客户确认时间', '已联系客户']

const STATE_LABEL = {
  today: { text: '今天做（已圈选）', cls: 'bg-amber-100 text-amber-800' },
  open: { text: '待处理', cls: 'bg-slate-100 text-slate-700' },
  doneToday: { text: '今天已划掉 · 03:00 后归档', cls: 'bg-green-100 text-green-800' },
  archived: { text: '已完成', cls: 'bg-green-100 text-green-800' },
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
  const inputRef = useRef<HTMLInputElement>(null)
  if (!t) return null

  const state = taskState(t, n)
  const mine = canWork(me, t)
  const assignee = users.find((u) => u.id === t.assigneeId)
  const dc = dcs.find((d) => d.id === t.dcId)
  const send = () => {
    const v = text.trim()
    if (!v) return
    addNote(t.id, v)
    setText('')
    toast(`备注已添加到 #${t.id}，所有人都能看到`)
  }

  const row = (k: string, v: React.ReactNode) => (
    <div className="flex gap-3 py-1.5 text-sm">
      <dt className="w-20 shrink-0 text-slate-500">{k}</dt>
      <dd className="min-w-0 flex-1">{v}</dd>
    </div>
  )

  return (
    <Sheet
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <span className="font-mono text-slate-500">#{t.id}</span>
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATE_LABEL[state].cls}`}>{STATE_LABEL[state].text}</span>
        </span>
      }
      footer={
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {QUICK.map((q) => (
              <button key={q} onClick={() => { setText(q); inputRef.current?.focus() }} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50">
                {q}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && send()}
              placeholder="写备注，例如进度、遇到的问题…"
              className={inputCls}
            />
            <button onClick={send} disabled={!text.trim()} className={`${btn.primary} shrink-0 whitespace-nowrap`}>
              <Send className="size-4" />
              <span className="hidden sm:inline">发送</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="p-5">
        <div className="flex items-start gap-2">
          <h2 className={`flex-1 text-lg font-semibold leading-snug ${t.doneAt ? 'struck text-slate-500' : ''}`}>{t.title}</h2>
          {canEdit(me, t) && (
            <button onClick={onEdit} className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title="修改任务" aria-label="修改任务">
              <Pencil className="size-4" />
            </button>
          )}
        </div>

        {/* 主要操作：只给能改变结果的人 */}
        {mine && state !== 'archived' && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            {!t.doneAt && (
              <button
                onClick={() => pick(t)}
                className={`${btn.ghost} ${state === 'today' ? '' : 'border-amber-300 text-amber-800 hover:bg-amber-50'}`}
              >
                <Highlighter className="size-4" />
                {state === 'today' ? '取消圈选' : '圈选：今天做'}
              </button>
            )}
            <button onClick={() => done(t)} className={`${t.doneAt ? btn.ghost : 'inline-flex items-center justify-center gap-1.5 rounded-md bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700'} ${t.doneAt ? 'col-span-2' : ''}`}>
              {t.doneAt ? <Undo2 className="size-4" /> : <Check className="size-4" />}
              {t.doneAt ? '撤销划掉' : '划掉：完成'}
            </button>
          </div>
        )}
        {!mine && state !== 'archived' && (
          <p className="mt-3 text-xs text-slate-500">只有 {dc?.name} 机房的同事可以圈选和划掉这个任务；你可以在下面写备注。</p>
        )}

        <dl className="mt-4 divide-y divide-slate-100 border-y border-slate-100">
          {row('紧急程度', <UrgencyChip u={t.urgency} />)}
          {row('类型', `${t.type} · ${t.subType}`)}
          {row('数据中心', `${dc?.name}（${dc?.code}）`)}
          {row(
            '发布 → 给',
            <span className="inline-flex flex-wrap items-center gap-1.5">
              {name(t.creatorId)} <span className="text-slate-400">→</span>
              {assignee ? (
                <>
                  <Avatar user={assignee} size="sm" />
                  {assignee.name}
                </>
              ) : (
                `${dc?.name} 机房（任何人）`
              )}
            </span>,
          )}
          {row('发布时间', `${fmtCT(t.createdAt)}（${fmtRelative(t.createdAt, n)}）`)}
          {row(
            '截止时间',
            t.due ? (
              <span className={isOverdue(t, n) ? 'font-medium text-red-600' : ''}>
                {fmtCT(t.due)}
                {isOverdue(t, n) && ' · 已逾期'}
              </span>
            ) : (
              <span className="text-slate-400">未设置</span>
            ),
          )}
          {t.target && row('对象', t.target)}
          {row('数量', t.quantity)}
          {state === 'today' && row('圈选', `${name(t.pickedBy)} · 今天`)}
          {t.doneAt && row('完成', `${name(t.doneBy)} · ${fmtCT(t.doneAt)}`)}
        </dl>
        <p className="mt-1 text-[11px] text-slate-400">时间均为美中时间（CT）</p>

        {t.description && (
          <section className="mt-5">
            <h3 className="text-xs font-medium text-slate-500">说明</h3>
            <p className="mt-1.5 whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm leading-relaxed">{t.description}</p>
          </section>
        )}

        <section className="mt-5">
          <h3 className="text-xs font-medium text-slate-500">备注 · {t.notes.length}</h3>
          {t.notes.length === 0 ? (
            <p className="mt-2 text-sm text-slate-400">还没有备注。做了一半、等备件之类的进度可以写在这里。</p>
          ) : (
            <ol className="mt-2 space-y-3">
              {t.notes.map((note) => {
                const u = users.find((x) => x.id === note.by)
                return (
                  <li key={note.id} className="flex gap-2.5">
                    <Avatar user={u} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-slate-500">
                        <b className="font-medium text-slate-700">{u?.name}</b> · {fmtCT(note.at)}
                      </div>
                      <p className="mt-0.5 text-sm">{note.text}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </section>
      </div>
    </Sheet>
  )
}
