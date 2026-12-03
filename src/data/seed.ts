import { cycleOf, cycleStart } from '../domain/cycle'
import type { DataCenter, Note, Task, User } from '../domain/types'

/**
 * 演示数据：人名、服务器名、IP 全部是虚构的（IP 用文档保留段 203.0.113.0/24）。
 * 正式版这里换成公司账号系统和任务接口。
 */
export const SEED_DCS: DataCenter[] = [
  { id: 'dal', name: 'Dallas', code: 'DAL', tz: 'America/Chicago' },
  { id: 'ks', name: 'Kansas', code: 'KS', tz: 'America/Chicago' },
]

export const SEED_USERS: User[] = [
  { id: 'u1', name: 'Lina Li', dept: 'Support', role: 'staff' },
  { id: 'u2', name: 'Kevin Zhang', dept: 'Operation Lead', role: 'admin' },
  { id: 'u3', name: 'Emily Wu', dept: 'Sales', role: 'staff' },
  { id: 'u4', name: 'Tom Rivera', dept: 'Dallas DC', role: 'tech', dcId: 'dal' },
  { id: 'u5', name: 'Jason Park', dept: 'Dallas DC', role: 'tech', dcId: 'dal' },
  { id: 'u6', name: 'Marco Diaz', dept: 'Kansas DC', role: 'tech', dcId: 'ks' },
  { id: 'u7', name: 'Ryan Lee', dept: 'Kansas DC', role: 'tech', dcId: 'ks' },
]

const H = 3_600_000

