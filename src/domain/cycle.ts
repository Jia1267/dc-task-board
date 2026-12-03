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
  if (abs < 60_000) return 'just now'
  const [k, unit] = abs < HOUR ? [Math.round(abs / 60_000), 'min'] : abs < 24 * HOUR ? [Math.round(abs / HOUR), 'hour'] : [Math.round(abs / (24 * HOUR)), 'day']
  const span = `${k} ${unit}${k > 1 && unit !== 'min' ? 's' : ''}`
  return diff >= 0 ? `${span} ago` : `in ${span}`
}

/* ---------- 机房当地时间：截止时间按任务所在机房的时区显示，并写明时区 ---------- */

const fmtCache = new Map<string, Intl.DateTimeFormat>()
/** 某个时区的 "MM/DD HH:mm" */
export function fmtIn(ts: number, tz: string): string {
  let f = fmtCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('zh-CN', { timeZone: tz, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
    fmtCache.set(tz, f)
  }
  return f.format(new Date(ts))
}

export const US_ZONES: Record<string, string> = {
  'America/New_York': 'ET',
  'America/Chicago': 'CT',
  'America/Denver': 'MT',
  'America/Los_Angeles': 'PT',
}
export const tzAbbr = (tz: string) => US_ZONES[tz] ?? tz

/** <input type="datetime-local"> 的值 ↔ 某个时区里的时间戳 */
export function toZoneInput(ts: number, tz: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ts))
      .map((x) => [x.type, x.value]),
  )
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}
export function fromZoneInput(v: string, tz: string): number {
  // 先当作 UTC 解析，再按该时刻在目标时区的偏移量修正
  const guess = Date.parse(v + ':00Z')
  const offset = guess - Date.parse(toZoneInput(guess, tz) + ':00Z')
  return guess + offset
}
