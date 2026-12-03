import { cycleOf, cycleStart } from './cycle'
import type { Task, TaskState, Urgency, User } from './types'

export function taskState(t: Task, now: number): TaskState {
  const cycle = cycleOf(now)
  if (t.doneAt !== null) return cycleOf(t.doneAt) === cycle ? 'doneToday' : 'archived'
  return t.pickedCycle === cycle ? 'today' : 'open'
}

/** 前一个周期加入了今天、但没做完，03:00 后回到待处理 */
export function carriedOver(t: Task, now: number): boolean {
  return t.doneAt === null && t.pickedCycle !== null && t.pickedCycle === cycleOf(cycleStart(now) - 1)
}

export function isOverdue(t: Task, now: number): boolean {
  return t.doneAt === null && t.due !== null && t.due < now
}

/** 今天（03:00 之后）新发布的、别人发的、我还没打开过的 */
export function isNew(t: Task, me: User, seen: number[], now: number): boolean {
  return t.doneAt === null && t.creatorId !== me.id && t.createdAt >= cycleStart(now) && !seen.includes(t.id)
}

/** 只有该数据中心的机房人员可以加入今天和划掉 */
export function canWork(user: User, t: Task): boolean {
  return user.role === 'tech' && user.dcId === t.dcId
}

/** 发布人和管理员可以修改任务 */
export function canEdit(user: User, t: Task): boolean {
  return user.role === 'admin' || user.id === t.creatorId
}

export const URGENCY: Record<Urgency, { label: string; dot: string; chip: string; rank: number }> = {
  P1: { label: 'Urgent', dot: 'bg-red-600', chip: 'bg-red-50 text-red-700 ring-red-200', rank: 0 },
  P2: { label: 'High', dot: 'bg-orange-500', chip: 'bg-orange-50 text-orange-700 ring-orange-200', rank: 1 },
  P3: { label: 'Normal', dot: 'bg-sky-500', chip: 'bg-sky-50 text-sky-700 ring-sky-200', rank: 2 },
  P4: { label: 'Low', dot: 'bg-neutral-400', chip: 'bg-neutral-100 text-neutral-600 ring-neutral-200', rank: 3 },
}

/** 排序：逾期的最前 → 紧急程度 → 截止时间（无截止的放后面） → 编号 */
export const byPriority = (now: number) => (a: Task, b: Task): number =>
  Number(isOverdue(b, now)) - Number(isOverdue(a, now)) ||
  URGENCY[a.urgency].rank - URGENCY[b.urgency].rank ||
  (a.due ?? Infinity) - (b.due ?? Infinity) ||
  a.id - b.id

export const TASK_TYPES: Record<string, string[]> = {
  'DC Visit': ['Addon', 'Rack / Unrack', 'OS Reinstall', 'Other'],
  Hardware: ['Troubleshooting', 'Part Replacement', 'Power', 'Other'],
  Network: ['Cable / Port', 'IP / VLAN', 'Other'],
  Routine: ['Inspection', 'Inventory', 'Other'],
}
