export type Role = 'staff' | 'admin' | 'tech'

export interface User {
  id: string
  name: string
  /** 部门，例如 Support / Operation / Sales */
  dept: string
  role: Role
  /** 机房人员所属的数据中心 */
  dcId?: string
}

export interface DataCenter {
  id: string
  name: string
  /** 短代码，例如 DAL */
  code: string
  /** 机房当地时区（IANA），截止时间按它显示 */
  tz: string
}

export type Urgency = 'P1' | 'P2' | 'P3' | 'P4'

export interface Note {
  id: string
  by: string
  at: number
  text: string
}

export interface Task {
  id: number
  type: string
  subType: string
  title: string
  description: string
  urgency: Urgency
  /** 截止时间（毫秒时间戳），可空 */
  due: number | null
  quantity: number
  /** 服务器 / 机柜 / 位置 */
  target: string
  dcId: string
  /** 指定处理人；为空表示整个机房都可以接 */
  assigneeId: string | null
  creatorId: string
  createdAt: number
  /** 圈选的周期（见 cycle.ts）。只在同一周期内高亮 */
  pickedCycle: string | null
  pickedBy: string | null
  doneAt: number | null
  doneBy: string | null
  notes: Note[]
}

/** 任务在面板上的位置，由时间推导，不单独存储 */
export type TaskState = 'today' | 'open' | 'doneToday' | 'archived'
