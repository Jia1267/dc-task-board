// Task Board 本机后端 + Rocket.Chat 机器人（同一个进程）。
// 没有第三方依赖；数据存在 local-rc/data/（删掉就清空）。
//
// 面板用：
//   GET  /api/state       整份数据（机房、账号、任务）
//   PUT  /api/state       整份替换（面板第一次连上 / 演示"重置"）
//   PUT  /api/tasks/:id   保存一条任务（新建或修改）
//   GET  /api/events      实时推送（SSE）
//
//   POST /api/post        把某个机房今天的安排 / 完成汇报发到它的频道（面板上的按钮）
//   POST /api/post/undo   撤回刚发的那份（10 分钟内）
//
// Rocket.Chat 用（Outgoing Webhook，免费版就有，不需要装 App）：
//   POST /rc/webhook      频道里每条新消息都会送到这里
//   在 #kansas-dc 里发「plan」→ 机器人发今天的安排；发「report」→ 发今天的完成汇报；「undo」→ 撤回刚发的
//
// 机器人怎么工作：
//   - 有人在频道里提到 #12090 或贴了任务链接 → 机器人账号 taskbot 回一张任务卡片
//   - 卡片下面的按钮（Rocket.Chat 自带的消息按钮）点了会以点的人的名义发一句
//     「✅ done #12090」之类，机器人看到就照面板的规则执行
//   - 任务一变（不管在面板还是聊天里改的），机器人把聊天里这条任务的卡片都更新成最新

import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
// 和面板共用：发到群里的文字格式（Node 自带 TypeScript 类型擦除，直接 import .ts）
import { dailyParts } from '../src/domain/dailyPost.ts'

const here = dirname(fileURLToPath(import.meta.url))
const DATA = join(here, 'data', 'board.json')
const CARDS = join(here, 'data', 'cards.json')
const ENV = join(here, 'data', 'local.env')
const PORT = Number(process.env.PORT ?? 8787)
const BOARD_URL = process.env.BOARD_URL ?? 'http://localhost:5173'
const RC = process.env.RC_URL ?? 'http://localhost:3000'
const BOT = 'taskbot'

const env = () =>
  existsSync(ENV)
    ? Object.fromEntries(
        readFileSync(ENV, 'utf8')
          .split('\n')
          .filter((l) => l.includes('=') && !l.startsWith('#'))
          .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
      )
    : {}

let state = existsSync(DATA) ? JSON.parse(readFileSync(DATA, 'utf8')) : null
/** 聊天里发过的卡片：{ [taskId]: [{ rid, mid, tmid, buttons }] }，每个频道 / 讨论串里一个任务只留一张 */
let cards = existsSync(CARDS) ? JSON.parse(readFileSync(CARDS, 'utf8')) : {}
/** 每个任务最近一次变化：{ kind, icon, text: "Tom crossed it off in Rocket.Chat", at }。卡片上写出来，免得聊天记录和卡片对不上 */
const CHANGES = join(here, 'data', 'changes.json')
const lastChange = existsSync(CHANGES) ? JSON.parse(readFileSync(CHANGES, 'utf8')) : {}
const write = (file, data) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(data))
}

/* ---------- 03:00 美中时间为一天（和面板 src/domain/cycle.ts 一致） ---------- */
const HOUR = 3_600_000
const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' })
const cycleOf = (ts) => dateFmt.format(new Date(ts - 3 * HOUR))
const taskState = (t, now) => {
  const c = cycleOf(now)
  if (t.doneAt !== null) return cycleOf(t.doneAt) === c ? 'doneToday' : 'archived'
  return t.pickedCycle === c ? 'today' : 'open'
}
/** 卡片只在任务变化时才更新，所以一律写绝对时间（美中），不写"3 小时前"这种会过时的 */
const ctFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit' })
const at = (ts) => `${ctFmt.format(new Date(ts)).replace(',', '')} CT`

const userName = (id) => state.users.find((u) => u.id === id)?.name ?? '—'
const first = (id) => userName(id).split(' ')[0]
/** Rocket.Chat 用户名 → 面板账号：用户名 = 名字小写（tom → Tom Rivera） */
const byRc = (rcUser) => state.users.find((u) => u.name.split(' ')[0].toLowerCase() === String(rcUser).toLowerCase())

/* ---------- 卡片：正文（可原地更新）+ 按钮（随状态变） ---------- */
const STATUS = { open: 'Pending', today: 'Today', doneToday: 'Done today', archived: 'Closed' }

