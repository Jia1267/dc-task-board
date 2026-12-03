import { Check, MessageSquare, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { fmtIn, fmtRelative, tzAbbr } from '../domain/cycle'
import { canWork, carriedOver, isNew, taskState } from '../domain/task'
import type { DataCenter, Task } from '../domain/types'
import { now, useMe, useStore } from '../store'
import { moving, short, toast, useMotion } from '../ui'

const EMPTY: number[] = []
const HOUR = 3_600_000

export function useTaskActions() {
  const users = useStore((s) => s.users)
  const togglePick = useStore((s) => s.togglePick)
  const restorePick = useStore((s) => s.restorePick)
  const toggleDone = useStore((s) => s.toggleDone)
  const name = (id: string | null) => users.find((u) => u.id === id)?.name ?? '—'

  return {
    name,
    pick(t: Task) {
      const wasToday = taskState(t, now()) === 'today'
      // 从待处理加入今天：这一行原位停一下再走，期间的第二下点击被忽略
      if (!wasToday && !moving(t.id, { from: 'open', carried: carriedOver(t, now()) })) return
      togglePick(t.id)
      toast(wasToday ? `已把${short(t.title)}移回待处理` : `已把${short(t.title)}加入今天`, () => restorePick(t.id, t.pickedCycle, t.pickedBy))
    },
    done(t: Task) {
      const wasDone = t.doneAt !== null
      if (!wasDone && taskState(t, now()) === 'today' && !moving(t.id, { from: 'today' })) return
      toggleDone(t.id)
      toast(wasDone ? `已恢复${short(t.title)}` : `已划掉${short(t.title)} · 03:00 后进入已完成`, () => toggleDone(t.id))
    },
  }
}

/** 紧急程度只用文字：紧急 = 红色粗体，高 = 深色粗体，普通 / 低 不标 */
export function UrgencyText({ t }: { t: Task }) {
  if (t.urgency === 'P1') return <span className="mr-1.5 font-semibold text-danger">紧急</span>
  if (t.urgency === 'P2') return <span className="mr-1.5 text-fg-2">高 ·</span>
  return null
}

/** 截止时间：按任务所在机房的当地时间并写明时区；6 小时内改说还剩多久；过了说逾期多久 */
export function dueLabel(due: number, n: number, dc?: DataCenter): { text: string; cls: string } {
  const left = due - n
  if (left < 0) return { text: `逾期 ${fmtRelative(due, n).replace('前', '')}`, cls: 'font-semibold text-danger' }
  if (left <= 6 * HOUR) {
    const text = left >= HOUR ? `还剩 ${Math.round(left / HOUR)} 小时` : `还剩 ${Math.max(1, Math.round(left / 60_000))} 分钟`
    // 只有 2 小时内才标红；红色留给真的来不及的
    return { text, cls: left <= 2 * HOUR ? 'text-danger' : 'text-fg' }
  }
  const tz = dc?.tz ?? 'America/Chicago'
  return { text: `截止 ${fmtIn(due, tz)} ${tzAbbr(tz)}`, cls: '' }
}

/**
 * 任务行（Material 列表：一行一线，不是独立卡片），最多两行：
 *  1. 新任务紫点 + 紧急程度 + 标题（手机最多 2 行，电脑 1 行）
 *  2. 编号 · 截止 · 指派人 · 最新备注
 * 每种状态只有一个控件：待处理 → 右侧「＋ 今天做」；今天 → 左侧整列是勾选热区。
 * mode="mine"：给发任务的人看，右侧不放控件，直接写进展。
 */
export function TaskCard({ task: t, onOpen, showDc, mode = 'board' }: { task: Task; onOpen: () => void; showDc?: boolean; mode?: 'board' | 'mine' }) {
  const me = useMe()
  const dcs = useStore((s) => s.dcs)
  const users = useStore((s) => s.users)
  const opened = useStore((s) => s.opened[s.currentUserId ?? ''] ?? EMPTY)
  const ghost = useMotion((s) => s.ghosts[t.id])
  const arrived = useMotion((s) => s.arrived.includes(t.id))
  const { name, pick, done } = useTaskActions()
  const n = now()
  const state = taskState(t, n)
  const dc = dcs.find((d) => d.id === t.dcId)
  const mine = mode === 'board' && canWork(me, t)
  const isDone = t.doneAt !== null
  const lastNote = t.notes.at(-1)
  const assignee = users.find((u) => u.id === t.assigneeId)
  const first = (id: string | null) => name(id).split(' ')[0]
  /** 刚点了「＋ 今天做」、还停在待处理原位的行 */
  const leavingOpen = ghost?.from === 'open'

  // 编号放最前：在 Rocket.Chat 里说「#12088」时，一眼能对上
  const parts: ReactNode[] = [<span key="id" className="tabular-nums text-fg-3">#{t.id}</span>]
  if (showDc) parts.push(<span key="dc" className="font-semibold">{dc?.code}</span>)
  if (isDone) parts.push(<span key="dn">{first(t.doneBy)} {fmtIn(t.doneAt!, dc?.tz ?? 'America/Chicago').slice(6)} 划掉</span>)
  else if (t.due) {
    const d = dueLabel(t.due, n, dc)
    parts.push(<span key="due" className={d.cls}>{d.text}</span>)
  }
  if (!isDone && assignee)
    parts.push(assignee.id === me.id ? <span key="as" className="text-brand-700">给我</span> : <span key="as">{assignee.name}</span>)
  if (!isDone && lastNote && mode === 'board')
    parts.push(
      <span key="nt" className="inline-flex min-w-0 items-center gap-1">
        <MessageSquare className="size-3.5 shrink-0 text-fg-2" />
        <span className="truncate">{first(lastNote.by)}：{lastNote.text}</span>
      </span>,
    )

  const checkbox = (
    <span className={`flex size-[22px] items-center justify-center rounded border-2 transition-colors ${isDone ? 'border-green-600 bg-green-600 text-white' : 'border-fg-2 bg-white group-hover/cb:border-brand-600'}`}>
      {isDone && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  )
  const showCheck = mine && !leavingOpen && (state === 'today' || state === 'doneToday')

  let left: ReactNode = null
  if (showCheck)
    left = (
      <button
        onClick={() => done(t)}
        aria-label={isDone ? `恢复：${t.title}` : `划掉：${t.title}`}
        title={isDone ? '恢复为未完成' : '划掉：完成'}
        className="group/cb flex w-12 shrink-0 items-center justify-center self-stretch"
      >
        {checkbox}
      </button>
    )
  else if (isDone && mode === 'board') left = <span className="flex w-12 shrink-0 items-center justify-center">{checkbox}</span>

  let right: ReactNode = null
  if (leavingOpen) right = <span className="shrink-0 self-center pr-3 text-[13px] font-semibold text-brand-700">✓ 已加入今天</span>
  else if (mine && state === 'open')
    right = (
      <button onClick={() => pick(t)} aria-label={`把${short(t.title)}加入今天`} className="group/add flex min-h-11 min-w-[88px] shrink-0 items-center justify-center self-center pr-2">
        <span className="inline-flex h-8 items-center gap-1 rounded border border-brand-600 px-2.5 text-[13px] font-semibold text-brand-600 transition-colors group-hover/add:bg-brand-50">
          <Plus className="size-4" />
          今天做
        </span>
      </button>
    )
  else if (mode === 'mine') right = <MineStatus t={t} state={state} first={first} />

  const row = (
    <article
      className={`flex min-h-11 items-stretch gap-1 ${leavingOpen ? 'pointer-events-none bg-brand-50' : 'hover:bg-black/[0.03]'} ${arrived ? 'animate-[arrive_700ms_ease-out]' : ''}`}
    >
      {left}
      <button onClick={onOpen} className={`min-w-0 flex-1 py-1.5 text-left sm:py-2 ${left ? '' : 'pl-3'} ${right ? '' : 'pr-3'}`}>
        <h3 className={`line-clamp-2 text-[15px] leading-5 lg:line-clamp-1 ${isDone ? 'struck text-fg-2' : 'text-fg'}`}>
          {!isDone && isNew(t, me, opened, n) && (
            <span title="今天新发布，你还没打开过" className="mr-1.5 inline-block -translate-y-px rounded bg-brand-50 px-1 text-[11px] leading-4 text-brand-700 ring-1 ring-brand-100">
              新
            </span>
          )}
          {!isDone && <UrgencyText t={t} />}
          {t.title}
        </h3>
        <div className="mt-0.5 flex min-w-0 items-center gap-x-1.5 overflow-hidden whitespace-nowrap text-[13px] leading-5 text-fg-2 [&>*+*]:before:mr-1.5 [&>*+*]:before:text-fg-3 [&>*+*]:before:content-['·']">
          {parts}
        </div>
      </button>
      {right}
    </article>
  )

  // 原位停留后收起，再出现在新位置
  return ghost ? <div className="overflow-hidden animate-[leave_200ms_ease-in_500ms_forwards]">{row}</div> : row
}

/** 「我发的」里每行右侧：进展只用文字 */
function MineStatus({ t, state, first }: { t: Task; state: ReturnType<typeof taskState>; first: (id: string | null) => string }) {
  // 过了 03:00 的"open"分三种：之前有人加入过但没做完 / 指派了人还没加入 / 真的没人领
  const [text, cls] =
    state === 'open'
      ? t.pickedBy
        ? [`${first(t.pickedBy)} ${carriedOver(t, now()) ? '昨天' : '之前'}加入，没做完`, 'font-semibold text-amber-700']
        : t.assigneeId
          ? ['还没加入今天', 'text-fg-2']
          : ['还没人领', 'text-fg-2']
      : state === 'today'
        ? [`${first(t.pickedBy)} 已加入今天`, 'font-semibold text-brand-700']
        : state === 'doneToday'
          ? [`${first(t.doneBy)} 已划掉`, 'font-semibold text-green-700']
          : ['已完成', 'text-green-700']
  return <span className={`shrink-0 self-center pr-3 text-right text-[13px] ${cls}`}>{text}</span>
}
