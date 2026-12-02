import { Check, Highlighter, MessageSquare } from 'lucide-react'
import type { ReactNode } from 'react'
import { fmtCT, fmtRelative } from '../domain/cycle'
import { URGENCY, canWork, isOverdue, taskState } from '../domain/task'
import type { Task } from '../domain/types'
import { now, useMe, useStore } from '../store'
import { toast } from '../ui'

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

/**
 * 紧凑任务卡：2–3 行。
 *  第 1 行：完成圈 + 标题 + 圈选按钮
 *  第 2 行：紧急程度 · 编号 · 对象 · 截止 · 指派给
 *  第 3 行（有才显示）：最新一条备注，单行
 * 其余信息点开看详情。
 */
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
  const u = URGENCY[t.urgency]

  const shell =
    state === 'today'
      ? 'bg-amber-50 ring-2 ring-amber-400/70'
      : isDone
        ? 'bg-slate-50 ring-1 ring-slate-200'
        : 'bg-white shadow-card ring-1 ring-slate-200/70 hover:shadow-raised'

  const meta: ReactNode[] = []
  if (!isDone) meta.push(<span key="u" className="inline-flex items-center gap-1 font-semibold"><span className={`size-2 rounded-full ${u.dot}`} />{u.label}</span>)
  meta.push(<span key="id" className="tabular-nums text-slate-400">#{t.id}</span>)
  if (showDc && dc) meta.push(<span key="dc" className="font-semibold text-slate-600">{dc.code}</span>)
  if (t.target) meta.push(<span key="tg" className="truncate">{t.target.split(' · ')[0]}</span>)
  if (isDone) meta.push(<span key="dn" className="text-green-700">{name(t.doneBy)} {fmtCT(t.doneAt!).slice(6)} 完成</span>)
  else if (t.due)
    meta.push(
      <span key="due" className={overdue ? 'font-semibold text-red-600' : ''}>
        {overdue ? `逾期 ${fmtRelative(t.due, n).replace('前', '')}` : `截止 ${fmtCT(t.due)}`}
      </span>,
    )
  if (!isDone) meta.push(<span key="as" className="text-slate-600">→ {assignee ? assignee.name : `${dc?.code} 机房`}</span>)
  if (state === 'today' && !mine) meta.push(<span key="pk" className="font-semibold text-amber-800">{name(t.pickedBy)} 今天做</span>)

  return (
    <article className={`relative flex items-start gap-2.5 rounded-md py-2.5 pr-2.5 pl-3 transition-shadow ${shell}`}>
      {!isDone && <span className={`absolute inset-y-0 left-0 w-1 rounded-l-md ${u.dot}`} />}

      {/* 划掉：机房本人是可点的勾选框；其他人只看状态 */}
      {mine ? (
        <button
          onClick={() => done(t)}
          aria-label={isDone ? `恢复 #${t.id}` : `划掉 #${t.id}（标记完成）`}
          title={isDone ? '恢复为未完成' : '划掉：标记完成'}
          className="-m-1.5 shrink-0 p-1.5"
        >
          <span className={`flex size-5 items-center justify-center rounded-full border-2 transition-colors ${isDone ? 'border-green-600 bg-green-600 text-white' : 'border-slate-300 bg-white hover:border-green-600 hover:bg-green-50'}`}>
            {isDone && <Check className="size-3.5" strokeWidth={3} />}
          </span>
        </button>
      ) : (
        <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${isDone ? 'border-green-600 bg-green-600 text-white' : 'border-slate-200 bg-white'}`}>
          {isDone && <Check className="size-3.5" strokeWidth={3} />}
        </span>
      )}

      <button onClick={onOpen} className="min-w-0 flex-1 text-left">
        <h3 className={`line-clamp-2 text-[15px] font-semibold leading-5 ${isDone ? 'struck font-medium text-slate-500' : 'text-slate-800'}`}>{t.title}</h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-4 text-slate-500 [&>*+*]:before:mr-2 [&>*+*]:before:text-slate-300 [&>*+*]:before:content-['·']">
          {meta}
        </div>
        {lastNote && !isDone && (
          <p className="mt-1 flex items-center gap-1 text-xs leading-4 text-slate-500">
            <MessageSquare className="size-3 shrink-0 text-slate-400" />
            <span className="truncate">
              <b className="font-semibold text-slate-600">{name(lastNote.by).split(' ')[0]}：</b>
              {lastNote.text}
            </span>
            {t.notes.length > 1 && <span className="shrink-0 text-slate-400">+{t.notes.length - 1}</span>}
          </p>
        )}
      </button>

      {/* 圈选：只在会改变结果时出现——机房本人、且没划掉 */}
      {mine && !isDone && (
        <button
          onClick={() => pick(t)}
          aria-pressed={state === 'today'}
          aria-label={state === 'today' ? `取消圈选 #${t.id}` : `圈选 #${t.id}：今天做`}
          title={state === 'today' ? '已圈选今天做，点击取消' : '圈选：今天做'}
          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded px-2 text-xs font-semibold transition-colors ${
            state === 'today' ? 'bg-amber-400 text-amber-950 hover:bg-amber-300' : 'text-amber-700 ring-1 ring-amber-300 hover:bg-amber-50'
          }`}
        >
          <Highlighter className="size-3.5" />
          {state === 'today' ? '今天做' : '圈选'}
        </button>
      )}
    </article>
  )
}