/**
 * 卡片做成和面板里 Rocket.Chat 演示一样的框：左边色条，第一行状态 · 编号 · Urgent，
 * 加粗标题（点了打开面板），机房 · 负责人 · 截止，最近两条备注，按钮，一行小字说明谁能划掉。
 * Rocket.Chat 不允许改已发消息的附件，所以任务有变化就删掉旧卡片、在底部发新的。
 */
const COLOR = { open: '#6E56CF', today: '#6E56CF', doneToday: '#2E7D32', archived: '#9E9E9E' }
function cardAttachment(t) {
  const now = Date.now()
  const s = taskState(t, now)
  const done = t.doneAt !== null
  const dc = state.dcs.find((d) => d.id === t.dcId)
  // 附件自带的 author / title 栏在 Rocket.Chat 8 里是灰色小字 + 折叠箭头，所以全部写在正文里：
  // 第一行用 `Pending` 做出演示里的状态小标签，编号是打开面板的链接；第二行加粗标题，划掉的加删除线
  // （Rocket.Chat 的链接不能再加粗，所以链接放在编号上）
  const head = [`\`${STATUS[s]}\``, `[#${t.id}](${BOARD_URL}/#/task/${t.id})`, t.urgency === 'P1' && !done ? '*Urgent*' : null].filter(Boolean).join('  ')
  return {
    color: COLOR[s],
    text: [head, done ? `~${md(t.title)}~` : `*${md(t.title)}*`, cardText(t, s, done, dc, now)].join('\n'),
    actions: cardButtons(t),
    button_alignment: 'horizontal',
  }
}

/**
 * 用户写的文字原样显示：「4*2TB + 2*960GB」里的 * 不能被 Rocket.Chat 当成加粗吞掉，
 * 「1. 2. 3.」也不要变成列表（复制出去序号会丢）。反斜杠转义 Rocket.Chat 认。
 */
