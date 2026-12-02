import { describe, expect, it } from 'vitest'
import { cycleOf, cycleStart, nextRollover } from './cycle'
import { carriedOver, taskState } from './task'
import type { Task } from './types'

// 2026-12-02 是冬令时，美中 = UTC-6，所以 03:00 CT = 09:00 UTC
const at = (iso: string) => Date.parse(iso)

describe('cycle (03:00 美中时间切换)', () => {
  it('02:59 CT 仍属于前一天的周期，03:00 进入新周期', () => {
    expect(cycleOf(at('2026-12-02T08:59:00Z'))).toBe('2026-12-01')
    expect(cycleOf(at('2026-12-02T09:00:00Z'))).toBe('2026-12-02')
  })

  it('nextRollover / cycleStart 落在 03:00 CT', () => {
    const now = at('2026-12-02T15:30:00Z')
    expect(nextRollover(now)).toBe(at('2026-12-03T09:00:00Z'))
    expect(cycleStart(now)).toBe(at('2026-12-02T09:00:00Z'))
  })

  it('夏令时（UTC-5）下 03:00 CT = 08:00 UTC', () => {
    expect(cycleOf(at('2026-07-10T07:59:00Z'))).toBe('2026-07-09')
    expect(cycleOf(at('2026-07-10T08:00:00Z'))).toBe('2026-07-10')
  })
})

describe('taskState', () => {
  const base: Task = {
    id: 1, type: 'x', subType: 'x', title: 't', description: '', urgency: 'P3', due: null,
    quantity: 1, target: '', dcId: 'dal', assigneeId: null, creatorId: 'u1', createdAt: 0,
    pickedCycle: null, pickedBy: null, doneAt: null, doneBy: null, notes: [],
  }
  const now = at('2026-12-02T20:00:00Z')

  it('今天圈选 → today；第二天 03:00 后 → 回到 open，需要重新圈选', () => {
    const t = { ...base, pickedCycle: '2026-12-02' }
    expect(taskState(t, now)).toBe('today')
    expect(taskState(t, at('2026-12-03T09:00:00Z'))).toBe('open')
  })

  it('划掉后当天留在面板，第二天 03:00 后进入已完成', () => {
    const t = { ...base, doneAt: now }
    expect(taskState(t, now)).toBe('doneToday')
    expect(taskState(t, at('2026-12-03T08:59:00Z'))).toBe('doneToday')
    expect(taskState(t, at('2026-12-03T09:00:00Z'))).toBe('archived')
  })

  it('昨天加入今天但没做完 → 今天标"昨天没做完"，再过一个 03:00 标记消失', () => {
    const t = { ...base, pickedCycle: '2026-12-01' }
    expect(carriedOver(t, now)).toBe(true)
    expect(carriedOver(t, at('2026-12-03T09:00:00Z'))).toBe(false)
    expect(carriedOver({ ...t, doneAt: now }, now)).toBe(false)
  })
})