export function seedTasks(now: number): Task[] {
  const today = cycleOf(now)
  const start = cycleStart(now)
  const yesterday = cycleOf(start - 1)
  // "今天"内的时间点：本周期开始到现在之间
  const inToday = (f: number) => Math.round(start + (now - start) * f)
  let n = 0
  const note = (by: string, at: number, text: string): Note => ({ id: `n${++n}`, by, at, text })

  const t = (p: Partial<Task> & Pick<Task, 'id' | 'title' | 'dcId'>): Task => ({
    type: 'DC Visit',
    subType: 'Other',
    description: '',
    urgency: 'P3',
    due: null,
    quantity: 1,
    target: '',
    assigneeId: null,
    creatorId: 'u1',
    createdAt: start - 20 * H,
    pickedCycle: null,
    pickedBy: null,
    doneAt: null,
    doneBy: null,
    notes: [],
    ...p,
  })

  return [
    t({
      id: 12083, dcId: 'dal', subType: 'Addon', urgency: 'P2', creatorId: 'u1',
      title: 'DAL-R12-07：加装 2 块 4TB NVMe',
      target: 'DAL-R12-07 · 203.0.113.28',
      quantity: 2,
      due: start + 30 * H,
      description:
        '背景：客户 #20481 订购了 2 × 4TB NVMe 加购（Addon #77120）。\n配置：2× Xeon Gold / 256GB / 1U / 240GB SSD + 2 × 2TB SSD\n\n步骤：\n1. 提前通知客户并关机\n2. 安装 2 块 4TB NVMe\n3. 开机，BIOS 里确认识别\n4. 回复工单并贴上截图',
      pickedCycle: today, pickedBy: 'u4',
      notes: [note('u4', inToday(0.4), '已经和客户约好 14:00 关机。')],
    }),
    t({
      id: 12090, dcId: 'dal', type: 'Hardware', subType: 'Power', urgency: 'P1', creatorId: 'u2',
      title: 'DAL-R03-15 无法开机，检查电源',
      target: 'DAL-R03-15', assigneeId: 'u5', due: now + 3 * H,
      description: '客户反馈远程重启后再也没起来，IPMI 也连不上。先查 PDU 口和电源模块。',
      pickedCycle: today, pickedBy: 'u5', createdAt: inToday(0.2),
    }),
    t({
      id: 12071, dcId: 'dal', type: 'Routine', subType: 'Other', urgency: 'P3', creatorId: 'u2',
      title: 'R08 机柜理线并补贴标签',
      target: '机柜 R08',
      description: '上次巡检发现 R08 后面线很乱，顺便把缺的标签补上。',
      createdAt: start - 50 * H,
      pickedCycle: yesterday, pickedBy: 'u4',
      notes: [note('u4', start - 4 * H, '做了一半：上半部分（U1–U20）已理好，下半部分明天继续。')],
    }),
    t({
      id: 12076, dcId: 'dal', subType: 'Rack / Unrack', urgency: 'P3', creatorId: 'u3',
      title: '回收下架服务器 DAL-R05-01 ~ 04', target: 'DAL-R05-01 ~ 04', quantity: 4,
      due: start + 72 * H,
      description: '客户合同已到期，数据已确认清除。下架后放入备件区并登记。',
    }),
    t({
      id: 12068, dcId: 'dal', type: 'Routine', subType: 'Inventory', urgency: 'P4', creatorId: 'u2',
      title: '盘点备件库存（硬盘 / 内存）',
      description: '月底前把备件数量更新到共享表格。', due: start + 6 * 24 * H,
    }),
    t({
      id: 12079, dcId: 'dal', type: 'Hardware', subType: 'Part Replacement', urgency: 'P2', creatorId: 'u1',
      title: '更换 DAL-R10-22 故障内存（DIMM B2）', target: 'DAL-R10-22',
      pickedCycle: today, pickedBy: 'u4', doneAt: inToday(0.7), doneBy: 'u4',
      notes: [note('u4', inToday(0.7), '已更换，memtest 跑完一轮无报错。')],
    }),
    t({
      id: 12088, dcId: 'ks', type: 'Network', subType: 'Cable / Port', urgency: 'P1', creatorId: 'u1',
      title: 'KS-B22-28：交换机端口 Gi0/12 闪断，检查网线',
      target: 'KS-B22-28 · 203.0.113.59', due: now + 2 * H,
      description: '监控显示过去 2 小时端口 up/down 14 次。先换网线，不行换端口。',
      pickedCycle: today, pickedBy: 'u6', createdAt: inToday(0.3),
    }),
    t({
      id: 12084, dcId: 'ks', subType: 'OS Reinstall', urgency: 'P2', creatorId: 'u1',
      title: 'KS-B07-03 插入 USB 安装盘以便重装系统', target: 'KS-B07-03', assigneeId: 'u7',
      description: '客户要装 Proxmox，IPMI 挂载 ISO 太慢，请直接插 U 盘。',
    }),
    t({
      id: 12085, dcId: 'ks', subType: 'Rack / Unrack', urgency: 'P3', creatorId: 'u2',
      title: '新机上架 4 台（B30 机柜）', target: '机柜 B30', quantity: 4,
      due: start + 48 * H,
      description: '货已到仓库，上架后接好电源和上联，把 IPMI IP 发到群里。',
    }),
    t({
      id: 12080, dcId: 'ks', type: 'Hardware', subType: 'Part Replacement', urgency: 'P2', creatorId: 'u3',
      title: 'KS-B15-11 更换 RAID 卡电池', target: 'KS-B15-11',
      pickedCycle: today, pickedBy: 'u7', doneAt: inToday(0.6), doneBy: 'u7',
    }),
    t({
      id: 12062, dcId: 'ks', type: 'Routine', subType: 'Inspection', urgency: 'P4', creatorId: 'u2',
      title: '机房温湿度巡检并记录', due: start - 2 * H, createdAt: start - 70 * H,
    }),
    // 之前几天完成的，已在"已完成"组
    t({
      id: 12050, dcId: 'dal', type: 'Network', subType: 'IP/VLAN', urgency: 'P2',
      title: 'DAL-R02-11 改到 VLAN 120', doneAt: start - 5 * H, doneBy: 'u5', createdAt: start - 30 * H,
    }),
    t({
      id: 12052, dcId: 'ks', subType: 'Addon', urgency: 'P3',
      title: 'KS-B11-02 加装 64GB 内存', doneAt: start - 7 * H, doneBy: 'u6', createdAt: start - 40 * H,
    }),
    t({
      id: 12041, dcId: 'dal', type: 'Hardware', subType: 'Part Replacement', urgency: 'P1',
      title: 'DAL-R07-03 更换故障硬盘（Bay 2）', doneAt: start - 29 * H, doneBy: 'u4', createdAt: start - 34 * H,
    }),
  ]
}
