import { Check, Clock, Highlighter, MessageSquare, Server } from 'lucide-react'
import { fmtCT, fmtRelative } from '../domain/cycle'
import { canWork, isOverdue, taskState } from '../domain/task'
import type { Task } from '../domain/types'
import { now, useMe, useStore } from '../store'
import { toast } from '../ui'
import { Avatar, UrgencyChip } from './bits'

export function useTaskActions() {
  const users = useStore((s) => s.users)
  const togglePick = useStore((s) => s.togglePick)
  const toggleDone = useStore((s) => s.toggleDone)
  const name = (id: string | null) => users.find((u) => u.id === id)?.name ?? '—'

  return {
    name,
    pick(t: Task) {
      const wasToday = taskState(t, now()) === 'today'
      togglePick(t.id)
      toast(wasToday ? `已取消圈选 #${t.id}，它回到"待处理"` : `已圈选 #${t.id}，今天做（高亮显示）`, () => togglePick(t.id))
    },
    done(t: Task) {
      const wasDone = t.doneAt !== null
      toggleDone(t.id)
      toast(
        wasDone ? `已恢复 #${t.id}，重新放回面板` : `已划掉 #${t.id}，今天留在面板上，凌晨 03:00（美中）后进入"已完成"`,
        () => toggleDone(t.id),
      )
    },
  }
}

export function TaskCard({ task: t, onOpen, showDc }: { task: Task; onOpen: () => void; showDc?: boolean }) {
  const me = useMe()
  const dcs = useStore((s) => s.dcs)
  const users = useStore((s) => s.users)
  const { name, pick, done } = useTaskActions()
  const n = now()
  const state = taskState(t, n)
  const mine = canWork(me, t)
  const overdue = isOverdue(t, n)
  const lastNote = t.notes.at(-1)
  const assignee = users.find((u) => u.id === t.assigneeId)
  const dc = dcs.find((d) => d.id === t.dcId)

  const shell =
    state === 'today'
      ? 'bg-amber-50 ring-2 ring-amber-300 shadow-[0_1px_0_0_rgb(251_191_36/0.4)]'
      : state === 'doneToday'
        ? 'bg-white/60 ring-1 ring-slate-200'
        : 'bg-white ring-1 ring-slate-200 hover:ring-slate-300'

  return (
    <article className={`group relative rounded-lg p-3 transition-shadow ${shell}`}>
      <div className="flex gap-3">
        {/* 划掉：机房本人是可点的勾选框；其他人只看状态 */}
        {mine ? (
          <button
            onClick={() => done(t)}
            aria-label={t.doneAt ? `恢复 #${t.id}` : `划掉 #${t.id}（标记完成）`}
            title={t.doneAt ? '恢复为未完成' : '划掉：标记完成'}
            className={`mt-0.5 flex size-6 sm:size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
              t.doneAt ? 'border-green-600 bg-green-600 text-white' : 'border-slate-300 hover:border-green-600 hover:bg-green-50'
            }`}
          >
            {t.doneAt && <Check className="size-3.5" strokeWidth={3} />}
          </button>
        ) : (
          <span
            className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${
              t.doneAt ? 'border-green-600 bg-green-600 text-white' : 'border-slate-200'
            }`}
          >
            {t.doneAt && <Check className="size-3.5" strokeWidth={3} />}
          </span>
        )}

        <button onClick={onOpen} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
            <span className="font-mono">#{t.id}</span>
            {showDc && dc && <span className="rounded bg-slate-100 px-1 font-medium text-slate-600">{dc.code}</span>}
            <span>
              {t.type} · {t.subType}
            </span>
            <span className="ml-auto">
              <UrgencyChip u={t.urgency} />
            </span>
          </div>

          <h3 className={`mt-1 text-sm font-medium leading-snug ${t.doneAt ? 'struck text-slate-500' : ''}`}>{t.title}</h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            {t.target && (
              <span className="inline-flex items-center gap-1">
                <Server className="size-3.5" />
                {t.target.split(' · ')[0]}
              </span>
            )}
            {t.due && !t.doneAt && (
              <span className={`inline-flex items-center gap-1 ${overdue ? 'font-medium text-red-600' : ''}`}>
                <Clock className="size-3.5" />
                {overdue ? `已逾期 ${fmtRelative(t.due, n).replace('前', '')}` : `截止 ${fmtCT(t.due)}`}
              </span>
            )}
            {t.doneAt && (
              <span className="text-green-700">
                {name(t.doneBy)} 完成于 {fmtCT(t.doneAt)}
              </span>
            )}
          </div>

          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
            <span>{name(t.creatorId)}</span>
            <span className="text-slate-400">→</span>
            {assignee ? (
              <span className="inline-flex items-center gap-1">
                <Avatar user={assignee} size="sm" />
                {assignee.name}
              </span>
            ) : (
              <span>{dc?.name} 机房</span>
            )}
          </div>

          {lastNote && (
            <p className="mt-2 flex gap-1.5 rounded bg-slate-50 px-2 py-1.5 text-xs text-slate-600">
              <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
              <span className="line-clamp-2">
                <b className="font-medium">{name(lastNote.by)}：</b>
                {lastNote.text}
              </span>
            </p>
          )}
        </button>
      </div>

      {/* 圈选：只在会改变结果时出现——机房本人、且没划掉 */}
      {mine && !t.doneAt && (
        <div className="mt-2.5 flex items-center justify-between gap-2 pl-9 sm:pl-8">
          {state === 'today' ? (
            <>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800">
                <Highlighter className="size-3.5" />
                {t.pickedBy === me.id ? '我今天做' : `${name(t.pickedBy)} 今天做`}
              </span>
              <button onClick={() => pick(t)} className="text-xs text-slate-500 underline-offset-2 hover:underline">
                取消圈选
              </button>
            </>
          ) : (
            <button
              onClick={() => pick(t)}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 sm:py-1 text-xs font-medium text-amber-800 hover:bg-amber-50"
            >
              <Highlighter className="size-3.5" />
              圈选：今天做
            </button>
          )}
        </div>
      )}
      {!mine && state === 'today' && (
        <div className="mt-2 pl-8 text-xs font-medium text-amber-800 inline-flex items-center gap-1">
          <Highlighter className="size-3.5" />
          {name(t.pickedBy)} 今天做
        </div>
      )}
    </article>
  )
}
