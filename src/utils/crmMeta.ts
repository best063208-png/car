import { ContactChannel, QuoteStatus, StaffRole } from '../types/dealer';

export interface StatusMeta {
  id: QuoteStatus;
  label: string;
  shortLabel: string;
  badgeClass: string;
  barColor: string;
}

export const QUOTE_STATUS_LIST: StatusMeta[] = [
  {
    id: 'new',
    label: 'สร้างใหม่ / ร่าง',
    shortLabel: 'ร่างใหม่',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    barColor: 'bg-slate-400',
  },
  {
    id: 'quoted',
    label: 'ส่งใบเสนอราคาแล้ว',
    shortLabel: 'ส่งแล้ว',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
    barColor: 'bg-sky-500',
  },
  {
    id: 'follow_up',
    label: 'กำลังติดตามลูกค้า',
    shortLabel: 'กำลังติดตาม',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    barColor: 'bg-amber-500',
  },
  {
    id: 'pending_close',
    label: 'รอปิดการขาย',
    shortLabel: 'รอปิดการขาย',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
    barColor: 'bg-violet-500',
  },
  {
    id: 'closed_won',
    label: 'ปิดการขายสำเร็จ',
    shortLabel: 'ปิดการขาย',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    barColor: 'bg-emerald-500',
  },
  {
    id: 'lost',
    label: 'ยกเลิก / เลื่อนออกไป',
    shortLabel: 'ยกเลิก',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    barColor: 'bg-rose-400',
  },
];

export const QUOTE_STATUS_MAP: Record<QuoteStatus, StatusMeta> =
  QUOTE_STATUS_LIST.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<QuoteStatus, StatusMeta>
  );

export const CONTACT_CHANNELS: { id: ContactChannel; label: string }[] = [
  { id: 'line', label: 'LINE OA / แชท' },
  { id: 'walk_in', label: 'Walk-in โชว์รูม' },
  { id: 'phone', label: 'โทรศัพท์' },
  { id: 'facebook', label: 'Facebook / เพจ' },
  { id: 'referral', label: 'ลูกค้าแนะนำ' },
  { id: 'other', label: 'ช่องทางอื่น ๆ' },
];

export const CONTACT_CHANNEL_LABEL: Record<ContactChannel, string> =
  CONTACT_CHANNELS.reduce(
    (acc, item) => {
      acc[item.id] = item.label;
      return acc;
    },
    {} as Record<ContactChannel, string>
  );

export const STAFF_ROLE_LIST: {
  id: StaffRole;
  label: string;
  description: string;
  badgeClass: string;
}[] = [
  {
    id: 'admin',
    label: 'ผู้ดูแลระบบ (Admin)',
    description: 'ตั้งค่าราคารถ ดอกเบี้ย โปรโมชั่น โชว์รูม และจัดการสิทธิ์พนักงาน',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  {
    id: 'manager',
    label: 'ผู้จัดการฝ่ายขาย (Manager)',
    description: 'ดูภาพรวมทีมขาย จัดการลูกค้า CRM และอนุมัติส่วนลดพิเศษ',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  {
    id: 'sales',
    label: 'ที่ปรึกษาการขาย (Sales)',
    description: 'คำนวณค่างวด สร้างใบเสนอราคา เปรียบเทียบแผนผ่อน และติดตามลูกค้า',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
];

export const STAFF_ROLE_MAP = STAFF_ROLE_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<StaffRole, (typeof STAFF_ROLE_LIST)[number]>
);

export function getEffectiveQuoteStatus(session: {
  status?: QuoteStatus;
  hasVisitedPreview?: boolean;
}): QuoteStatus {
  if (session.status) return session.status;
  return session.hasVisitedPreview ? 'quoted' : 'new';
}
