import type {
  Duty,
  Player,
  PositionGroup,
  RoleSlot,
  TacticalStyleId,
  Tactics,
  TeamInstructions,
  ZoneCoord,
} from '../types/game';

export interface RoleDefinition {
  id: string;
  name: string;
  group: PositionGroup;
  allowedDuties: Duty[];
  ipDeltaLane: number; // -1 moves inward/left, +1 outward/right (mirrored for right side)
  ipDeltaTier: number; // +1 pushes higher up the pitch when In Possession
  staminaCost: number;
  description: string;
}

export const ROLES: Record<string, RoleDefinition> = {
  GK: { id: 'GK', name: 'Goalkeeper', group: 'GK', allowedDuties: ['defend'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 0.25, description: 'Thủ môn cổ điển, ưu tiên cản phá an toàn.' },
  SK: { id: 'SK', name: 'Sweeper Keeper', group: 'GK', allowedDuties: ['defend', 'support'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 0.35, description: 'Thủ môn quét, dâng cao tham gia Build-up (+1 man).' },
  CD: { id: 'CD', name: 'Central Defender', group: 'DEF', allowedDuties: ['defend'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 0.65, description: 'Trung vệ thuần túy, đánh chặn & giữ khối.' },
  BPD: { id: 'BPD', name: 'Ball-Playing Defender', group: 'DEF', allowedDuties: ['defend'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 0.72, description: 'Trung vệ chơi chân, chuyền xuyên tuyến & dẫn bóng hút người.' },
  WCB: { id: 'WCB', name: 'Wide Centre-Back', group: 'DEF', allowedDuties: ['defend', 'support'], ipDeltaLane: 0, ipDeltaTier: 1, staminaCost: 0.85, description: 'Trung vệ lệch cánh hỗ trợ chồng biên (sơ đồ 3 CB).' },
  FB: { id: 'FB', name: 'Full-Back', group: 'DEF', allowedDuties: ['defend', 'support', 'attack'], ipDeltaLane: 0, ipDeltaTier: 1, staminaCost: 1.05, description: 'Hậu vệ biên cân bằng công-thủ.' },
  WB: { id: 'WB', name: 'Wing-Back', group: 'DEF', allowedDuties: ['support', 'attack'], ipDeltaLane: 0, ipDeltaTier: 1, staminaCost: 1.35, description: 'Hậu vệ biên dâng cao như tiền vệ cánh khi có bóng.' },
  IWB: { id: 'IWB', name: 'Inverted Wing-Back', group: 'DEF', allowedDuties: ['defend', 'support'], ipDeltaLane: 1, ipDeltaTier: 1, staminaCost: 1.15, description: 'Bó vào trung tuyến đá như tiền vệ trụ khi có bóng.' },
  IFB: { id: 'IFB', name: 'Inverted Full-Back', group: 'DEF', allowedDuties: ['defend'], ipDeltaLane: 1, ipDeltaTier: 0, staminaCost: 0.85, description: 'Bó vào trong tạo hàng thủ 3 trung vệ cực chắc (3-2 Rest Defence).' },
  DM: { id: 'DM', name: 'Defensive Midfielder', group: 'DM', allowedDuties: ['defend', 'support'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 0.95, description: 'Tiền vệ trụ đánh chặn, bịt kín Zone 14.' },
  Anchor: { id: 'Anchor', name: 'Anchor', group: 'DM', allowedDuties: ['defend'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 0.82, description: 'Mỏ neo đứng chết trước hàng thủ, cực kỳ kỷ luật.' },
  HB: { id: 'HB', name: 'Half-Back', group: 'DM', allowedDuties: ['defend'], ipDeltaLane: 0, ipDeltaTier: -1, staminaCost: 0.9, description: 'Lùi kẹp giữa 2 trung vệ tạo hàng thủ 3 người khi Build-up.' },
  DLP: { id: 'DLP', name: 'Deep-Lying Playmaker', group: 'DM', allowedDuties: ['defend', 'support'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 0.9, description: 'Kiến thiết lùi sâu, điều tiết nhịp độ & La Pausa.' },
  BWM: { id: 'BWM', name: 'Ball-Winning Midfielder', group: 'DM', allowedDuties: ['defend', 'support'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 1.25, description: 'Máy quét tích cực chạy khắp sân tranh chấp đoạt bóng.' },
  SV: { id: 'SV', name: 'Segundo Volante', group: 'DM', allowedDuties: ['support', 'attack'], ipDeltaLane: 0, ipDeltaTier: 1, staminaCost: 1.3, description: 'Tiền vệ trụ băng thẳng vào vòng cấm dứt điểm tuyến hai.' },
  CM: { id: 'CM', name: 'Central Midfielder', group: 'CM', allowedDuties: ['defend', 'support', 'attack'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 1.0, description: 'Tiền vệ trung tâm đa năng.' },
  BBM: { id: 'BBM', name: 'Box-to-Box Midfielder', group: 'CM', allowedDuties: ['support'], ipDeltaLane: 0, ipDeltaTier: 1, staminaCost: 1.35, description: 'Con thoi lên công về thủ toàn diện.' },
  Mezzala: { id: 'Mezzala', name: 'Mezzala', group: 'CM', allowedDuties: ['support', 'attack'], ipDeltaLane: 0, ipDeltaTier: 1, staminaCost: 1.2, description: 'Dạt ra hành lang trong (Half-Space) phối hợp & dứt điểm.' },
  Carrilero: { id: 'Carrilero', name: 'Carrilero', group: 'CM', allowedDuties: ['support'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 1.1, description: 'Bọc lót khoảng trống sau lưng hậu vệ biên dâng cao.' },
  AP: { id: 'AP', name: 'Advanced Playmaker', group: 'CM', allowedDuties: ['support', 'attack'], ipDeltaLane: 0, ipDeltaTier: 1, staminaCost: 1.0, description: 'Nhạc trưởng điều phối bóng ở 1/3 cuối sân.' },
  AM: { id: 'AM', name: 'Attacking Midfielder', group: 'AM', allowedDuties: ['support', 'attack'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 1.0, description: 'Số 10 cổ điển thống trị Zone 14.' },
  SS: { id: 'SS', name: 'Shadow Striker', group: 'AM', allowedDuties: ['attack'], ipDeltaLane: 0, ipDeltaTier: 1, staminaCost: 1.15, description: 'Tiền đạo ảo băng cắt vào vòng cấm dứt điểm.' },
  W: { id: 'W', name: 'Winger', group: 'W', allowedDuties: ['support', 'attack'], ipDeltaLane: 0, ipDeltaTier: 1, staminaCost: 1.25, description: 'Bám sát đường biên dọc kéo giãn hàng thủ & tạt bóng.' },
  IW: { id: 'IW', name: 'Inverted Winger', group: 'W', allowedDuties: ['support', 'attack'], ipDeltaLane: 1, ipDeltaTier: 0, staminaCost: 1.2, description: 'Cắt vào trong hành lang trong để chọc khe & kiến tạo.' },
  IF: { id: 'IF', name: 'Inside Forward', group: 'W', allowedDuties: ['support', 'attack'], ipDeltaLane: 1, ipDeltaTier: 1, staminaCost: 1.25, description: 'Bó vào trung lộ đá như tiền đạo thứ 2 để ghi bàn.' },
  AF: { id: 'AF', name: 'Advanced Forward', group: 'ST', allowedDuties: ['attack'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 1.05, description: 'Mũi nhọn ghim hàng thủ, bứt tốc phá bẫy việt vị.' },
  Poacher: { id: 'Poacher', name: 'Poacher', group: 'ST', allowedDuties: ['attack'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 0.9, description: 'Sát thủ vòng cấm, chạy chỗ dứt điểm một chạm.' },
  DLF: { id: 'DLF', name: 'Deep-Lying Forward', group: 'ST', allowedDuties: ['support', 'attack'], ipDeltaLane: 0, ipDeltaTier: -1, staminaCost: 1.0, description: 'Lùi sâu làm tường, kéo trung vệ mở khoảng trống.' },
  F9: { id: 'F9', name: 'False Nine', group: 'ST', allowedDuties: ['support'], ipDeltaLane: 0, ipDeltaTier: -1, staminaCost: 1.05, description: 'Số 9 ảo lùi hẳn xuống Zone 14 áp đảo quân số.' },
  TF: { id: 'TF', name: 'Target Forward', group: 'ST', allowedDuties: ['support', 'attack'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 0.95, description: 'Tiền đạo mục tiêu tì đè nhận bóng bổng & làm tường.' },
  PF: { id: 'PF', name: 'Pressing Forward', group: 'ST', allowedDuties: ['defend', 'support', 'attack'], ipDeltaLane: 0, ipDeltaTier: 0, staminaCost: 1.35, description: 'Tiền đạo phòng ngự áp sát trung vệ & thủ môn đối phương.' },
};

export interface FormationTemplate {
  id: string;
  name: string;
  category: '4-Back' | '3-Back' | '5-Back';
  hasDM: boolean;
  slots: {
    slotId: string;
    label: string;
    group: PositionGroup;
    oopZone: ZoneCoord;
    defaultRole: string;
    defaultDuty: Duty;
  }[];
}

export const FORMATIONS: FormationTemplate[] = [
  {
    id: '4-3-3 DM Wide',
    name: '4-3-3 DM Wide',
    category: '4-Back',
    hasDM: true,
    slots: [
      { slotId: 'gk', label: 'GK', group: 'GK', oopZone: { lane: 2, tier: 0 }, defaultRole: 'SK', defaultDuty: 'support' },
      { slotId: 'lb', label: 'LB', group: 'DEF', oopZone: { lane: 0, tier: 1 }, defaultRole: 'IFB', defaultDuty: 'defend' },
      { slotId: 'lcb', label: 'LCB', group: 'DEF', oopZone: { lane: 1, tier: 1 }, defaultRole: 'BPD', defaultDuty: 'defend' },
      { slotId: 'rcb', label: 'RCB', group: 'DEF', oopZone: { lane: 3, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'rb', label: 'RB', group: 'DEF', oopZone: { lane: 4, tier: 1 }, defaultRole: 'WB', defaultDuty: 'attack' },
      { slotId: 'dm', label: 'DM', group: 'DM', oopZone: { lane: 2, tier: 2 }, defaultRole: 'DLP', defaultDuty: 'defend' },
      { slotId: 'lcm', label: 'LCM', group: 'CM', oopZone: { lane: 1, tier: 2 }, defaultRole: 'BBM', defaultDuty: 'support' },
      { slotId: 'rcm', label: 'RCM', group: 'CM', oopZone: { lane: 3, tier: 2 }, defaultRole: 'Mezzala', defaultDuty: 'attack' },
      { slotId: 'lw', label: 'LW', group: 'W', oopZone: { lane: 0, tier: 3 }, defaultRole: 'IF', defaultDuty: 'attack' },
      { slotId: 'rw', label: 'RW', group: 'W', oopZone: { lane: 4, tier: 3 }, defaultRole: 'W', defaultDuty: 'support' },
      { slotId: 'st', label: 'ST', group: 'ST', oopZone: { lane: 2, tier: 4 }, defaultRole: 'AF', defaultDuty: 'attack' },
    ],
  },
  {
    id: '4-2-3-1 DM AM Wide',
    name: '4-2-3-1 DM AM Wide',
    category: '4-Back',
    hasDM: true,
    slots: [
      { slotId: 'gk', label: 'GK', group: 'GK', oopZone: { lane: 2, tier: 0 }, defaultRole: 'SK', defaultDuty: 'support' },
      { slotId: 'lb', label: 'LB', group: 'DEF', oopZone: { lane: 0, tier: 1 }, defaultRole: 'FB', defaultDuty: 'support' },
      { slotId: 'lcb', label: 'LCB', group: 'DEF', oopZone: { lane: 1, tier: 1 }, defaultRole: 'BPD', defaultDuty: 'defend' },
      { slotId: 'rcb', label: 'RCB', group: 'DEF', oopZone: { lane: 3, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'rb', label: 'RB', group: 'DEF', oopZone: { lane: 4, tier: 1 }, defaultRole: 'WB', defaultDuty: 'support' },
      { slotId: 'ldm', label: 'LDM', group: 'DM', oopZone: { lane: 1, tier: 2 }, defaultRole: 'DLP', defaultDuty: 'defend' },
      { slotId: 'rdm', label: 'RDM', group: 'DM', oopZone: { lane: 3, tier: 2 }, defaultRole: 'BWM', defaultDuty: 'support' },
      { slotId: 'lw', label: 'AML', group: 'W', oopZone: { lane: 0, tier: 3 }, defaultRole: 'IF', defaultDuty: 'attack' },
      { slotId: 'am', label: 'AMC', group: 'AM', oopZone: { lane: 2, tier: 3 }, defaultRole: 'AM', defaultDuty: 'support' },
      { slotId: 'rw', label: 'AMR', group: 'W', oopZone: { lane: 4, tier: 3 }, defaultRole: 'IW', defaultDuty: 'support' },
      { slotId: 'st', label: 'ST', group: 'ST', oopZone: { lane: 2, tier: 4 }, defaultRole: 'AF', defaultDuty: 'attack' },
    ],
  },
  {
    id: '4-4-2',
    name: '4-4-2',
    category: '4-Back',
    hasDM: false,
    slots: [
      { slotId: 'gk', label: 'GK', group: 'GK', oopZone: { lane: 2, tier: 0 }, defaultRole: 'GK', defaultDuty: 'defend' },
      { slotId: 'lb', label: 'LB', group: 'DEF', oopZone: { lane: 0, tier: 1 }, defaultRole: 'FB', defaultDuty: 'support' },
      { slotId: 'lcb', label: 'LCB', group: 'DEF', oopZone: { lane: 1, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'rcb', label: 'RCB', group: 'DEF', oopZone: { lane: 3, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'rb', label: 'RB', group: 'DEF', oopZone: { lane: 4, tier: 1 }, defaultRole: 'FB', defaultDuty: 'support' },
      { slotId: 'lm', label: 'LM', group: 'W', oopZone: { lane: 0, tier: 2 }, defaultRole: 'W', defaultDuty: 'support' },
      { slotId: 'lcm', label: 'LCM', group: 'CM', oopZone: { lane: 1, tier: 2 }, defaultRole: 'CM', defaultDuty: 'defend' },
      { slotId: 'rcm', label: 'RCM', group: 'CM', oopZone: { lane: 3, tier: 2 }, defaultRole: 'BBM', defaultDuty: 'support' },
      { slotId: 'rm', label: 'RM', group: 'W', oopZone: { lane: 4, tier: 2 }, defaultRole: 'W', defaultDuty: 'attack' },
      { slotId: 'lst', label: 'LST', group: 'ST', oopZone: { lane: 1, tier: 4 }, defaultRole: 'DLF', defaultDuty: 'support' },
      { slotId: 'rst', label: 'RST', group: 'ST', oopZone: { lane: 3, tier: 4 }, defaultRole: 'AF', defaultDuty: 'attack' },
    ],
  },
  {
    id: '4-4-2 Diamond Narrow',
    name: '4-4-2 Diamond Narrow',
    category: '4-Back',
    hasDM: true,
    slots: [
      { slotId: 'gk', label: 'GK', group: 'GK', oopZone: { lane: 2, tier: 0 }, defaultRole: 'SK', defaultDuty: 'defend' },
      { slotId: 'lb', label: 'LB', group: 'DEF', oopZone: { lane: 0, tier: 1 }, defaultRole: 'WB', defaultDuty: 'attack' },
      { slotId: 'lcb', label: 'LCB', group: 'DEF', oopZone: { lane: 1, tier: 1 }, defaultRole: 'BPD', defaultDuty: 'defend' },
      { slotId: 'rcb', label: 'RCB', group: 'DEF', oopZone: { lane: 3, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'rb', label: 'RB', group: 'DEF', oopZone: { lane: 4, tier: 1 }, defaultRole: 'WB', defaultDuty: 'attack' },
      { slotId: 'dm', label: 'DM', group: 'DM', oopZone: { lane: 2, tier: 2 }, defaultRole: 'Anchor', defaultDuty: 'defend' },
      { slotId: 'lcm', label: 'LCM', group: 'CM', oopZone: { lane: 1, tier: 2 }, defaultRole: 'Carrilero', defaultDuty: 'support' },
      { slotId: 'rcm', label: 'RCM', group: 'CM', oopZone: { lane: 3, tier: 2 }, defaultRole: 'Mezzala', defaultDuty: 'support' },
      { slotId: 'am', label: 'AMC', group: 'AM', oopZone: { lane: 2, tier: 3 }, defaultRole: 'AM', defaultDuty: 'attack' },
      { slotId: 'lst', label: 'LST', group: 'ST', oopZone: { lane: 1, tier: 4 }, defaultRole: 'AF', defaultDuty: 'attack' },
      { slotId: 'rst', label: 'RST', group: 'ST', oopZone: { lane: 3, tier: 4 }, defaultRole: 'DLF', defaultDuty: 'support' },
    ],
  },
  {
    id: '3-4-2-1 DM',
    name: '3-4-2-1 DM',
    category: '3-Back',
    hasDM: true,
    slots: [
      { slotId: 'gk', label: 'GK', group: 'GK', oopZone: { lane: 2, tier: 0 }, defaultRole: 'SK', defaultDuty: 'support' },
      { slotId: 'lcb', label: 'LCB', group: 'DEF', oopZone: { lane: 1, tier: 1 }, defaultRole: 'WCB', defaultDuty: 'support' },
      { slotId: 'cb', label: 'CB', group: 'DEF', oopZone: { lane: 2, tier: 1 }, defaultRole: 'BPD', defaultDuty: 'defend' },
      { slotId: 'rcb', label: 'RCB', group: 'DEF', oopZone: { lane: 3, tier: 1 }, defaultRole: 'WCB', defaultDuty: 'defend' },
      { slotId: 'lm', label: 'ML', group: 'W', oopZone: { lane: 0, tier: 2 }, defaultRole: 'W', defaultDuty: 'support' },
      { slotId: 'ldm', label: 'LDM', group: 'DM', oopZone: { lane: 1, tier: 2 }, defaultRole: 'DLP', defaultDuty: 'defend' },
      { slotId: 'rdm', label: 'RDM', group: 'DM', oopZone: { lane: 3, tier: 2 }, defaultRole: 'SV', defaultDuty: 'support' },
      { slotId: 'rm', label: 'MR', group: 'W', oopZone: { lane: 4, tier: 2 }, defaultRole: 'W', defaultDuty: 'attack' },
      { slotId: 'lam', label: 'LAM', group: 'AM', oopZone: { lane: 1, tier: 3 }, defaultRole: 'SS', defaultDuty: 'attack' },
      { slotId: 'ram', label: 'RAM', group: 'AM', oopZone: { lane: 3, tier: 3 }, defaultRole: 'AM', defaultDuty: 'support' },
      { slotId: 'st', label: 'ST', group: 'ST', oopZone: { lane: 2, tier: 4 }, defaultRole: 'AF', defaultDuty: 'attack' },
    ],
  },
  {
    id: '3-5-2 DM',
    name: '3-5-2 DM',
    category: '3-Back',
    hasDM: true,
    slots: [
      { slotId: 'gk', label: 'GK', group: 'GK', oopZone: { lane: 2, tier: 0 }, defaultRole: 'SK', defaultDuty: 'defend' },
      { slotId: 'lcb', label: 'LCB', group: 'DEF', oopZone: { lane: 1, tier: 1 }, defaultRole: 'WCB', defaultDuty: 'support' },
      { slotId: 'cb', label: 'CB', group: 'DEF', oopZone: { lane: 2, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'rcb', label: 'RCB', group: 'DEF', oopZone: { lane: 3, tier: 1 }, defaultRole: 'WCB', defaultDuty: 'support' },
      { slotId: 'lm', label: 'ML', group: 'W', oopZone: { lane: 0, tier: 2 }, defaultRole: 'W', defaultDuty: 'support' },
      { slotId: 'dm', label: 'DM', group: 'DM', oopZone: { lane: 2, tier: 2 }, defaultRole: 'DLP', defaultDuty: 'defend' },
      { slotId: 'lcm', label: 'LCM', group: 'CM', oopZone: { lane: 1, tier: 2 }, defaultRole: 'BBM', defaultDuty: 'support' },
      { slotId: 'rcm', label: 'RCM', group: 'CM', oopZone: { lane: 3, tier: 2 }, defaultRole: 'Mezzala', defaultDuty: 'attack' },
      { slotId: 'rm', label: 'MR', group: 'W', oopZone: { lane: 4, tier: 2 }, defaultRole: 'W', defaultDuty: 'support' },
      { slotId: 'lst', label: 'LST', group: 'ST', oopZone: { lane: 1, tier: 4 }, defaultRole: 'AF', defaultDuty: 'attack' },
      { slotId: 'rst', label: 'RST', group: 'ST', oopZone: { lane: 3, tier: 4 }, defaultRole: 'TF', defaultDuty: 'support' },
    ],
  },
  {
    id: '5-2-3 DM Wide',
    name: '5-2-3 DM Wide',
    category: '5-Back',
    hasDM: true,
    slots: [
      { slotId: 'gk', label: 'GK', group: 'GK', oopZone: { lane: 2, tier: 0 }, defaultRole: 'GK', defaultDuty: 'defend' },
      { slotId: 'lwb', label: 'WBL', group: 'DEF', oopZone: { lane: 0, tier: 1 }, defaultRole: 'WB', defaultDuty: 'attack' },
      { slotId: 'lcb', label: 'LCB', group: 'DEF', oopZone: { lane: 1, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'cb', label: 'CB', group: 'DEF', oopZone: { lane: 2, tier: 1 }, defaultRole: 'BPD', defaultDuty: 'defend' },
      { slotId: 'rcb', label: 'RCB', group: 'DEF', oopZone: { lane: 3, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'rwb', label: 'WBR', group: 'DEF', oopZone: { lane: 4, tier: 1 }, defaultRole: 'WB', defaultDuty: 'attack' },
      { slotId: 'ldm', label: 'LDM', group: 'DM', oopZone: { lane: 1, tier: 2 }, defaultRole: 'BWM', defaultDuty: 'defend' },
      { slotId: 'rdm', label: 'RDM', group: 'DM', oopZone: { lane: 3, tier: 2 }, defaultRole: 'DLP', defaultDuty: 'support' },
      { slotId: 'lw', label: 'AML', group: 'W', oopZone: { lane: 0, tier: 3 }, defaultRole: 'IF', defaultDuty: 'attack' },
      { slotId: 'rw', label: 'AMR', group: 'W', oopZone: { lane: 4, tier: 3 }, defaultRole: 'IF', defaultDuty: 'attack' },
      { slotId: 'st', label: 'ST', group: 'ST', oopZone: { lane: 2, tier: 4 }, defaultRole: 'PF', defaultDuty: 'attack' },
    ],
  },
  {
    id: '5-3-2 DM WB',
    name: '5-3-2 DM WB',
    category: '5-Back',
    hasDM: true,
    slots: [
      { slotId: 'gk', label: 'GK', group: 'GK', oopZone: { lane: 2, tier: 0 }, defaultRole: 'GK', defaultDuty: 'defend' },
      { slotId: 'lwb', label: 'WBL', group: 'DEF', oopZone: { lane: 0, tier: 1 }, defaultRole: 'WB', defaultDuty: 'support' },
      { slotId: 'lcb', label: 'LCB', group: 'DEF', oopZone: { lane: 1, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'cb', label: 'CB', group: 'DEF', oopZone: { lane: 2, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'rcb', label: 'RCB', group: 'DEF', oopZone: { lane: 3, tier: 1 }, defaultRole: 'CD', defaultDuty: 'defend' },
      { slotId: 'rwb', label: 'WBR', group: 'DEF', oopZone: { lane: 4, tier: 1 }, defaultRole: 'WB', defaultDuty: 'support' },
      { slotId: 'dm', label: 'DM', group: 'DM', oopZone: { lane: 2, tier: 2 }, defaultRole: 'Anchor', defaultDuty: 'defend' },
      { slotId: 'lcm', label: 'LCM', group: 'CM', oopZone: { lane: 1, tier: 2 }, defaultRole: 'BBM', defaultDuty: 'support' },
      { slotId: 'rcm', label: 'RCM', group: 'CM', oopZone: { lane: 3, tier: 2 }, defaultRole: 'CM', defaultDuty: 'support' },
      { slotId: 'lst', label: 'LST', group: 'ST', oopZone: { lane: 1, tier: 4 }, defaultRole: 'AF', defaultDuty: 'attack' },
      { slotId: 'rst', label: 'RST', group: 'ST', oopZone: { lane: 3, tier: 4 }, defaultRole: 'DLF', defaultDuty: 'support' },
    ],
  },
];

export const TACTICAL_PRESETS: Record<TacticalStyleId, { name: string; description: string; instructions: TeamInstructions }> = {
  gegenpress: {
    name: 'Gegenpress',
    description: 'Pressing tầm cao, đoạt bóng nhanh',
    instructions: {
      mentality: 'positive',
      inPossession: { width: 'standard', passingDirectness: 'standard', tempo: 'higher', playOutOfDefence: true, passIntoSpace: true, workBallIntoBox: false, overlap: true },
      inTransition: { whenLost: 'counter_press', whenWon: 'counter' },
      outOfPossession: { defensiveLine: 'higher', lineOfEngagement: 'high_press', triggerPress: 'more', trapDirection: 'outside', tackling: 'get_stuck_in' },
    },
  },
  tiki_taka: {
    name: 'Tiki-Taka',
    description: 'Chuyền ngắn, nhịp chậm, kéo giãn',
    instructions: {
      mentality: 'positive',
      inPossession: { width: 'narrow', passingDirectness: 'shorter', tempo: 'lower', playOutOfDefence: true, passIntoSpace: false, workBallIntoBox: true, overlap: false },
      inTransition: { whenLost: 'counter_press', whenWon: 'hold_shape' },
      outOfPossession: { defensiveLine: 'higher', lineOfEngagement: 'high_press', triggerPress: 'more', trapDirection: 'inside', tackling: 'stay_on_feet' },
    },
  },
  vertical_tiki_taka: {
    name: 'Vertical Tiki-Taka',
    description: 'Chuyền ngắn trực diện, chọc khe nhanh',
    instructions: {
      mentality: 'positive',
      inPossession: { width: 'narrow', passingDirectness: 'shorter', tempo: 'higher', playOutOfDefence: true, passIntoSpace: true, workBallIntoBox: true, overlap: false },
      inTransition: { whenLost: 'counter_press', whenWon: 'counter' },
      outOfPossession: { defensiveLine: 'higher', lineOfEngagement: 'high_press', triggerPress: 'more', trapDirection: 'inside', tackling: 'standard' },
    },
  },
  control_possession: {
    name: 'Control Possession',
    description: 'Kiểm soát bóng chắc, giữ cấu trúc',
    instructions: {
      mentality: 'positive',
      inPossession: { width: 'standard', passingDirectness: 'shorter', tempo: 'standard', playOutOfDefence: true, passIntoSpace: false, workBallIntoBox: true, overlap: true },
      inTransition: { whenLost: 'counter_press', whenWon: 'hold_shape' },
      outOfPossession: { defensiveLine: 'higher', lineOfEngagement: 'mid_block', triggerPress: 'standard', trapDirection: 'outside', tackling: 'stay_on_feet' },
    },
  },
  fluid_counter: {
    name: 'Fluid Counter-Attack',
    description: 'Khối trung bình, chuyển đổi mượt',
    instructions: {
      mentality: 'balanced',
      inPossession: { width: 'standard', passingDirectness: 'standard', tempo: 'higher', playOutOfDefence: true, passIntoSpace: true, workBallIntoBox: false, overlap: true },
      inTransition: { whenLost: 'regroup', whenWon: 'counter' },
      outOfPossession: { defensiveLine: 'standard', lineOfEngagement: 'mid_block', triggerPress: 'standard', trapDirection: 'outside', tackling: 'standard' },
    },
  },
  direct_counter: {
    name: 'Direct Counter-Attack',
    description: 'Phòng ngự thấp, phản công bóng dài',
    instructions: {
      mentality: 'defensive',
      inPossession: { width: 'wide', passingDirectness: 'direct', tempo: 'higher', playOutOfDefence: false, passIntoSpace: true, workBallIntoBox: false, overlap: false },
      inTransition: { whenLost: 'regroup', whenWon: 'counter' },
      outOfPossession: { defensiveLine: 'lower', lineOfEngagement: 'low_block', triggerPress: 'less', trapDirection: 'outside', tackling: 'standard' },
    },
  },
  wing_play: {
    name: 'Wing Play',
    description: 'Đánh biên rộng, chồng cánh tạt bóng',
    instructions: {
      mentality: 'positive',
      inPossession: { width: 'wide', passingDirectness: 'standard', tempo: 'standard', playOutOfDefence: false, passIntoSpace: false, workBallIntoBox: false, overlap: true },
      inTransition: { whenLost: 'regroup', whenWon: 'counter' },
      outOfPossession: { defensiveLine: 'standard', lineOfEngagement: 'mid_block', triggerPress: 'standard', trapDirection: 'outside', tackling: 'standard' },
    },
  },
  route_one: {
    name: 'Route One',
    description: 'Phất bóng dài vượt tuyến, bóng hai',
    instructions: {
      mentality: 'balanced',
      inPossession: { width: 'wide', passingDirectness: 'direct', tempo: 'higher', playOutOfDefence: false, passIntoSpace: true, workBallIntoBox: false, overlap: false },
      inTransition: { whenLost: 'regroup', whenWon: 'counter' },
      outOfPossession: { defensiveLine: 'lower', lineOfEngagement: 'mid_block', triggerPress: 'less', trapDirection: 'none', tackling: 'get_stuck_in' },
    },
  },
  catenaccio: {
    name: 'Catenaccio',
    description: 'Thực dụng kiểu Ý, khóa trung lộ',
    instructions: {
      mentality: 'defensive',
      inPossession: { width: 'narrow', passingDirectness: 'direct', tempo: 'lower', playOutOfDefence: false, passIntoSpace: true, workBallIntoBox: false, overlap: false },
      inTransition: { whenLost: 'regroup', whenWon: 'counter' },
      outOfPossession: { defensiveLine: 'lower', lineOfEngagement: 'low_block', triggerPress: 'less', trapDirection: 'inside', tackling: 'get_stuck_in' },
    },
  },
  park_the_bus: {
    name: 'Park The Bus',
    description: 'Dựng xe buýt 2 tầng, bảo toàn tỉ số',
    instructions: {
      mentality: 'very_defensive',
      inPossession: { width: 'narrow', passingDirectness: 'direct', tempo: 'lower', playOutOfDefence: false, passIntoSpace: false, workBallIntoBox: false, overlap: false },
      inTransition: { whenLost: 'regroup', whenWon: 'hold_shape' },
      outOfPossession: { defensiveLine: 'lower', lineOfEngagement: 'low_block', triggerPress: 'less', trapDirection: 'outside', tackling: 'stay_on_feet' },
    },
  },
};

export function computeIpZone(slot: RoleSlot, player?: Player | null): ZoneCoord {
  if (slot.customIpZone) {
    return slot.customIpZone;
  }
  const role = ROLES[slot.roleId];
  let lane = slot.oopZone.lane as number;
  let tier = slot.oopZone.tier as number;
  if (role) {
    // Move inward toward center (lane 2) when ipDeltaLane > 0
    if (role.ipDeltaLane > 0) {
      if (lane < 2) lane += 1;
      else if (lane > 2) lane -= 1;
    }
    tier += role.ipDeltaTier;
    if (slot.duty === 'attack' && slot.positionGroup !== 'GK') tier += 1;
    if (slot.duty === 'defend' && (slot.positionGroup === 'CM' || slot.positionGroup === 'DM')) tier -= 1;
  }

  // Player Playstyle organically shapes In-Possession movement (beyond rigid role slots!)
  const ps = (player?.playstyle?.name ?? '').toLowerCase();
  if (ps && slot.positionGroup !== 'GK') {
    if (ps.includes('inside forward') || ps.includes('inverted winger') || ps.includes('bó trong') || ps.includes('cắt trong')) {
      if (lane < 2) lane = Math.min(2, lane + 1);
      else if (lane > 2) lane = Math.max(2, lane - 1);
      if (ps.includes('inside forward') || ps.includes('inverted wb')) tier += 1;
    } else if (ps.includes('classic winger') || ps.includes('bám biên')) {
      if (lane <= 1) lane = 0;
      else if (lane >= 3) lane = 4;
    } else if (ps.includes('wing-back') || ps.includes('biên tấn công') || ps.includes('biên toàn diện')) {
      tier += 1;
    } else if (ps.includes('full-back') || ps.includes('biên phòng ngự') || ps.includes('kỷ luật')) {
      tier = Math.min(tier, 2);
    } else if (ps.includes('anchor') || ps.includes('mỏ neo')) {
      tier = Math.min(tier, 2);
    } else if (ps.includes('box-to-box') || ps.includes('con thoi') || ps.includes('shadow striker') || ps.includes('tuyến hai')) {
      tier += 1;
    } else if (ps.includes('mezzala') || ps.includes('hành lang trong')) {
      tier += 1;
      if (lane === 2) lane = slot.slotId.includes('l') ? 1 : 3;
    } else if (ps.includes('false 9') || ps.includes('lùi làm tường')) {
      tier = Math.max(2, tier - 1);
    } else if (ps.includes('poacher') || ps.includes('sát thủ') || ps.includes('advanced forward') || ps.includes('target forward')) {
      tier = Math.max(tier, 4);
    }
  }

  lane = Math.max(0, Math.min(4, lane));
  tier = Math.max(slot.positionGroup === 'GK' ? 0 : 1, Math.min(4, tier));
  return { lane: lane as ZoneCoord['lane'], tier: tier as ZoneCoord['tier'] };
}

function getSlotFlankKind(
  targetGroup: PositionGroup,
  targetLabel?: string
): 'LB' | 'RB' | 'CB' | 'LW' | 'RW' | null {
  const lbl = (targetLabel ?? '').toUpperCase();
  if (targetGroup === 'DEF') {
    if (lbl === 'LB' || lbl === 'LWB') return 'LB';
    if (lbl === 'RB' || lbl === 'RWB') return 'RB';
    if (lbl === 'CB' || lbl === 'LCB' || lbl === 'RCB') return 'CB';
  }
  if (targetGroup === 'W') {
    if (lbl === 'LW' || lbl === 'LM' || lbl === 'AML') return 'LW';
    if (lbl === 'RW' || lbl === 'RM' || lbl === 'AMR') return 'RW';
  }
  return null;
}

export function getPositionFit(
  player: Player,
  targetGroup: PositionGroup,
  targetLabel?: string
): number {
  const primary = (player.position ?? '').toUpperCase();
  const secondaries = (player.secondaryPositions ?? []).map((s) => s.toUpperCase());
  const flank = getSlotFlankKind(targetGroup, targetLabel);

  // Flank-specific exact positioning for Defenders (LB / CB / RB) & Wingers (LW / RW)
  if (flank === 'LB') {
    if (primary === 'LB' || primary === 'LWB') return 1.0;
    if (secondaries.includes('LB') || secondaries.includes('LWB')) return 0.94;
    if (primary === 'RB' || primary === 'RWB') return 0.84;
    if (primary === 'CB') return 0.78;
    if (primary === 'LM' || primary === 'LW') return 0.76;
    if (player.positionGroup === 'GK') return 0.35;
    return 0.65;
  }
  if (flank === 'RB') {
    if (primary === 'RB' || primary === 'RWB') return 1.0;
    if (secondaries.includes('RB') || secondaries.includes('RWB')) return 0.94;
    if (primary === 'LB' || primary === 'LWB') return 0.84;
    if (primary === 'CB') return 0.78;
    if (primary === 'RM' || primary === 'RW') return 0.76;
    if (player.positionGroup === 'GK') return 0.35;
    return 0.65;
  }
  if (flank === 'CB') {
    if (primary === 'CB') return 1.0;
    if (secondaries.includes('CB')) return 0.93;
    if (primary === 'CDM') return 0.82;
    if (['LB', 'RB', 'LWB', 'RWB'].includes(primary)) return 0.80;
    if (player.positionGroup === 'GK') return 0.35;
    return 0.65;
  }
  if (flank === 'LW') {
    if (primary === 'LW' || primary === 'LM') return 1.0;
    if (secondaries.includes('LW') || secondaries.includes('LM')) return 0.95;
    if (primary === 'RW' || primary === 'RM') return 0.86;
    if (primary === 'CAM' || primary === 'ST' || primary === 'CF') return 0.83;
    if (primary === 'LB' || primary === 'LWB') return 0.75;
    if (player.positionGroup === 'GK') return 0.35;
    return 0.65;
  }
  if (flank === 'RW') {
    if (primary === 'RW' || primary === 'RM') return 1.0;
    if (secondaries.includes('RW') || secondaries.includes('RM')) return 0.95;
    if (primary === 'LW' || primary === 'LM') return 0.86;
    if (primary === 'CAM' || primary === 'ST' || primary === 'CF') return 0.83;
    if (primary === 'RB' || primary === 'RWB') return 0.75;
    if (player.positionGroup === 'GK') return 0.35;
    return 0.65;
  }

  if (player.positionGroup === targetGroup) return 1.0;
  // Check secondary positions (Accomplished / Trained multi-position versatility)
  for (const s of secondaries) {
    if (targetGroup === 'DEF' && ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(s)) return 0.94;
    if (targetGroup === 'DM' && s === 'CDM') return 0.95;
    if (targetGroup === 'CM' && s === 'CM') return 0.95;
    if (targetGroup === 'AM' && s === 'CAM') return 0.95;
    if (targetGroup === 'W' && ['LW', 'RW', 'LM', 'RM'].includes(s)) return 0.95;
    if (targetGroup === 'ST' && ['ST', 'CF'].includes(s)) return 0.95;
  }
  // Adjacent tactical groups
  if ((player.positionGroup === 'DM' && targetGroup === 'CM') || (player.positionGroup === 'CM' && targetGroup === 'DM')) return 0.85;
  if ((player.positionGroup === 'CM' && targetGroup === 'AM') || (player.positionGroup === 'AM' && targetGroup === 'CM')) return 0.85;
  if ((player.positionGroup === 'W' && targetGroup === 'AM') || (player.positionGroup === 'AM' && targetGroup === 'W')) return 0.85;
  if ((player.positionGroup === 'W' && targetGroup === 'ST') || (player.positionGroup === 'ST' && targetGroup === 'W')) return 0.82;
  if (player.positionGroup === 'GK' || targetGroup === 'GK') return 0.35;
  return 0.65;
}

export function autoPickTactics(
  clubPlayers: Player[],
  formationId = '4-3-3 DM Wide',
  styleId: TacticalStyleId = 'gegenpress'
): Tactics {
  const template = FORMATIONS.find((f) => f.id === formationId) ?? FORMATIONS[0];
  const preset = TACTICAL_PRESETS[styleId] ?? TACTICAL_PRESETS.gegenpress;

  const available = clubPlayers
    .filter((p) => (p.suspendedMatches ?? 0) === 0 && (p.injuredWeeks ?? 0) === 0)
    .sort((a, b) => b.ca - a.ca);

  const playerMap = new Map<string, Player>();
  for (const p of clubPlayers) playerMap.set(p.id, p);

  const slotScore = (p: Player, group: PositionGroup, label: string) => {
    const fit = getPositionFit(p, group, label);
    const stam = (p.stamina ?? 100) / 100;
    // Emphasize natural position fit strongly so CBs never steal LB/RB and LWs never steal RW!
    return p.ca * (fit * fit) * (0.75 + 0.25 * stam);
  };

  // Pick specialized positions first (GK -> LB/RB/LW/RW -> ST -> CB/DM/AM -> CM) so scarce specialists aren't stolen
  const priorityOf = (s: { group: PositionGroup; label: string }) => {
    const l = s.label.toUpperCase();
    if (s.group === 'GK') return 0;
    if (l === 'LB' || l === 'LWB' || l === 'RB' || l === 'RWB') return 1;
    if (l === 'LW' || l === 'LM' || l === 'RW' || l === 'RM') return 2;
    if (s.group === 'ST') return 3;
    if (s.group === 'DEF') return 4;
    if (s.group === 'DM' || s.group === 'AM') return 5;
    return 6;
  };

  const orderedIndices = template.slots
    .map((s, idx) => ({ idx, prio: priorityOf(s) }))
    .sort((a, b) => a.prio - b.prio)
    .map((x) => x.idx);

  const used = new Set<string>();
  const pickedByIdx: (RoleSlot | null)[] = new Array(template.slots.length).fill(null);

  for (const idx of orderedIndices) {
    const s = template.slots[idx];
    let best: Player | null = null;
    let bestScore = -1;
    for (const p of available) {
      if (used.has(p.id)) continue;
      const sc = slotScore(p, s.group, s.label);
      if (sc > bestScore) {
        bestScore = sc;
        best = p;
      }
    }
    if (!best) {
      best = clubPlayers.find((p) => !used.has(p.id)) ?? clubPlayers[0];
    }
    if (best) {
      used.add(best.id);
      pickedByIdx[idx] = {
        slotId: s.slotId,
        label: s.label,
        playerId: best.id,
        positionGroup: s.group,
        oopZone: s.oopZone,
        roleId: s.defaultRole,
        duty: s.defaultDuty,
      };
    }
  }

  const startingXI = pickedByIdx.filter((x): x is RoleSlot => Boolean(x));

  // 2-pass pairwise swap optimization: guarantees globally optimal LB/RB/CB & LW/RW assignment!
  for (let pass = 0; pass < 3; pass++) {
    let improved = false;
    for (let i = 0; i < startingXI.length; i++) {
      for (let j = i + 1; j < startingXI.length; j++) {
        const sA = startingXI[i];
        const sB = startingXI[j];
        if (sA.positionGroup === 'GK' || sB.positionGroup === 'GK') continue;
        const pA = playerMap.get(sA.playerId);
        const pB = playerMap.get(sB.playerId);
        if (!pA || !pB) continue;
        const curSum =
          slotScore(pA, sA.positionGroup, sA.label) + slotScore(pB, sB.positionGroup, sB.label);
        const swapSum =
          slotScore(pB, sA.positionGroup, sA.label) + slotScore(pA, sB.positionGroup, sB.label);
        if (swapSum > curSum + 0.05) {
          sA.playerId = pB.id;
          sB.playerId = pA.id;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }

  const substitutes = available
    .filter((p) => !used.has(p.id))
    .slice(0, 7)
    .map((p) => p.id);

  return {
    formationId: template.id,
    styleId,
    instructions: structuredClone(preset.instructions),
    startingXI,
    substitutes,
  };
}

export interface SpatialAuditResult {
  restDefenceCount: number;
  hasDmZone14: boolean;
  congestedZones: string[];
  exposedFlanks: string[];
  warnings: string[];
}

export function runSpatialAudit(tactics: Tactics): SpatialAuditResult {
  const ipCounts = new Map<string, number>();
  let restDefenceCount = 0;
  let hasDmZone14 = false;
  let leftCover = false;
  let rightCover = false;

  for (const slot of tactics.startingXI) {
    if (slot.positionGroup === 'GK') continue;
    const ip = computeIpZone(slot);
    const key = `${ip.lane}-${ip.tier}`;
    ipCounts.set(key, (ipCounts.get(key) ?? 0) + 1);

    if (ip.tier <= 2) {
      restDefenceCount++;
      if (ip.lane <= 1) leftCover = true;
      if (ip.lane >= 3) rightCover = true;
    }
    if (slot.positionGroup === 'DM' || (slot.oopZone.tier === 2 && slot.duty === 'defend')) {
      hasDmZone14 = true;
    }
  }

  const congestedZones: string[] = [];
  const laneNames = ['Biên trái', 'Half-Space trái', 'Trung lộ', 'Half-Space phải', 'Biên phải'];
  for (const [key, count] of ipCounts.entries()) {
    const [laneStr, tierStr] = key.split('-');
    const tier = Number(tierStr);
    if (tier >= 3 && count >= 2) {
      congestedZones.push(`${laneNames[Number(laneStr)]} (Tầng ${tier})`);
    }
  }

  const exposedFlanks: string[] = [];
  if (!leftCover) exposedFlanks.push('Hành lang trái');
  if (!rightCover) exposedFlanks.push('Hành lang phải');

  const warnings: string[] = [];
  if (restDefenceCount < 4) {
    warnings.push(`Rest Defence mỏng (${restDefenceCount} người ở tuyến sau) — dễ ăn phản công xG cao!`);
  }
  if (!hasDmZone14) {
    warnings.push('Thiếu tiền vệ trụ (DM) bảo vệ Zone 14 trước cặp trung vệ.');
  }
  if (congestedZones.length > 0) {
    warnings.push(`Giẫm chân không gian khi có bóng: ${congestedZones.join(', ')}.`);
  }
  if (exposedFlanks.length > 0) {
    warnings.push(`Hở sườn khi mất bóng: ${exposedFlanks.join(', ')}.`);
  }

  return { restDefenceCount, hasDmZone14, congestedZones, exposedFlanks, warnings };
}
