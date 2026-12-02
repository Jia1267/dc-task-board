import { Check, Highlighter, Pencil, Send, Undo2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { fmtCT, fmtRelative } from '../domain/cycle'
import { canEdit, canWork, isOverdue, taskState } from '../domain/task'
import { useMe, useNow, useStore } from '../store'
import { toast } from '../ui'
import { Avatar, Dialog, OField, UrgencyChip, btn } from './bits'
import { useTaskActions } from './TaskCard'

const QUICK = ['做了一半，明天继续', '等待备件', '需要客户确认时间', '已联系客户']

const STATE_LABEL = {
  today: { text: '今天做', cls: 'bg-amber-100 text-amber-800 ring-amber-300' },
  open: { text: '待处理', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
  doneToday: { text: '今天已划掉', cls: 'bg-green-50 text-green-700 ring-green-200' },
  archived: { text: '已完成', cls: 'bg-green-50 text-green-700 ring-green-200' },
}

/** 只读的描边字段，跟公司任务弹窗的字段长得一样 */
function RO({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <OField label={label} readOnly className={className}>
      <div className="min-h-6 py-0.5 text-[15px] text-slate-800">{children}</div>
    </OField>
  )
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
    toast(`备注已添加到 #${t.id}，所有人都能看到`)
  }

  return (
    <Dialog
      wide
      onClose={onClose}
      title={
        <span className="flex items-center gap-3">
          任务 #{t.id}
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${STATE_LABEL[state].cls}`}>{STATE_LABEL[state].text}</span>
        </span>
      }
      footer={
        <>
          <button onClick={onClose} className={btn.text}>关闭</button>
          {canEdit(me, t) && (
            <button onClick={onEdit} className={btn.text}>
              <Pencil className="size-4" /> 修改
            </button>
          )}
          {/* 主要操作：只给能改变结果的人 */}
          {mine && state !== 'archived' && (
            <div className="ml-auto flex gap-2">
              {!t.doneAt && (
                <button onClick={() => pick(t)} className={state === 'today' ? btn.outline : `${btn.outline} border-amber-400 text-amber-800 hover:bg-amber-50`}>
                  <Highlighter className="size-4" />
                  <span className="hidden sm:inline">{state === 'today' ? '取消圈选' : '圈选：今天做'}</span>
                  <span className="sm:hidden">{state === 'today' ? '取消' : '圈选'}</span>
                </button>
              )}
              <button onClick={() => done(t)} className={t.doneAt ? btn.outline : btn.success}>
                {t.doneAt ? <Undo2 className="size-4" /> : <Check className="size-4" />}
                {t.doneAt ? '撤销划掉' : '划掉：完成'}
              </button>
            </div>
          )}
        </>
      }
    >
      <div className="space-y-5 p-5 sm:p-6">
        {!mine && state !== 'archived' && (
          <p className="rounded bg-link-50 px-3 py-2 text-sm text-link-600">只有 {dc?.name} 机房的同事可以圈选和划掉这个任务；你可以在下面写备注。</p>
        )}

        <h2 className={`text-xl font-semibold leading-snug ${t.doneAt ? 'struck text-slate-500' : 'text-slate-800'}`}>{t.title}</h2>

        <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
          <RO label="类型">{t.type}</RO>
          <RO label="子类型">{t.subType}</RO>
          <RO label="紧急程度"><UrgencyChip u={t.urgency} /></RO>
          <RO label="数据中心">{dc?.name}（{dc?.code}）</RO>
          <RO label="发布人">{name(t.creatorId)}</RO>
          <RO label="指派给">
            {assignee ? (
              <span className="inline-flex items-center gap-1.5">
                <Avatar user={assignee} size="sm" />
                {assignee.name}
              </span>
            ) : (
              `${dc?.name} 机房（任何人）`
            )}
          </RO>
          <RO label="截止时间（CT）">
            {t.due ? <span className={overdue ? 'font-semibold text-red-600' : ''}>{fmtCT(t.due)}{overdue && ' · 已逾期'}</span> : <span className="text-slate-400">未设置</span>}
          </RO>
          <RO label="数量">{t.quantity}</RO>
          <RO label="发布时间（CT）">{fmtCT(t.createdAt)}</RO>
          {t.target && <RO label="对象" className="col-span-2 sm:col-span-3">{t.target}</RO>}
          {state === 'today' && <RO label="圈选" className="col-span-2 sm:col-span-3"><span className="text-amber-800">{name(t.pickedBy)} · 今天做</span></RO>}
          {t.doneAt && <RO label="完成" className="col-span-2 sm:col-span-3"><span className="text-green-700">{name(t.doneBy)} · {fmtCT(t.doneAt)}</span></RO>}
        </div>

        {t.description && (
          <RO label="说明">
            <p className="whitespace-pre-wrap py-1 text-[15px] leading-relaxed">{t.description}</p>
          </RO>
        )}

        <section>
          <h3 className="text-sm font-semibold text-slate-700">备注 <span className="font-normal text-slate-400">· {t.notes.length}</span></h3>
          {t.notes.length === 0 ? (
            <p className="mt-2 text-sm text-slate-400">还没有备注。做了一半、等备件之类的进度可以写在这里。</p>
          ) : (
            <ol className="mt-3 space-y-3">
              {t.notes.map((note) => {
                const u = users.find((x) => x.id === note.by)
                return (
                  <li key={note.id} className="flex gap-3">
                    <Avatar user={u} />
                    <div className="min-w-0 flex-1 rounded-md bg-slate-50 px-3 py-2">
                      <div className="text-xs text-slate-500">
                        <b className="font-semibold text-slate-700">{u?.name}</b> · {fmtCT(note.at)} · {fmtRelative(note.at, n)}
                      </div>
                      <p className="mt-0.5 text-sm text-slate-800">{note.text}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}

          <div className="mt-4 rounded-md border border-slate-300 focus-within:border-brand-600 focus-within:ring-1 focus-within:ring-brand-600">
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
              placeholder="写备注，例如进度、遇到的问题…（Enter 发送）"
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
                    className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-200"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <button onClick={send} disabled={!text.trim()} className={`${btn.primary} shrink-0 px-3 py-1.5`}>
                <Send className="size-4" /> 发送
              </button>
            </div>
          </div>
        </section>
      </div>
    </Dialog>
  )
}
