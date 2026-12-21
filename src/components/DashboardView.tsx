import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileText,
  Scale,
  Send,
  Settings as SettingsIcon,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  CustomerRecord,
  DealerSettings,
  QuoteSession,
  QuoteStatus,
} from '../types/dealer';
import {
  getEffectiveQuoteStatus,
  QUOTE_STATUS_LIST,
  QUOTE_STATUS_MAP,
} from '../utils/crmMeta';
import { calculateQuote, formatTHB } from '../utils/finance';

interface DashboardViewProps {
  settings: DealerSettings;
  quoteSessions: QuoteSession[];
  customers: CustomerRecord[];
  onCreateNewQuote: () => void;
  onOpenQuote: (sessionId: string) => void;
  onUpdateQuoteStatus: (sessionId: string, status: QuoteStatus) => void;
  onDeleteQuote: (sessionId: string) => void;
  onNavigate: (
    view: 'calculator' | 'comparison' | 'quotation' | 'crm' | 'settings'
  ) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  settings,
  quoteSessions,
  customers,
  onCreateNewQuote,
  onOpenQuote,
  onUpdateQuoteStatus,
  onDeleteQuote,
  onNavigate,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const analytics = useMemo(() => {
    const statusCounts: Record<QuoteStatus, number> = {
      new: 0,
      quoted: 0,
      follow_up: 0,
      pending_close: 0,
      closed_won: 0,
      lost: 0,
    };

    const modelMap = new Map<
      string,
      { label: string; count: number; totalNet: number }
    >();

    const enrichedSessions = quoteSessions.map((session) => {
      const calc = calculateQuote(settings, session.state);
      const effectiveStatus = getEffectiveQuoteStatus(session);
      statusCounts[effectiveStatus] += 1;

      const modelKey = calc.trim.modelName;
      const prev = modelMap.get(modelKey) || {
        label: modelKey,
        count: 0,
        totalNet: 0,
      };
      modelMap.set(modelKey, {
        label: modelKey,
        count: prev.count + 1,
        totalNet: prev.totalNet + calc.netCarPrice,
      });

      return { session, calc, effectiveStatus };
    });

    enrichedSessions.sort(
      (a, b) =>
        new Date(b.session.updatedAt || b.session.createdAt).getTime() -
        new Date(a.session.updatedAt || a.session.createdAt).getTime()
    );

    const crmFollowingCount = customers.filter(
      (c) => c.status === 'follow_up'
    ).length;
    const crmPendingCloseCount = customers.filter(
      (c) => c.status === 'pending_close'
    ).length;
    const crmQuotedCount = customers.filter((c) => c.status === 'quoted').length;

    const totalQuotations = quoteSessions.length;
    const followingCustomers = Math.max(
      statusCounts.follow_up,
      crmFollowingCount +
        enrichedSessions.filter(
          (e) =>
            e.effectiveStatus === 'follow_up' && !e.session.customerId
        ).length
    );
    const sentQuotations = Math.max(
      statusCounts.quoted,
      crmQuotedCount +
        enrichedSessions.filter(
          (e) => e.effectiveStatus === 'quoted' && !e.session.customerId
        ).length
    );
    const pendingCloseQuotations = Math.max(
      statusCounts.pending_close,
      crmPendingCloseCount +
        enrichedSessions.filter(
          (e) =>
            e.effectiveStatus === 'pending_close' && !e.session.customerId
        ).length
    );

    const topModels = Array.from(modelMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const upcomingFollowUps = [
      ...customers
        .filter(
          (c) =>
            c.nextFollowUpDate &&
            c.status !== 'closed_won' &&
            c.status !== 'lost'
        )
        .map((c) => ({
          id: `crm-${c.id}`,
          name: c.name,
          subtitle: c.interestedModel || 'ยังไม่ระบุรุ่น',
          date: c.nextFollowUpDate || '',
          status: c.status,
          type: 'crm' as const,
        })),
      ...enrichedSessions
        .filter(
          (e) =>
            e.session.nextFollowUpDate &&
            !e.session.customerId &&
            e.effectiveStatus !== 'closed_won' &&
            e.effectiveStatus !== 'lost'
        )
        .map((e) => ({
          id: `quote-${e.session.id}`,
          name: e.session.state.customerName.trim() || 'ลูกค้าไม่ระบุชื่อ',
          subtitle: `${e.calc.trim.modelName} · ${e.calc.trim.trimName}`,
          date: e.session.nextFollowUpDate || '',
          status: e.effectiveStatus,
          type: 'quote' as const,
          sessionId: e.session.id,
        })),
    ]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

    return {
      totalQuotations,
      followingCustomers,
      sentQuotations,
      pendingCloseQuotations,
      statusCounts,
      recentSessions: enrichedSessions.slice(0, 6),
      topModels,
      upcomingFollowUps,
    };
  }, [quoteSessions, customers, settings]);

  const kpiCards = [
    {
      label: 'ใบเสนอราคาทั้งหมด',
      value: analytics.totalQuotations,
      unit: 'ฉบับ',
      hint: `ปิดการขายแล้ว ${analytics.statusCounts.closed_won} ฉบับ`,
      icon: FileText,
      accentClass:
        'text-slate-900 dark:text-white border-slate-200 dark:border-slate-700',
      iconWrap:
        'bg-slate-950 text-amber-300 dark:bg-amber-400/15 dark:text-amber-300',
    },
    {
      label: 'ลูกค้าที่กำลังติดตาม',
      value: analytics.followingCustomers,
      unit: 'ราย',
      hint: `ฐานข้อมูลลูกค้าทั้งหมด ${customers.length} ราย`,
      icon: Users,
      accentClass:
        'text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/40',
      iconWrap:
        'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    },
    {
      label: 'ใบเสนอราคาที่ส่งแล้ว',
      value: analytics.sentQuotations,
      unit: 'ฉบับ',
      hint: 'พร้อมติดตามผลและนัดหมาย',
      icon: Send,
      accentClass:
        'text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/40',
      iconWrap: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
    },
    {
      label: 'รอปิดการขาย',
      value: analytics.pendingCloseQuotations,
      unit: 'ฉบับ',
      hint: 'โอกาสปิดการขายสูงสุด',
      icon: UserCheck,
      accentClass:
        'text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/40',
      iconWrap:
        'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
    },
  ];

  const totalPipeline = Math.max(1, analytics.totalQuotations);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Hero Banner */}
      <div className="card-midnight-hero rounded-2xl p-5 sm:p-6 text-white border border-amber-400/25 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Dashboard · ภาพรวมการเสนอราคา
          </div>
          <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight">
            {settings.showroom.showroomName || 'JIN MOTOR'}
            {settings.showroom.salesName
              ? ` · คุณ${settings.showroom.salesName}`
              : ''}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            สรุปใบเสนอราคา สถานะลูกค้า และรุ่นรถยอดนิยมสำหรับพนักงานขายหน้างาน
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCreateNewQuote}
            className="btn-gold-copper liquid-swell min-h-[44px] px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl inline-flex items-center gap-2 cursor-pointer"
          >
            <ClipboardList className="w-4 h-4" />
            สร้างใบเสนอราคาใหม่
          </button>
          <button
            type="button"
            onClick={() => onNavigate('crm')}
            className="liquid-swell min-h-[44px] px-4 py-2 text-xs sm:text-sm font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15 rounded-xl inline-flex items-center gap-2 cursor-pointer"
          >
            <Users className="w-4 h-4 text-amber-300" />
            ลูกค้า CRM
          </button>
        </div>
      </div>

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-stretch">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`liquid-swell-card card-premium h-full rounded-2xl p-4 sm:p-5 border flex flex-col justify-between gap-3 ${card.accentClass}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">
                  {card.label}
                </span>
                <span
                  className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${card.iconWrap}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold tabular-nums">
                  {card.value}{' '}
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {card.unit}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {card.hint}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Status Pipeline & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <div className="lg:col-span-2 card-premium rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-amber-500" />
                สัดส่วนสถานะใบเสนอราคา
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ติดตามขั้นตอนการขายตั้งแต่ร่างใบแรกจนถึงปิดการขาย
              </p>
            </div>
            <span className="text-xs font-bold tabular-nums text-slate-500 dark:text-slate-400">
              รวม {analytics.totalQuotations} ฉบับ
            </span>
          </div>

