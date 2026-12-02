/**
 * 一个"工作日周期"从美中时间（America/Chicago）凌晨 03:00 开始，到第二天 03:00 结束。
 * 周期 id 就是这个周期开始那天的日期 YYYY-MM-DD。
 *
 * 不需要任何定时任务：
 *  - 圈选只在 pickedCycle === 当前周期 时高亮，过了 03:00 自然失效；
 *  - 划掉的任务在 doneAt 所在周期 < 当前周期 时自然进入"已完成"。
 */
export const TIME_ZONE = 'America/Chicago'
export const ROLLOVER_HOUR = 3

const HOUR = 3_600_000

const dateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function cycleOf(ts: number): string {
  return dateFmt.format(new Date(ts - ROLLOVER_HOUR * HOUR))
}

/** 下一次 03:00（美中）的时间戳。二分查找到毫秒，DST 切换日也正确。 */
export function nextRollover(ts: number): number {
  const current = cycleOf(ts)
  let lo = ts
  let hi = ts + 26 * HOUR
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (cycleOf(mid) === current) lo = mid
    else hi = mid
  }
  return hi
}

/** 当前周期开始的时间戳 */
export function cycleStart(ts: number): number {
  const current = cycleOf(ts)
  let lo = ts - 26 * HOUR
  let hi = ts
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (cycleOf(mid) === current) hi = mid
    else lo = mid
  }
  return hi
}

const timeFmt = new Intl.DateTimeFormat('zh-CN', {
  timeZone: TIME_ZONE,
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

/** 显示为美中时间，例如 "12/02 14:05" */
export function fmtCT(ts: number): string {
  return timeFmt.format(new Date(ts))
}

export function fmtRelative(ts: number, now: number): string {
  const diff = now - ts
  const abs = Math.abs(diff)
  const suffix = diff >= 0 ? '前' : '后'
  if (abs < 60_000) return '刚刚'
  if (abs < HOUR) return `${Math.round(abs / 60_000)} 分钟${suffix}`
  if (abs < 24 * HOUR) return `${Math.round(abs / HOUR)} 小时${suffix}`
  return `${Math.round(abs / (24 * HOUR))} 天${suffix}`
}
