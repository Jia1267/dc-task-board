import { useState } from 'react'
import { fromZoneInput, toZoneInput, tzAbbr } from '../domain/cycle'
import { TASK_TYPES, URGENCY } from '../domain/task'
import type { Urgency } from '../domain/types'
import { now, useStore, type NewTask } from '../store'
import { short, toast } from '../ui'
import { Dialog, OField, OSelect, btn, oInput } from './bits'

const TEMPLATE = 'Background:\n\nSteps:\n1. \n2. \n\nWhen done:'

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
  /** 截止时间没填完整（浏览器给的值是空的，但输入框里有字） */
  const [dueBad, setDueBad] = useState(false)
  const set = <K extends keyof NewTask>(k: K, v: NewTask[K]) => setF((x) => ({ ...x, [k]: v }))
  const techs = users.filter((u) => u.role === 'tech' && u.dcId === f.dcId)
  const dcName = dcs.find((d) => d.id === f.dcId)?.name
  const dc = dcs.find((d) => d.id === f.dcId)
  const tz = dc?.tz ?? 'America/Chicago'
  const titleError = tried && !f.title.trim() ? 'Enter a subject so DC staff can recognize the task at a glance' : undefined
  // 修改旧任务时，没动过的截止时间即使已过也不拦
  const duePast = f.due !== null && f.due < now() && f.due !== existing?.due
  const dueError = dueBad ? 'Due time is incomplete: fill in date, hour and minute' : duePast ? 'This time has already passed; pick a later time' : undefined

  const save = () => {
    setTried(true)
    if (!f.title.trim() || dueError) return
    const clean = { ...f, title: f.title.trim(), description: f.description === TEMPLATE ? '' : f.description.trim() }
    if (existing) {
      updateTask(existing.id, clean)
      toast(`Saved changes to${short(clean.title)}`)
      onSaved(existing.id)
    } else {
      const id = createTask(clean)
      toast(`Posted to the ${dcName} board, visible to ${f.assigneeId ? users.find((u) => u.id === f.assigneeId)?.name : `everyone at ${dcName}`}. Track progress in My Posts`)
      onSaved(id)
    }
  }

  return (
    <Dialog
      wide
      title={existing ? `Edit Task #${existing.id}` : 'New Task'}
      onClose={onClose}
      footer={
        <>
          <button onClick={onClose} className={btn.text}>Cancel</button>
          <span className="ml-auto hidden text-xs text-neutral-500 sm:inline">
            {existing ? 'Everyone sees the changes right away' : `Will appear under Pending on the ${dcName} board`}
          </span>
          <button onClick={save} className={`${btn.primary} max-sm:ml-auto`}>{existing ? 'Save' : 'Post Task'}</button>
        </>
      }
    >
      <div className="grid gap-x-4 gap-y-5 p-5 sm:grid-cols-2 sm:p-6">
        <OField label="Subject" required error={titleError} className="sm:col-span-2">
          <input autoFocus value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. DAL-R12-07: add 2 × 4TB NVMe" className={oInput} />
        </OField>

        <OField label="Data Center" required>
          <OSelect value={f.dcId} onChange={(v) => setF((x) => ({ ...x, dcId: v, assigneeId: null }))}>
            {dcs.map((d) => (
              <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
            ))}
          </OSelect>
        </OField>
        <OField label="Assign to">
          <OSelect value={f.assigneeId ?? ''} onChange={(v) => set('assigneeId', v || null)}>
            <option value="">Anyone at {dcName}</option>
            {techs.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </OSelect>
        </OField>

        <div className="sm:col-span-2">
          <div className="mb-1.5 text-xs text-neutral-500">Urgency</div>
          <div className="grid grid-cols-4 gap-2">
            {(Object.keys(URGENCY) as Urgency[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => set('urgency', u)}
                aria-pressed={f.urgency === u}
                className={`flex items-center justify-center gap-1.5 rounded border py-2 text-sm transition-colors ${
                  f.urgency === u ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700 ring-1 ring-brand-600' : 'border-neutral-300 text-neutral-600 hover:border-neutral-500'
                }`}
              >
                <span className={`size-2 rounded-full ${URGENCY[u].dot}`} />
                {URGENCY[u].label}
              </button>
            ))}
          </div>
        </div>

        <OField label="Type">
          <OSelect value={f.type} onChange={(v) => setF((x) => ({ ...x, type: v, subType: TASK_TYPES[v][0] }))}>
            {Object.keys(TASK_TYPES).map((t) => <option key={t}>{t}</option>)}
          </OSelect>
        </OField>
        <OField label="SubType">
          <OSelect value={f.subType} onChange={(v) => set('subType', v)}>
            {TASK_TYPES[f.type].map((t) => <option key={t}>{t}</option>)}
          </OSelect>
        </OField>

        <OField label={`Due (${dc?.name} local time, ${tzAbbr(tz)})`} error={dueError} hint="DC staff see exactly this time">
          <input
            type="datetime-local"
            value={f.due ? toZoneInput(f.due, tz) : ''}
            min={toZoneInput(now(), tz)}
            onChange={(e) => {
              setDueBad(e.target.validity.badInput)
              set('due', e.target.value ? fromZoneInput(e.target.value, tz) : null)
            }}
            className={oInput}
          />
        </OField>
        <OField label="Quantity">
          <input type="number" min={1} value={f.quantity} onChange={(e) => set('quantity', Math.max(1, Number(e.target.value) || 1))} className={oInput} />
        </OField>

        <OField label="Object (server / rack / IP)" className="sm:col-span-2">
          <input value={f.target} onChange={(e) => set('target', e.target.value)} placeholder="e.g. DAL-R12-07 · 203.0.113.28" className={oInput} />
        </OField>

        <OField label="Comment" hint="Fill in background and steps so DC staff don't need to message you" className="sm:col-span-2">
          <textarea rows={8} value={f.description} onChange={(e) => set('description', e.target.value)} className={`${oInput} resize-y leading-relaxed`} />
        </OField>
      </div>
    </Dialog>
  )
}
