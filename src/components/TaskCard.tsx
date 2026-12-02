import { Check, Clock, Highlighter, MessageSquare, Server } from 'lucide-react'
import { fmtCT, fmtRelative } from '../domain/cycle'
import { URGENCY, canWork, isOverdue, taskState } from '../domain/task'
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
  const isDone = t.doneAt !== null

  const shell =
    state === 'today'
      ? 'bg-amber-50 ring-2 ring-amber-400/70 shadow-card'
      : isDone
        ? 'bg-slate-50 ring-1 ring-slate-200'
        : 'bg-white shadow-card ring-1 ring-slate-200/70 hover:shadow-raised'

  return (
    <article className={`group relative overflow-hidden rounded-md transition-shadow ${shell}`}>
      {/* 左侧色条 = 紧急程度 */}
      {!isDone && <span className={`absolute inset-y-0 left-0 w-1 ${URGENCY[t.urgency].dot}`} />}

      <div className="flex gap-3 p-3.5 pl-4">
        {/* 划掉：机房本人是可点的勾选框；其他人只看状态 */}
        {mine ? (
          <button
            onClick={() => done(t)}
            aria-label={isDone ? `恢复 #${t.id}` : `划掉 #${t.id}（标记完成）`}
            title={isDone ? '恢复为未完成' : '划掉：标记完成'}
            className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors sm:size-5 ${
              isDone ? 'border-green-600 bg-green-600 text-white' : 'border-slate-300 bg-white hover:border-green-600 hover:bg-green-50'
            }`}
          >
            {isDone && <Check className="size-3.5" strokeWidth={3} />}
          </button>
        ) : (
          <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${isDone ? 'border-green-600 bg-green-600 text-white' : 'border-slate-200 bg-white'}`}>
            {isDone && <Check className="size-3.5" strokeWidth={3} />}
          </span>
        )}

        <button onClick={onOpen} className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold tabular-nums text-slate-400">#{t.id}</span>
            {showDc && dc && <span className="rounded bg-slate-200/70 px-1.5 font-semibold text-slate-600">{dc.code}</span>}
            <span className="truncate">
              {t.type} · {t.subType}
            </span>
            {!isDone && (
              <span className="ml-auto shrink-0">
                <UrgencyChip u={t.urgency} />
              </span>
            )}
          </div>

          <h3 className={`mt-1 text-[15px] font-semibold leading-snug ${isDone ? 'struck font-medium text-slate-500' : 'text-slate-800'}`}>{t.title}</h3>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            {t.target && (
              <span className="inline-flex items-center gap-1">
                <Server className="size-3.5" />
                {t.target.split(' · ')[0]}
              </span>
            )}
            {t.due && !isDone && (
              <span className={`inline-flex items-center gap-1 ${overdue ? 'rounded bg-red-50 px-1 font-semibold text-red-600' : ''}`}>
                <Clock className="size-3.5" />
                {overdue ? `已逾期 ${fmtRelative(t.due, n).replace('前', '')}` : `截止 ${fmtCT(t.due)}`}
              </span>
            )}
            {isDone && (
              <span className="inline-flex items-center gap-1 text-green-700">
                <Check className="size-3.5" />
                {name(t.doneBy)} · {fmtCT(t.doneAt!)}
              </span>
            )}
          </div>

          <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500">
            <span className="text-slate-700">{name(t.creatorId)}</span>
            <span className="text-slate-300">→</span>
            {assignee ? (
              <span className="inline-flex items-center gap-1 text-slate-700">
                <Avatar user={assignee} size="sm" />
                {assignee.name}
              </span>
            ) : (
              <span className="text-slate-700">{dc?.name} 机房</span>
            )}
            {t.notes.length > 0 && (
              <span className="ml-auto inline-flex items-center gap-1 text-slate-400">
                <MessageSquare className="size-3.5" />
                {t.notes.length}
              </span>
            )}
          </div>

          {lastNote && !isDone && (
            <p className="mt-2 line-clamp-2 border-l-2 border-slate-300 pl-2 text-xs text-slate-600">
              <b className="font-semibold">{name(lastNote.by)}：</b>
              {lastNote.text}
            </p>
          )}
        </button>
      </div>

      {/* 圈选：只在会改变结果时出现——机房本人、且没划掉 */}
      {!isDone && (mine || state === 'today') && (
        <div className={`flex items-center justify-between gap-2 border-t px-4 py-2 ${state === 'today' ? 'border-amber-200 bg-amber-100/60' : 'border-slate-100'}`}>
          {state === 'today' ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
              <Highlighter className="size-3.5" />
              {t.pickedBy === me.id ? '我今天做' : `${name(t.pickedBy)} 今天做`}
            </span>
          ) : (
            <span className="text-xs text-slate-400">今天能完成吗？</span>
          )}
          {mine &&
            (state === 'today' ? (
              <button onClick={() => pick(t)} className="rounded px-2 py-1 text-xs font-semibold text-amber-900/70 hover:bg-amber-200/60">
                取消圈选
              </button>
            ) : (
              <button onClick={() => pick(t)} className="inline-flex items-center gap-1 rounded bg-amber-400 px-3 py-1.5 text-xs font-semibold text-amber-950 shadow-sm hover:bg-amber-300 sm:py-1">
                <Highlighter className="size-3.5" />
                圈选：今天做
              </button>
            ))}
        </div>
      )}
    </article>
  )
}
