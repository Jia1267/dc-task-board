import { describe, expect, it } from 'vitest'
import { dailyParts, planText, reportText } from './dailyPost'
import type { DataCenter, Task } from './types'

const dc: DataCenter = { id: 'ks', name: 'Kansas', code: 'KS', tz: 'America/Chicago' }
const task = (p: Partial<Task>): Task => ({
  id: 1, type: 'Hardware', subType: 'Other', title: 'T', description: '', urgency: 'P3', due: null, quantity: 1, target: '',
  dcId: 'ks', assigneeId: null, creatorId: 'u2', createdAt: 0, pickedCycle: '2026-12-04', pickedBy: 'u6', doneAt: null, doneBy: null, notes: [],
  ...p,
})
const NOW = Date.parse('2026-12-04T20:00:00Z') // 2:00 PM CT
const MIN = 60_000

describe('今日安排 / 完成汇报（发到群里的格式）', () => {
  const a = task({ id: 2, createdAt: 2, title: 'Swap PSU on KS-R01-01', description: 'Subject: Swap PSU on KS-R01-01\nIP 203.0.113.5' })
  const b = task({ id: 1, createdAt: 1, title: 'Rack new host', description: 'KS-R02-07 203.0.113.9', doneAt: NOW, doneBy: 'u6', notes: [{ id: 'n', by: 'u6', at: NOW + MIN, text: 'Racked and cabled' }] })

  it('安排：日期 + 机房开头，编号行带任务号；描述里已有标题就不重复', () => {
    expect(planText(dc, '2026-12-04', [a, b], NOW)).toBe(
      "12/4/2026 Kansas请安排如下 / Today's plan:\n\n1# Task ID: 1\nRack new host\nKS-R02-07 203.0.113.9\n\n2# Task ID: 2\nSubject: Swap PSU on KS-R01-01\nIP 203.0.113.5",
    )
  })

  it('紧急的排前面，编号行写 Urgent 和截止时间', () => {
    const u = task({ id: 3, createdAt: 3, urgency: 'P1', title: 'Server down', due: NOW + 60 * MIN })
    expect(dailyParts('plan', dc, '2026-12-04', [a, u], NOW)[1]).toBe('1# Task ID: 3 · 紧急 Urgent · 截止 Due 12/04 3:00 PM CT\nServer down')
  })

  it('汇报：划掉的写 Done 和结果；没做完的写 Not done yet', () => {
    const r = reportText(dc, '2026-12-04', [a, b], NOW)
    expect(r.startsWith("12/4/2026 Kansas完成情况 / Today's report（完成 1/2 done）:")).toBe(true)
    expect(r).toContain('KS-R02-07 203.0.113.9\n===\n完成 Done: Racked and cabled')
    expect(r.endsWith('IP 203.0.113.5\n===\n未完成 Not done yet')).toBe(true)
  })

  it('划掉之前很久写的进度备注不算结果', () => {
    const c = task({ doneAt: NOW, notes: [{ id: 'p', by: 'u6', at: NOW - 3 * 60 * MIN, text: 'half done' }] })
    expect(reportText(dc, '2026-12-04', [c], NOW).endsWith('===\n完成 Done（未写结果 no result note）')).toBe(true)
  })
})