          <div className="h-3 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex">
            {QUOTE_STATUS_LIST.map((st) => {
              const count = analytics.statusCounts[st.id];
              if (count === 0) return null;
              return (
                <div
                  key={st.id}
                  style={{ width: `${(count / totalPipeline) * 100}%` }}
                  className={`${st.barColor} transition-all duration-300`}
                  title={`${st.label}: ${count}`}
                />
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {QUOTE_STATUS_LIST.map((st) => (
              <div
                key={st.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.barColor}`} />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                    {st.shortLabel}
                  </span>
                </div>
                <span className="text-sm font-extrabold tabular-nums text-slate-950 dark:text-white">
                  {analytics.statusCounts[st.id]}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Shortcuts */}
        <div className="card-premium rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
            เมนูลัดหน้างาน
          </h2>
          <div className="grid grid-cols-1 gap-2 flex-1">
            {[
              {
                label: 'เปรียบเทียบดาวน์ 10–25% & งวด',
                desc: 'เทียบค่างวด 48–84 เดือนในหน้าเดียว',
                icon: Scale,
                onClick: () => onNavigate('comparison'),
              },
              {
                label: 'เปิดใบเสนอราคา & ส่ง LINE',
                desc: 'สร้าง PNG / PDF / ลิงก์ออนไลน์',
                icon: FileText,
                onClick: () => onNavigate('quotation'),
              },
              {
                label: 'จัดการข้อมูลลูกค้า CRM',
                desc: 'บันทึกเบอร์โทร ช่องทาง และวันนัดติดตาม',
                icon: Users,
                onClick: () => onNavigate('crm'),
              },
              {
                label: 'ตั้งค่าระบบและสิทธิ์พนักงาน',
                desc: 'รุ่นรถ ราคา ดอกเบี้ย โปรโมชั่น และทีมขาย',
                icon: SettingsIcon,
                onClick: () => onNavigate('settings'),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className="liquid-swell min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 hover:bg-amber-50/60 dark:bg-slate-900/50 dark:hover:bg-slate-800/80 text-left flex items-center gap-3 cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-lg bg-slate-950 dark:bg-[#162652] text-amber-300 inline-flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.desc}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Quotations & Upcoming Follow-ups */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <div className="lg:col-span-2 card-premium rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
              ใบเสนอราคาล่าสุด
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('quotation')}
              className="text-xs font-bold text-amber-700 dark:text-amber-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              ดูประวัติทั้งหมด
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {analytics.recentSessions.map(({ session, calc, effectiveStatus }) => {
              const statusMeta = QUOTE_STATUS_MAP[effectiveStatus];
              const updatedStr = session.updatedAt
                ? new Date(session.updatedAt).toLocaleDateString('th-TH', {
                    day: 'numeric',
                    month: 'short',
                  })
                : '';
              return (
                <div
                  key={session.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenQuote(session.id)}
                        className="text-sm font-extrabold text-slate-950 dark:text-white hover:text-amber-700 dark:hover:text-amber-300 truncate text-left cursor-pointer"
                      >
                        {session.state.customerName.trim()
                          ? `คุณ${session.state.customerName.trim()}`
                          : 'ไม่ระบุชื่อลูกค้า'}
                      </button>
                      <span className="text-[11px] text-slate-400">
                        · {updatedStr}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                      {calc.trim.modelName} · {calc.trim.trimName} —{' '}
                      {calc.isCashPurchase
                        ? `ซื้อสด ${formatTHB(calc.netCarPrice)} ฿`
                        : `${formatTHB(calc.monthlyInstallment)} ฿/ด. (${calc.tenorMonths} งวด)`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label="เปลี่ยนสถานะใบเสนอราคา"
                      value={effectiveStatus}
                      onChange={(e) =>
                        onUpdateQuoteStatus(
                          session.id,
                          e.target.value as QuoteStatus
                        )
                      }
                      className={`min-h-[36px] px-2.5 py-1 text-[11px] font-bold rounded-lg border cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400 ${statusMeta.badgeClass}`}
                    >
                      {QUOTE_STATUS_LIST.map((st) => (
                        <option
                          key={st.id}
                          value={st.id}
                          className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {st.shortLabel}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onOpenQuote(session.id)}
                      className="min-h-[36px] px-3 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
                    >
                      เปิดดู
                    </button>
                    {quoteSessions.length > 1 &&
                      (confirmDeleteId === session.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteQuote(session.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[36px] px-2.5 py-1 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer whitespace-nowrap"
                          >
                            ยืนยันลบ
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-2 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(session.id)}
                          aria-label="ลบใบเสนอราคา"
                          title="ลบใบเสนอราคา"
                          className="min-h-[36px] min-w-[36px] px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
            {analytics.recentSessions.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">
                ยังไม่มีใบเสนอราคา กด "สร้างใบเสนอราคาใหม่" เพื่อเริ่มต้น
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Upcoming Follow-ups + Top Models */}
        <div className="space-y-4">
          <div className="card-premium rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-amber-500" />
              นัดติดตามลูกค้าเร็ว ๆ นี้
            </h2>
            {analytics.upcomingFollowUps.length > 0 ? (
              <div className="space-y-2">
                {analytics.upcomingFollowUps.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      item.type === 'quote' && item.sessionId
                        ? onOpenQuote(item.sessionId)
                        : onNavigate('crm')
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-amber-400/60 text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.subtitle}
                      </div>
                    </div>
                    <span className="text-[11px] font-bold tabular-nums text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
                      {item.date}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1.5" />
                ยังไม่มีวันนัดติดตามลูกค้า เพิ่มได้ที่หน้า ลูกค้า CRM
              </div>
            )}
          </div>

          <div className="card-premium rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
              รุ่นรถที่เสนอราคามากที่สุด
            </h2>
            <div className="space-y-2.5">
              {analytics.topModels.map((m) => (
                <div key={m.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {m.label}
                    </span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {m.count} ฉบับ
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{
                        width: `${Math.max(
                          12,
                          (m.count / totalPipeline) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
