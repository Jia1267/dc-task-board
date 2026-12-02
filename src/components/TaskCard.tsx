import { Check, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { fmtCT, fmtRelative } from '../domain/cycle'
import { canWork, carriedOver, isOverdue, taskState } from '../domain/task'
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
      toast(wasToday ? `已把 #${t.id} 移回待处理` : `已把 #${t.id} 加入今天`, () => togglePick(t.id))
    },
    done(t: Task) {
      const wasDone = t.doneAt !== null
      toggleDone(t.id)
      toast(wasDone ? `已恢复 #${t.id}` : `已划掉 #${t.id} · 03:00 后进入已完成`, () => toggleDone(t.id))
    },
  }
}

/** 紧急程度只用文字：紧急 = 红字，高 = 深色粗体，普通 / 低 不标 */
export function UrgencyText({ t }: { t: Task }) {
  if (t.urgency === 'P1') return <span className="mr-1.5 font-bold text-red-600">紧急</span>
  if (t.urgency === 'P2') return <span className="mr-1.5 font-bold text-slate-700">高</span>
  return null
}

/**
 * 任务卡，最多两行：
 *  1. 紧急程度 + 标题（手机最多 2 行，电脑 1 行）
 *  2. 只在有内容时显示：昨天没做完 · 截止 · 指派人 · 最新备注
 * 每种状态只有一个控件：待处理 → 右侧「＋ 今天做」；今天 → 左侧勾选框（划掉）。
 */
export function TaskCard({ task: t, onOpen, showDc }: { task: Task; onOpen: () => void; showDc?: boolean }) {
  const me = useMe()
  const dcs = useStore((s) => s.dcs)
  const users = useStore((s) => s.users)
  const { name, pick, done } = useTaskActions()
  const n = now()
  const state = taskState(t, n)
  const mine = canWork(me, t)
  const isDone = t.doneAt !== null
  const overdue = isOverdue(t, n)
  const lastNote = t.notes.at(-1)
  const assignee = users.find((u) => u.id === t.assigneeId)

  const parts: ReactNode[] = []
  if (!isDone && carriedOver(t, n)) parts.push(<span key="co" className="rounded bg-slate-200/80 px-1.5 text-xs font-semibold text-slate-700">昨天没做完</span>)
  if (showDc) parts.push(<span key="dc" className="font-semibold">{dcs.find((d) => d.id === t.dcId)?.code}</span>)
  if (isDone) parts.push(<span key="dn">{name(t.doneBy).split(' ')[0]} {fmtCT(t.doneAt!).slice(6)} 划掉</span>)
  else if (t.due)
    parts.push(
      <span key="due" className={overdue ? 'font-semibold text-red-600' : ''}>
        {overdue ? `逾期 ${fmtRelative(t.due, n).replace('前', '')}` : `截止 ${fmtCT(t.due)}`}
      </span>,
    )
  if (!isDone && assignee) parts.push(<span key="as">{assignee.name}</span>)
  if (!isDone && lastNote)
    parts.push(
      <span key="nt" className="min-w-0 truncate">
        💬 {name(lastNote.by).split(' ')[0]}：{lastNote.text}
      </span>,
    )

  const checkbox = (
    <span className={`flex size-5 items-center justify-center rounded border-2 transition-colors ${isDone ? 'border-green-600 bg-green-600 text-white' : 'border-slate-400 bg-white group-hover/cb:border-brand-600'}`}>
      {isDone && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  )

  return (
    <article
      className={`flex animate-[enter_160ms_ease-out] items-start gap-2.5 rounded-md border px-3 py-2.5 ${
        isDone ? 'border-transparent' : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      {/* 左：勾选框，只在"今天"里出现，划掉后显示绿勾 */}
      {mine && (state === 'today' || state === 'doneToday') ? (
        <button
          onClick={() => done(t)}
          aria-label={isDone ? `恢复 #${t.id}` : `划掉 #${t.id}`}
          title={isDone ? '恢复为未完成' : '划掉：完成'}
          className="group/cb -m-2.5 shrink-0 p-2.5"
        >
          {checkbox}
        </button>
      ) : (
        isDone && <span className="shrink-0">{checkbox}</span>
      )}

      <button onClick={onOpen} className="min-w-0 flex-1 text-left">
        <h3 className={`line-clamp-2 text-[15px] leading-5 lg:line-clamp-1 ${isDone ? 'struck text-slate-400' : 'font-semibold text-slate-900'}`}>
          {!isDone && <UrgencyText t={t} />}
          {t.title}
        </h3>
        {parts.length > 0 && (
          <div className="mt-0.5 flex min-w-0 items-center gap-x-1.5 overflow-hidden whitespace-nowrap text-[13px] leading-5 text-slate-600 [&>*+*]:before:mr-1.5 [&>*+*]:before:text-slate-300 [&>*+*]:before:content-['·']">
            {parts}
          </div>
        )}
      </button>

      {/* 右：「＋ 今天做」，只在待处理且是本机房人员时出现 */}
      {mine && state === 'open' && (
        <button
          onClick={() => pick(t)}
          aria-label={`把 #${t.id} 加入今天`}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded border border-brand-600 px-2.5 text-[13px] font-semibold text-brand-600 transition-colors hover:bg-brand-50"
        >
          <Plus className="size-4" />
          今天做
        </button>
      )}
    </article>
  )
}
