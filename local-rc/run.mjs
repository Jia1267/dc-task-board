// 本机 Rocket.Chat + 机器人 + 面板，一条命令管理：
//
//   npm run local          启动全部（第一次会自动建账号、频道、机器人账号和 Webhook）
//   npm run local:stop     停掉 Rocket.Chat（数据保留，下次秒开）
//   npm run local:remove   全部删除：容器、数据库、镜像、本地数据
//
// 机器人不是 Rocket.Chat App（免费版不允许装私有 App），而是：
// 一个普通的 bot 账号 taskbot + 一个 Outgoing Webhook，逻辑都在 server.mjs。
//
// 演示账号的密码在 local-rc/data/local.env（只在本机，不进 git）。

import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const dataDir = join(here, 'data')
const envFile = join(dataDir, 'local.env')
const RC = 'http://localhost:3000'

/** 面板的演示账号 → Rocket.Chat 账号（用户名 = 名字小写） */
const PEOPLE = [
  ['Lina Li', ['dallas-dc', 'kansas-dc']],
  ['Kevin Zhang', ['dallas-dc', 'kansas-dc']],
  ['Emily Wu', ['dallas-dc', 'kansas-dc']],
  ['Tom Rivera', ['dallas-dc']],
  ['Jason Park', ['dallas-dc']],
  ['Marco Diaz', ['kansas-dc']],
  ['Ryan Lee', ['kansas-dc']],
]

const log = (s) => console.log(`\x1b[36m[local]\x1b[0m ${s}`)
const sh = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' && cmd !== 'docker', ...opts })
  if (r.status !== 0 && !opts.allowFail) throw new Error(`${cmd} ${args.join(' ')} failed`)
  return r
}
const compose = (...args) => sh('docker', ['compose', '-f', join(here, 'docker-compose.yml'), '--env-file', envFile, ...args])

function readEnv() {
  if (!existsSync(envFile)) return {}
  return Object.fromEntries(
    readFileSync(envFile, 'utf8')
      .split('\n')
      .filter((l) => l.includes('='))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
  )
}
function writeEnv(env) {
  mkdirSync(dataDir, { recursive: true })
  writeFileSync(
    envFile,
    '# Local demo only. Passwords for http://localhost:3000 (Rocket.Chat). Deleted by npm run local:remove\n' +
      Object.entries(env)
        .map(([k, v]) => `${k}=${v}`)
        .join('\n') +
      '\n',
  )
}
const BOT_AVATAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="#6E56CF"/><path d="M19 33l9 9 17-19" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const pw = () => `Tb-${randomBytes(6).toString('hex')}`