const md = (s) =>
  String(s)
    .replace(/([\\*_~`|])/g, '\\$1')
    .replace(/^(\s*\d+)\.(?=\s)/gm, '$1\\.')
    .replace(/^(\s*)([>#-])/gm, '$1\\$2')

function cardText(t, s, done, dc, now) {
  const c = lastChange[t.id]
  // 最近一次变化正好说明了当前状态（划掉 → Done today、加入今天 → Today）：写进第二行，不再另起一行重复
  const merged = c && ((c.kind === 'done' && s === 'doneToday') || (c.kind === 'today' && s === 'today'))
  const who = merged
    ? `${c.text} · ${at(c.at)}`
    : done
    ? `${first(t.doneBy)} crossed it off`
    : s === 'today'
      ? `${first(t.pickedBy)} is on it today`
      : t.assigneeId
        ? `Assigned to ${userName(t.assigneeId)}`
        : 'Anyone can pick it'
  const due = t.due && !done ? (t.due < now ? `*Overdue* (was due ${at(t.due)})` : `Due ${at(t.due)}`) : null
  const lines = [[`${dc?.name} DC`, who, due].filter(Boolean).join(' · ')]
  if (t.notes.length > 2) lines.push(`_${t.notes.length - 2} earlier note${t.notes.length > 3 ? 's' : ''} on the board_`)
  for (const n of t.notes.slice(-2)) lines.push(`💬 *${first(n.by)}:* ${md(n.text)}  _${at(n.at)}_`)
  // 备注本身就写了谁、什么时间，不再重复
  if (c && !merged && c.kind !== 'note') lines.push(`_${c.icon} ${c.text} · ${at(c.at)}_`)
  if (s !== 'archived') lines.push(`_Only ${dc?.name} DC staff can ${done ? 'undo this' : 'tick this off'}._`)
  return lines.join('\n')
}

/** Rocket.Chat 的消息按钮：点了以点的人的名义发一句话，机器人据此执行 */
function cardButtons(t) {
  const s = taskState(t, Date.now())
  const say = (text, msg) => ({ type: 'button', text, msg, msg_in_chat_window: true, msg_processing_type: 'sendMessage' })
  const b = []
  // 写备注：把「note #12090 」放进输入框，接着打字发送
  const note = { type: 'button', text: '💬 Note', msg: `note #${t.id} `, msg_in_chat_window: true, msg_processing_type: 'respondWithMessage' }
  // 按钮发出的是请求（"mark done #12090"），不带 ✅：没权限的人点了，聊天记录和手机通知里也不会像已经做完。
  // 排列：点完一个按钮、卡片换按钮后，同一位置落的是 Note（只往输入框填字，误点无害），
  // 不会是 Mark done / Undo，连点两下不会撤销又划掉
  if (s === 'open') b.push(say('➕ Today', `add to today #${t.id}`), say('✅ Mark done', `mark done #${t.id}`), note)
  if (s === 'today') b.push(note, say('✅ Mark done', `mark done #${t.id}`))
  if (s === 'doneToday') b.push(say('↩ Undo', `undo cross-off #${t.id}`), note)
  // 按钮最多 3 个：Rocket.Chat 把按钮排在约 340px 宽的一行里，4 个会被截成「Tod…」「N…」。
  // 打开面板靠标题链接，不再单独放按钮；归档的任务没有别的按钮，才放一个
  if (!b.length) b.push({ type: 'button', text: 'Open in Task Board', url: `${BOARD_URL}/#/task/${t.id}` })
  return b
}

/* ---------- 以机器人账号调用 Rocket.Chat ---------- */
let auth = null
async function rc(path, body, retry = true) {
  const { BOT_PASS } = env()
  if (!BOT_PASS) return null
  if (!auth) {
    const r = await (await fetch(`${RC}/api/v1/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: BOT, password: BOT_PASS }) })).json()
    if (r.status !== 'success') throw new Error(`Bot login failed: ${r.error ?? r.message}`)
    auth = r.data
  }
  const res = await fetch(`${RC}/api/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', 'X-Auth-Token': auth.authToken, 'X-User-Id': auth.userId },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (res.status === 401 && retry) {
    auth = null
    return rc(path, body, false)
  }
  return res.json()
}

/** 在频道（或讨论串）底部发卡片；这里原来有这个任务的卡片就删掉，一个地方只留一张 */
async function postCard(t, rid, tmid) {
  const here = (c) => c.rid === rid && (c.tmid ?? null) === (tmid ?? null)
  for (const old of (cards[t.id] ?? []).filter(here)) {
    const del = await rc('chat.delete', { roomId: old.rid, msgId: old.mid })
    if (!del?.success) await rc('chat.update', { roomId: old.rid, msgId: old.mid, text: `_#${t.id} — this card is out of date, see the newest one below_` })
  }
  cards[t.id] = (cards[t.id] ?? []).filter((c) => !here(c))
  const card = cardAttachment(t)
  const r = await rc('chat.postMessage', { roomId: rid, text: '', ...(tmid ? { tmid } : {}), attachments: [card] })
  if (!r?.success) return console.warn('Could not post card:', r?.error)
  ;(cards[t.id] ??= []).push({ rid, mid: r.message._id, tmid, sig: JSON.stringify(card) })
  write(CARDS, cards)
}

/** 把聊天里这条任务的卡片换成最新状态：附件改不了，删掉旧卡片、在原频道底部发一张新的 */
const queue = new Map()
function refresh(id) {
  const run = (queue.get(id) ?? Promise.resolve()).then(async () => {
    const t = state?.tasks.find((x) => x.id === id)
    const list = cards[id]
    if (!t || !list?.length) return
    // 内容没变（例如重启后、或面板上点开没改）就不重发，免得刷屏
    const sig = JSON.stringify(cardAttachment(t))
    for (const c of [...list]) if (c.sig !== sig) await postCard(t, c.rid, c.tmid)
    write(CARDS, cards)
  })
  queue.set(id, run.catch((e) => console.warn(`Couldn't update chat cards for #${id}: ${e.message}`)))
}

/* ---------- 聊天里的指令：规则和面板一样 ---------- */
function act(t, u, action, text) {
  const dc = state.dcs.find((d) => d.id === t.dcId)
  const now = Date.now()
  const s = taskState(t, now)
  if (action === 'note') {
    if (!text) return 'Type the note after the task number, e.g. note #' + t.id + ' waiting for parts'
    t.notes.push({ id: randomUUID(), by: u.id, at: now, text })
    return null
  }
  if (!(u.role === 'tech' && u.dcId === t.dcId)) return `only ${dc?.name} DC staff can do that. You can still add a note.`
  if (s === 'archived') return `#${t.id} is already closed.`
  if (action === 'done') {
    if (t.doneAt) return `#${t.id} is already crossed off.`
    Object.assign(t, { doneAt: now, doneBy: u.id })
    // 「done #12090 换了电源，已开机」：后面这句记成结果，进今天的汇报
    if (text) t.notes.push({ id: randomUUID(), by: u.id, at: now, text })
  }
  if (action === 'undo') {
    if (!t.doneAt) return `#${t.id} isn't crossed off.`
    Object.assign(t, { doneAt: null, doneBy: null })
  }
  if (action === 'today') {
    if (s === 'today') return `#${t.id} is already in Today.`
    Object.assign(t, { pickedCycle: cycleOf(now), pickedBy: u.id })
  }
  return null
}

/* ---------- 今日安排 / 完成汇报，发到机房频道 ---------- */
/** 机房频道名：Kansas → kansas-dc */
const dcChannel = (dc) => `${dc.name.toLowerCase().replace(/\s+/g, '-')}-dc`
/** 某个机房今天的任务：加进今天的 + 今天划掉的 */
const dayTasks = (dcId, now) => state.tasks.filter((t) => t.dcId === dcId && ['today', 'doneToday'].includes(taskState(t, now)))

/**
 * 按任务分条：Rocket.Chat 默认一条消息最多 5000 字，凑满 max 就另起一条，一个任务不会被切成两半；
 * 后面几条开头写「(continued, 2/3)」。单个任务本身超长才硬切。
 */
function chunks(parts, max) {
  const out = []
  let cur = ''
  for (let p of parts) {
    while (p.length > max) {
      if (cur) out.push(cur), (cur = '')
      out.push(p.slice(0, max))
      p = p.slice(max)
    }
    if (cur && cur.length + 2 + p.length > max) out.push(cur), (cur = '')
    cur = cur ? `${cur}\n\n${p}` : p
  }
  if (cur) out.push(cur)
  return out.map((c, i) => (i ? `_（续 continued, ${i + 1}/${out.length}）_\n\n${c}` : c))
}

/** 每个频道最近一次发的安排 / 汇报（消息 id），10 分钟内可以撤回 */
const lastDaily = {}
const UNDO_MS = 10 * 60_000

async function postDaily(dcId, kind) {
  const now = Date.now()
  const dc = state.dcs.find((d) => d.id === dcId)
  if (!dc) return { error: 'Unknown data center' }
  const tasks = dayTasks(dcId, now)
  if (!tasks.length) return { error: `Nothing in ${dc.name} Today yet — add tasks to Today first.` }
  const channel = `#${dcChannel(dc)}`
  const mids = []
  let rid
  // 任务文字原样显示（* _ 1. 不被当成格式），见 md()；中文、英文写的任务都照原样合在一条里发
  const parts = dailyParts(kind, dc, cycleOf(now), tasks, now).map(md)
  let r = await rc('chat.postMessage', { channel, text: parts.join('\n\n') })
  if (r?.success) mids.push(r.message._id), (rid = r.message.rid)
  else if (r?.error === 'error-message-size-exceeded') {
    // 服务器限制了单条长度（Rocket.Chat 默认 5000 字）：只好在任务之间分几条发
    for (const part of chunks(parts, 4500)) {
      r = await rc('chat.postMessage', { channel, text: part })
      if (!r?.success) return { error: `Rocket.Chat refused the message: ${r?.error ?? 'not reachable'}` }
      mids.push(r.message._id)
      rid = r.message.rid
    }
  } else return { error: `Rocket.Chat refused the message: ${r?.error ?? 'not reachable'}` }
  lastDaily[channel] = { rid, mids, kind, at: now }
  return { ok: true, channel, count: tasks.length, done: tasks.filter((t) => t.doneAt !== null).length }
}

/** 撤回这个频道最近一次发的安排 / 汇报 */
async function undoDaily(channel) {
  const d = lastDaily[channel]
  if (!d || Date.now() - d.at > UNDO_MS) return { error: `Nothing to take back in ${channel} — only a plan or report posted in the last 10 minutes can be removed.` }
  for (const mid of d.mids) await rc('chat.delete', { roomId: d.rid, msgId: mid })
  delete lastDaily[channel]
  return { ok: true, channel, kind: d.kind }
}

async function onMessage(m) {
  if (!state || !m.text || m.user_name === BOT || m.bot) return
  const text = String(m.text).trim()
  const reply = (s) => rc('chat.postMessage', { roomId: m.channel_id, text: `@${m.user_name} ${s}`, ...(m.tmid ? { tmid: m.tmid } : {}) })

  // 在机房频道发「plan」或「report」：发今天的安排 / 完成汇报；发「undo」：撤回 10 分钟内刚发的那份
  const daily = text.match(/^(plan|report|undo)$/i)
  if (daily) {
    const word = daily[1].toLowerCase()
    const dc = state.dcs.find((d) => dcChannel(d) === m.channel_name)
    if (!dc) return word === 'undo' ? undefined : reply(`send "${word}" in a data-center channel, e.g. #${dcChannel(state.dcs[0])}.`)
    const r = word === 'undo' ? await undoDaily(`#${dcChannel(dc)}`) : await postDaily(dc.id, word)
    if (r.error) return reply(r.error)
    if (word === 'undo') {
      await rc('chat.react', { messageId: m.message_id, emoji: ':white_check_mark:', shouldReact: true })
      return reply(`removed today's ${r.kind}.`)
    }
    return
  }

  // 只认整句以指令开头的（前面可以有按钮带的表情），避免把"please note #12090 …"当成指令
  // 按钮发的是「mark done #id」「add to today #id」「undo cross-off #id」；手打「done #id」「today #id」也认
  const cmd = text.match(/^(?:[^\w\s]+\s*)?(mark done|done|undo cross-off|undo|add to today|today|note)\s+#?(\d+)\s*([\s\S]*)$/i)
  if (cmd) {
    const action = { 'mark done': 'done', 'undo cross-off': 'undo', 'add to today': 'today' }[cmd[1].toLowerCase()] ?? cmd[1].toLowerCase()
    const t = state.tasks.find((x) => x.id === Number(cmd[2]))
    if (!t) return reply(`task #${cmd[2]} isn't on the board.`)
    const u = byRc(m.user_name)
    if (!u) return reply(`your Rocket.Chat account isn't linked to a Task Board account.`)
    const err = act(t, u, action, cmd[3].trim())
    if (err) {
      // 没执行：原消息打 ❌，回复里写清是哪个任务、什么没做成
      await rc('chat.react', { messageId: m.message_id, emoji: ':x:', shouldReact: true })
      const NOT = { done: 'not crossed off', undo: 'not restored', today: 'not added to Today', note: 'note not added' }
      return reply(`#${t.id} ${NOT[action]} — ${err}`)
    }
    const VERB = { done: ['✅', 'crossed it off'], undo: ['↩', 'undid the cross-off'], today: ['➕', 'added it to Today'], note: ['💬', 'added a note'] }
    const [icon, verb] = VERB[action]
    lastChange[t.id] = { kind: action, icon, text: `${u.name.split(' ')[0]} ${verb} in Rocket.Chat`, at: Date.now() }
    changed(t)
    await rc('chat.react', { messageId: m.message_id, emoji: ':white_check_mark:', shouldReact: true })
    return
  }

  // 提到任务（#12090 或任务链接）→ 回卡片，最多 3 张
  const ids = new Set()
  for (const re of [/#\/task\/(\d+)/g, /(?:^|[\s[(])#(\d{4,})\b/g]) for (const x of text.matchAll(re)) ids.add(Number(x[1]))
  for (const id of [...ids].slice(0, 3)) {
    const t = state.tasks.find((x) => x.id === id)
    if (t) await postCard(t, m.channel_id, m.tmid)
  }
}

/** 面板上的改动，用一句话说清是谁做了什么（写在聊天卡片最后一行） */
function describe(before, after, userId) {
  const who = (id) => first(id ?? userId)
  if (!before) return ['posted', '🆕', `${who(after.creatorId)} posted it`]
  if (!before.doneAt && after.doneAt) return ['done', '✅', `${who(after.doneBy)} crossed it off`]
  if (before.doneAt && !after.doneAt) return ['undo', '↩', `${who(null)} undid the cross-off`]
  if (after.notes.length > before.notes.length) return ['note', '💬', `${who(after.notes.at(-1).by)} added a note`]
  if (before.pickedCycle !== after.pickedCycle)
    return after.pickedCycle ? ['today', '➕', `${who(after.pickedBy)} added it to Today`] : ['pending', '↩', `${who(null)} moved it back to Pending`]
  return ['edited', '✏️', `${who(null)} edited it`]
}

/* ---------- 实时推送给面板 ---------- */
const clients = new Set()
const broadcast = (msg) => {
  for (const res of clients) res.write(`data: ${JSON.stringify(msg)}\n\n`)
}
function changed(t) {
  write(DATA, state)
  write(CHANGES, lastChange)
  broadcast({ type: 'task', task: t })
  refresh(t.id)
  if (lastChange[t.id]?.kind === 'done') notifyPoster(t).catch((e) => console.warn(`Couldn't tell the poster about #${t.id}: ${e.message}`))
}

/**
 * 任务被划掉时私信发任务的人：他不一定在机房频道里，看不到卡片更新。
 * 私信里放一张卡片，之后补写结果、撤销划掉，这张卡片也跟着更新。
 */
async function notifyPoster(t) {
  if (t.doneBy === t.creatorId) return
  const username = state.users.find((u) => u.id === t.creatorId)?.name.split(' ')[0].toLowerCase()
  if (!username) return
  const dm = await rc('im.create', { username })
  if (!dm?.success) return console.warn(`Couldn't open a direct message with ${username}: ${dm?.error}`)
  await rc('chat.postMessage', { roomId: dm.room._id, text: `✅ ${first(t.doneBy)} crossed off #${t.id}, which you posted.` })
  await postCard(t, dm.room._id)
}

/* ---------- HTTP ---------- */
const send = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json' })
  res.end(JSON.stringify(body))
}
const read = (req) =>
  new Promise((ok, fail) => {
    let s = ''
    req.on('data', (c) => (s += c))
    req.on('end', () => {
      try {
        ok(s ? JSON.parse(s) : {})
      } catch (e) {
        fail(e)
      }
    })
  })

createServer(async (req, res) => {
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-methods', 'GET,PUT,POST,OPTIONS')
  res.setHeader('access-control-allow-headers', 'content-type, x-board-user')
  if (req.method === 'OPTIONS') return res.end()
  const url = new URL(req.url, 'http://x')
  const m = url.pathname.match(/^\/api\/tasks\/(\d+)$/)
  try {
    if (url.pathname === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
      res.write(': connected\n\n')
      clients.add(res)
      req.on('close', () => clients.delete(res))
      return
    }
    if (url.pathname === '/rc/webhook' && req.method === 'POST') {
      const body = await read(req)
      send(res, 200, {})
      if (body.token !== env().WEBHOOK_TOKEN) return
      return onMessage(body).catch((e) => console.warn('Bot error:', e.message))
    }
    if (url.pathname === '/api/state' && req.method === 'GET') return send(res, 200, state ?? { empty: true })
    if (url.pathname === '/api/state' && req.method === 'PUT') {
      const b = await read(req)
      state = { dcs: b.dcs, users: b.users, tasks: b.tasks }
      write(DATA, state)
      broadcast({ type: 'state', state })
      for (const id of Object.keys(cards)) refresh(Number(id))
      return send(res, 200, { ok: true })
    }
    if (!state) return send(res, 503, { error: 'No board data yet. Open the board once so it can upload its starting data.' })
    if (url.pathname === '/api/post' && req.method === 'POST') {
      const { dcId, kind } = await read(req)
      const r = await postDaily(dcId, kind === 'report' ? 'report' : 'plan')
      return send(res, r.error ? 400 : 200, r)
    }
    if (url.pathname === '/api/post/undo' && req.method === 'POST') {
      const { channel } = await read(req)
      const r = await undoDaily(channel)
      return send(res, r.error ? 400 : 200, r)
    }
    if (m && req.method === 'PUT') {
      const t = await read(req)
      const i = state.tasks.findIndex((x) => x.id === t.id)
      const [kind, icon, text] = describe(i >= 0 ? state.tasks[i] : null, t, req.headers['x-board-user'])
      lastChange[t.id] = { kind, icon, text: `${text} on the Task Board`, at: Date.now() }
      if (i >= 0) state.tasks[i] = t
      else state.tasks.unshift(t)
      changed(t)
      return send(res, 200, { ok: true })
    }
    send(res, 404, { error: 'Not found' })
  } catch (e) {
    send(res, 500, { error: e.message })
  }
}).listen(PORT, () => {
  console.log(`Task Board server on http://localhost:${PORT}`)
  // 重启后把聊天里已有的卡片刷成最新（状态可能在停机期间过了 03:00）
  for (const id of Object.keys(cards)) refresh(Number(id))
})
