import type { DataCenter, Task } from './types'

/**
 * 发到群里的两段文字，格式照原来私聊 / 群里发的样子：
 *   今日安排：「12/4/2026 Kansas请安排如下:」+ 每个任务一段（1# Task ID: …）
 *   完成汇报：同样的段落，每段后面加「===」和结果
 * 面板和 Rocket.Chat 机器人（local-rc/server.mjs）共用这一份，两边发出的一模一样。
 * 只用类型注解、不 import 运行时代码，Node 可以直接 import 这个 .ts 文件。
 */

/** 周期 "2026-12-04" → "12/4/2026" */
const usDate = (cycle: string) => {
  const [y, m, d] = cycle.split('-').map(Number)
  return `${m}/${d}/${y}`
}

const ZONE: Record<string, string> = { 'America/New_York': 'ET', 'America/Chicago': 'CT', 'America/Denver': 'MT', 'America/Los_Angeles': 'PT' }
const when = (ts: number, tz: string) =>
  `${new Intl.DateTimeFormat('en-US', { timeZone: tz, month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit' }).format(new Date(ts)).replace(',', '')} ${ZONE[tz] ?? tz}`

/** 紧急的排前面（和面板一样），同级按发布先后 */
const byOrder = (a: Task, b: Task) => a.urgency.localeCompare(b.urgency) || a.createdAt - b.createdAt || a.id - b.id

function block(t: Task, i: number, dc: DataCenter, now: number): string {
  const body = t.description.trim()
  // 编号行带上面板的任务号（群里回复、在聊天里 #12071 调卡片都用它），以及紧急 / 截止
  // 固定的字中英对照（群里有中文也有美国同事）；任务内容按创建时的语言原样，不翻译
  const due = t.due && t.doneAt === null ? (t.due < now ? `已超时 Overdue（截止 was due ${when(t.due, dc.tz)}）` : `截止 Due ${when(t.due, dc.tz)}`) : null
  const head = [`${i + 1}# Task ID: ${t.id}`, t.urgency === 'P1' && t.doneAt === null ? '紧急 Urgent' : null, due].filter(Boolean).join(' · ')
  // 描述里已经写了标题（例如贴进来的 Subject 行）就不再重复
  return [head, body.includes(t.title) ? null : t.title, body || null].filter(Boolean).join('\n')
}

/** 汇报里的结果：划掉的写 Done，结果取划掉前后 15 分钟内写的备注，不拿更早的进度备注冒充结果 */
function result(t: Task): string {
  if (t.doneAt !== null) {
    const note = t.notes.filter((n) => n.at >= t.doneAt! - 15 * 60_000).at(-1)?.text.trim()
    // 备注本身以 "Done:" / "完成：" 开头时去掉，免得变成 "Done: Done:"
    return note ? `完成 Done: ${note.replace(/^(done|完成)\s*[:：]\s*/i, '')}` : '完成 Done（未写结果 no result note）'
  }
  const last = t.notes.at(-1)?.text.trim()
  return last ? `未完成 Not done yet: ${last}` : '未完成 Not done yet'
}

/** 抬头 + 每个任务一段。机器人按段分条发，不会把一个任务切成两半 */
export function dailyParts(kind: 'plan' | 'report', dc: DataCenter, cycle: string, tasks: Task[], now = Date.now()): string[] {
  const list = [...tasks].sort(byOrder)
  if (kind === 'plan') return [`${usDate(cycle)} ${dc.name}请安排如下 / Today's plan:`, ...list.map((t, i) => block(t, i, dc, now))]
  const done = list.filter((t) => t.doneAt !== null).length
  return [
    `${usDate(cycle)} ${dc.name}完成情况 / Today's report（完成 ${done}/${list.length} done）:`,
    ...list.map((t, i) => `${block(t, i, dc, now)}\n===\n${result(t)}`),
  ]
}

export const planText = (dc: DataCenter, cycle: string, tasks: Task[], now?: number) => dailyParts('plan', dc, cycle, tasks, now).join('\n\n')
export const reportText = (dc: DataCenter, cycle: string, tasks: Task[], now?: number) => dailyParts('report', dc, cycle, tasks, now).join('\n\n')
