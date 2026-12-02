import { useState } from 'react'
import { TIME_ZONE } from '../domain/cycle'
import { TASK_TYPES, URGENCY } from '../domain/task'
import type { Urgency } from '../domain/types'
import { now, useStore, type NewTask } from '../store'
import { toast } from '../ui'
import { Field, Sheet, btn, inputCls } from './bits'

/* datetime-local 的值按美中时间解释，避免不同地区的同事看到不同截止时间 */
function toCTInput(ts: number): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ts))
      .map((x) => [x.type, x.value]),
  )
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}
function fromCTInput(v: string): number {
  // 先当作 UTC 解析，再按该时刻的美中偏移量修正
  const guess = Date.parse(v + ':00Z')
  const offset = guess - Date.parse(toCTInput(guess) + ':00Z')
  return guess + offset
}

const TEMPLATE = '背景：\n\n步骤：\n1. \n2. \n\n完成后：'

export function TaskForm({ editId, defaultDc, onClose, onSaved }: { editId?: number; defaultDc?: string; onClose: () => void; onSaved: (id: number) => void }) {
  const dcs = useStore((s) => s.dcs)
  const users = useStore((s) => s.users)
  const existing = useStore((s) => s.tasks.find((t) => t.id === editId))
  const createTask = useStore((s) => s.createTask)
  const updateTask = useStore((s) => s.updateTask)

  const [f, setF] = useState<NewTask>(
    existing ?? {
      type: 'DC Visit',
      subType: 'Addon',
      title: '',
      description: TEMPLATE,
      urgency: 'P3',
      due: null,
      quantity: 1,
      target: '',
      dcId: defaultDc ?? dcs[0].id,
      assigneeId: null,
    },
  )
  const [tried, setTried] = useState(false)
  const set = <K extends keyof NewTask>(k: K, v: NewTask[K]) => setF((x) => ({ ...x, [k]: v }))
  const techs = users.filter((u) => u.role === 'tech' && u.dcId === f.dcId)
  const dcName = dcs.find((d) => d.id === f.dcId)?.name
  const valid = f.title.trim() && f.dcId

  const save = () => {
    setTried(true)
    if (!valid) return
    const clean = { ...f, title: f.title.trim(), description: f.description === TEMPLATE ? '' : f.description.trim() }
    if (existing) {
      updateTask(existing.id, clean)
      toast(`已保存 #${existing.id} 的修改`)
      onSaved(existing.id)
    } else {
      const id = createTask(clean)
      toast(`已发布 #${id} 到 ${dcName} 面板，${f.assigneeId ? users.find((u) => u.id === f.assigneeId)?.name : `${dcName} 机房所有人`}都能看到`)
      onSaved(id)
    }
  }

  return (
    <Sheet
      title={existing ? `修改任务 #${existing.id}` : '发布新任务'}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            {existing ? '修改后所有人立即看到新内容' : `将出现在 ${dcName} 面板的"待处理"里`}
          </span>
          <div className="flex gap-2">
            <button onClick={onClose} className={btn.ghost}>取消</button>
            <button onClick={save} className={btn.primary}>{existing ? '保存修改' : '发布任务'}</button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <Field label="任务标题" required>
          <input
            autoFocus
            value={f.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="例如：DAL-R12-07：加装 2 块 4TB NVMe"
            className={`${inputCls} ${tried && !f.title.trim() ? 'border-red-400' : ''}`}
          />
          {tried && !f.title.trim() && <span className="mt-1 block text-xs text-red-600">请填写标题，机房同事靠它一眼认出任务</span>}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="数据中心" required>
            <select value={f.dcId} onChange={(e) => setF((x) => ({ ...x, dcId: e.target.value, assigneeId: null }))} className={inputCls}>
              {dcs.map((d) => (
                <option key={d.id} value={d.id}>{d.name}（{d.code}）</option>
              ))}
            </select>
          </Field>
          <Field label="指派给">
            <select value={f.assigneeId ?? ''} onChange={(e) => set('assigneeId', e.target.value || null)} className={inputCls}>
              <option value="">{dcName} 机房（任何人）</option>
              {techs.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="紧急程度">
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(URGENCY) as Urgency[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => set('urgency', u)}
                aria-pressed={f.urgency === u}
                className={`flex items-center justify-center gap-1.5 rounded-md border py-2 text-sm ${
                  f.urgency === u ? 'border-brand-500 bg-brand-50 font-medium text-brand-700' : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className={`size-2 rounded-full ${URGENCY[u].dot}`} />
                {URGENCY[u].label}
              </button>
            ))}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="类型">
            <select value={f.type} onChange={(e) => setF((x) => ({ ...x, type: e.target.value, subType: TASK_TYPES[e.target.value][0] }))} className={inputCls}>
              {Object.keys(TASK_TYPES).map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="子类型">
            <select value={f.subType} onChange={(e) => set('subType', e.target.value)} className={inputCls}>
              {TASK_TYPES[f.type].map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-[1fr_96px] gap-3">
          <Field label="截止时间（美中时间）">
            <input
              type="datetime-local"
              value={f.due ? toCTInput(f.due) : ''}
              min={toCTInput(now())}
              onChange={(e) => set('due', e.target.value ? fromCTInput(e.target.value) : null)}
              className={inputCls}
            />
          </Field>
          <Field label="数量">
            <input type="number" min={1} value={f.quantity} onChange={(e) => set('quantity', Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
          </Field>
        </div>

        <Field label="对象（服务器 / 机柜 / IP）">
          <input value={f.target} onChange={(e) => set('target', e.target.value)} placeholder="例如：DAL-R12-07 · 203.0.113.28" className={inputCls} />
        </Field>

        <Field label="说明" hint="按模板写清背景和步骤，机房同事不用再私聊追问">
          <textarea rows={8} value={f.description} onChange={(e) => set('description', e.target.value)} className={`${inputCls} font-mono text-[13px] leading-relaxed`} />
        </Field>
      </div>
    </Sheet>
  )
}
