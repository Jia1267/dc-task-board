import type { DataCenter, Task } from './types'

/**
 * 发到群里的两段文字，格式照原来私聊 / 群里发的样子：
 *   今日安排：「12/4/2026 Kansas请安排如下:」+ 每个任务一段（1#、2#…）
 *   完成汇报：同样的段落，每段后面加「===」和结果（最后一条备注）
 * 面板和 Rocket.Chat 机器人（local-rc/server.mjs）共用这一份，两边发出的一模一样。
 * 只用类型注解，Node 可以直接 import 这个 .ts 文件。
 */

/** 周期 "2026-12-04" → "12/4/2026" */
const usDate = (cycle: string) => {
  const [y, m, d] = cycle.split('-').map(Number)
  return `${m}/${d}/${y}`
}

const byOrder = (a: Task, b: Task) => a.createdAt - b.createdAt || a.id - b.id

function block(t: Task, i: number): string {
  const body = t.description.trim()
  // 描述里已经写了标题（例如贴进来的 Subject 行）就不再重复
  return [`${i + 1}#`, body.includes(t.title) ? null : t.title, body || null].filter(Boolean).join('\n')
}

export function planText(dc: DataCenter, cycle: string, tasks: Task[]): string {
  const list = [...tasks].sort(byOrder)
  return [`${usDate(cycle)} ${dc.name}请安排如下:`, ...list.map(block)].join('\n\n')
}

export function reportText(dc: DataCenter, cycle: string, tasks: Task[]): string {
  const list = [...tasks].sort(byOrder)
  const done = list.filter((t) => t.doneAt !== null).length
  const result = (t: Task) => {
    const last = t.notes.at(-1)?.text.trim()
    if (t.doneAt !== null) return last || 'Done'
    return last ? `Not done yet: ${last}` : 'Not done yet'
  }
  return [
    `${usDate(cycle)} ${dc.name}完成情况 (${done}/${list.length} done):`,
    ...list.map((t, i) => `${block(t, i)}\n===\n${result(t)}`),
  ].join('\n\n')
}