async function rest(path, { token, body, method } = {}) {
  const res = await fetch(`${RC}/api/v1/${path}`, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: { 'content-type': 'application/json', ...(token ? { 'X-Auth-Token': token.authToken, 'X-User-Id': token.userId } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  return res.json().catch(() => ({}))
}

async function waitForRc() {
  log('Waiting for Rocket.Chat to start (first time takes 1–2 minutes)…')
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${RC}/api/info`)
      if (r.ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 3000))
  }
  throw new Error('Rocket.Chat did not start in 6 minutes. See: docker compose -p dctask-rc logs rocketchat')
}

async function up() {
  const env = readEnv()
  if (!env.RC_ADMIN_PASS) Object.assign(env, { RC_ADMIN_PASS: pw(), DEMO_USER_PASS: pw() })
  if (!env.BOT_PASS) Object.assign(env, { BOT_PASS: pw(), WEBHOOK_TOKEN: randomBytes(12).toString('hex') })
  writeEnv(env)

  log('Starting Rocket.Chat in Docker…')
  compose('up', '-d')
  await waitForRc()

  const login = await rest('login', { body: { user: 'admin', password: env.RC_ADMIN_PASS } })
  if (login.status !== 'success') throw new Error(`Admin login failed: ${JSON.stringify(login)}`)
  const token = login.data

  if (!env.SETUP) {
    log('Creating demo accounts, channels, the taskbot account and its webhook…')
    for (const [name] of PEOPLE) {
      const username = name.split(' ')[0].toLowerCase()
      await rest('users.create', {
        token,
        body: { name, username, email: `${username}@example.test`, password: env.DEMO_USER_PASS, verified: true, joinDefaultChannels: false, requirePasswordChange: false },
      })
    }
    // 机器人要 user 角色：更新卡片时需要删除自己发的旧卡片
    await rest('users.create', {
      token,
      body: { name: 'Task Board', username: 'taskbot', email: 'taskbot@example.test', password: env.BOT_PASS, verified: true, roles: ['bot', 'user'], joinDefaultChannels: false, requirePasswordChange: false },
    })
    for (const channel of ['dallas-dc', 'kansas-dc']) {
      const members = PEOPLE.filter(([, ch]) => ch.includes(channel)).map(([n]) => n.split(' ')[0].toLowerCase())
      const made = await rest('channels.create', { token, body: { name: channel, members: [...members, 'taskbot'] } })
      if (!made.success) {
        // 频道已经有了（旧版本建的）：把机器人拉进去
        const info = await rest(`channels.info?roomName=${channel}`, { token })
        const bot = await rest('users.info?username=taskbot', { token })
        await rest('channels.invite', { token, body: { roomId: info.channel._id, userId: bot.user._id } })
      }
    }
    // 频道里每条消息送给机器人（Outgoing Webhook：免费版自带）
    const hook = await rest('integrations.create', {
      token,
      body: {
        type: 'webhook-outgoing',
        name: 'Task Board',
        enabled: true,
        event: 'sendMessage',
        channel: 'all_public_channels,all_private_groups,all_direct_messages',
        urls: ['http://host.docker.internal:8787/rc/webhook'],
        username: 'taskbot',
        token: env.WEBHOOK_TOKEN,
        scriptEnabled: false,
      },
    })
    if (!hook.success) throw new Error(`Couldn't create the webhook: ${hook.error}`)
    env.SETUP = '2'
    writeEnv(env)
  }
  if (env.SETUP === '2') {
    // 和面板里的演示一样：发卡片的显示为「Task Board」，头像是紫底白勾
    await rest('settings/UI_Use_Real_Name', { token, body: { value: true } })
    const bot = await rest('users.info?username=taskbot', { token })
    const form = new FormData()
    form.append('userId', bot.user._id)
    form.append('image', new Blob([BOT_AVATAR], { type: 'image/svg+xml' }), 'task-board.svg')
    await fetch(`${RC}/api/v1/users.setAvatar`, { method: 'POST', headers: { 'X-Auth-Token': token.authToken, 'X-User-Id': token.userId }, body: form })
    env.SETUP = '3'
    writeEnv(env)
  }
  if (env.SETUP === '3') {
    // 今日安排 / 汇报整份发成一条：默认一条消息最多 5000 字，一天的任务常常超过
    await rest('settings/Message_MaxAllowedSize', { token, body: { value: 50000 } })
    env.SETUP = '4'
    writeEnv(env)
  }

  log('Starting the Task Board server + bot (8787) and board (5173)…')
  const kids = [
    // 固定 8787：面板的 VITE_API 指向这里；外面带进来的 PORT（例如预览工具设的 5173）不能用
    spawn(process.execPath, [join(here, 'server.mjs')], { stdio: 'inherit', env: { ...process.env, PORT: '8787' } }),
    spawn('npx', ['vite', '--port', '5173', '--strictPort'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, VITE_API: 'http://localhost:8787' } }),
  ]
  const stop = () => kids.forEach((k) => k.kill())
  process.on('SIGINT', stop)
  process.on('exit', stop)
  console.log(`
  Ready:
    Task Board   http://localhost:5173
    Rocket.Chat  http://localhost:3000   (channels #dallas-dc, #kansas-dc)
    Accounts     tom, jason, marco, ryan, lina, kevin, emily (+ admin)
    Passwords    local-rc/data/local.env
  In Rocket.Chat, mention a task (#12090 or its link) to get a live task card.
  Ctrl+C stops the board; npm run local:stop stops Rocket.Chat.
`)
}

function stop() {
  log('Stopping Rocket.Chat (data kept)…')
  compose('stop')
}

function remove() {
  log('Removing Rocket.Chat containers, database volume and images…')
  if (!existsSync(envFile)) writeEnv({ RC_ADMIN_PASS: 'x' })
  compose('down', '--volumes', '--rmi', 'all', '--remove-orphans')
  rmSync(dataDir, { recursive: true, force: true })
  log('Done. Everything for the local Rocket.Chat demo is gone (source code in local-rc/ stays).')
}

const cmd = process.argv[2] ?? 'up'
if (cmd === 'up') {
  up().catch((e) => {
    console.error(e.message)
    process.exit(1)
  })
} else if (cmd === 'stop') stop()
else if (cmd === 'remove') remove()
else console.log('Usage: node local-rc/run.mjs [up|stop|remove]')
