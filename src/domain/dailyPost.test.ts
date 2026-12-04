import { describe, expect, it } from 'vitest'
import { planText, reportText } from './dailyPost'
import type { DataCenter, Task } from './types'

const dc: DataCenter = { id: 'ks', name: 'Kansas', code: 'KS', tz: 'America/Chicago' }
const task = (p: Partial<Task>): Task => ({
  id: 1, type: 'Hardware', subType: 'Other', title: 'T', description: '', urgency: 'P3', due: null, quantity: 1, target: '',
  dcId: 'ks', assigneeId: null, creatorId: 'u2', createdAt: 0, pickedCycle: '2026-12-04', pickedBy: 'u6', doneAt: null, doneBy: null, notes: [],
  ...p,
})

describe('今日安排 / 完成汇报（发到群里的格式）', () => {
  const a = task({ id: 2, createdAt: 2, title: 'Swap PSU on KS-R01-01', description: 'Subject: Swap PSU on KS-R01-01\nIP 203.0.113.5' })
  const b = task({ id: 1, createdAt: 1, title: 'Rack new host', description: 'KS-R02-07 203.0.113.9', doneAt: 5, doneBy: 'u6', notes: [{ id: 'n', by: 'u6', at: 5, text: 'Racked and cabled' }] })

  it('安排：日期 + 机房开头，按创建顺序编号；描述里已有标题就不重复', () => {
    expect(planText(dc, '2026-12-04', [a, b])).toBe(
      '12/4/2026 Kansas请安排如下:\n\n1#\nRack new host\nKS-R02-07 203.0.113.9\n\n2#\nSubject: Swap PSU on KS-R01-01\nIP 203.0.113.5',
    )
  })

  it('汇报：每段后面 === 加结果（最后一条备注），没做完的写 Not done yet', () => {
    const r = reportText(dc, '2026-12-04', [a, b])
    expect(r.startsWith('12/4/2026 Kansas完成情况 (1/2 done):')).toBe(true)
    expect(r).toContain('KS-R02-07 203.0.113.9\n===\nRacked and cabled')
    expect(r.endsWith('IP 203.0.113.5\n===\nNot done yet')).toBe(true)
  })
})
