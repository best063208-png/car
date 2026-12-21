import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Edit3,
  FilePlus2,
  FileText,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ContactChannel,
  CustomerRecord,
  DealerSettings,
  QuoteSession,
  QuoteStatus,
} from '../types/dealer';
import {
  CONTACT_CHANNEL_LABEL,
  CONTACT_CHANNELS,
  getEffectiveQuoteStatus,
  QUOTE_STATUS_LIST,
  QUOTE_STATUS_MAP,
} from '../utils/crmMeta';
import { calculateQuote, formatTHB } from '../utils/finance';
import { CollapsibleSection } from './CollapsibleSection';

interface CustomerCrmViewProps {
  settings: DealerSettings;
  customers: CustomerRecord[];
  quoteSessions: QuoteSession[];
  onSaveCustomers: (next: CustomerRecord[]) => void;
  onCreateQuoteForCustomer: (customer: CustomerRecord) => void;
  onOpenQuote: (sessionId: string) => void;
  onNotify: (message: string) => void;
}

interface CustomerDraft {
  id?: string;
  name: string;
  phone: string;
  contactChannel: ContactChannel;
  interestedTrimId: string;
  status: QuoteStatus;
  nextFollowUpDate: string;
  note: string;
}

export const CustomerCrmView: React.FC<CustomerCrmViewProps> = ({
  settings,
  customers,
  quoteSessions,
  onSaveCustomers,
  onCreateQuoteForCustomer,
  onOpenQuote,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | 'all'>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [expandedCustomerId, setExpandedCustomerId] = useState<string | null>(
    null
  );
  const [draft, setDraft] = useState<CustomerDraft>({
    name: '',
    phone: '',
    contactChannel: 'line',
    interestedTrimId: settings.trims[0]?.id || '',
    status: 'follow_up',
    nextFollowUpDate: '',
    note: '',
  });

  const openAddForm = () => {
    setDraft({
      name: '',
      phone: '',
      contactChannel: 'line',
      interestedTrimId: settings.trims[0]?.id || '',
      status: 'new',
      nextFollowUpDate: '',
      note: '',
    });
    setFormOpen(true);
  };

  const openEditForm = (c: CustomerRecord) => {
    setDraft({
      id: c.id,
      name: c.name,
      phone: c.phone,
      contactChannel: c.contactChannel,
      interestedTrimId: c.interestedTrimId || settings.trims[0]?.id || '',
      status: c.status,
      nextFollowUpDate: c.nextFollowUpDate || '',
      note: c.note || '',
    });
    setFormOpen(true);
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draft.name.trim();
    if (!cleanName) {
      onNotify('กรุณากรอกชื่อลูกค้า');
      return;
    }
    const trim = settings.trims.find((t) => t.id === draft.interestedTrimId);
    const interestedModel = trim
      ? `${trim.modelName} · ${trim.trimName}`
      : 'ยังไม่ระบุรุ่น';
    const now = new Date().toISOString();

    if (draft.id) {
      const next = customers.map((c) =>
        c.id === draft.id
          ? {
              ...c,
              name: cleanName,
              phone: draft.phone.trim(),
              contactChannel: draft.contactChannel,
              interestedTrimId: draft.interestedTrimId || undefined,
              interestedModel,
              status: draft.status,
              nextFollowUpDate: draft.nextFollowUpDate || undefined,
              note: draft.note.trim(),
              updatedAt: now,
            }
          : c
      );
      onSaveCustomers(next);
      onNotify(`อัปเดตข้อมูลลูกค้า คุณ${cleanName} เรียบร้อยแล้ว`);
    } else {
      const newCustomer: CustomerRecord = {
        id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        phone: draft.phone.trim(),
        contactChannel: draft.contactChannel,
        interestedTrimId: draft.interestedTrimId || undefined,
        interestedModel,
        status: draft.status,
        nextFollowUpDate: draft.nextFollowUpDate || undefined,
        note: draft.note.trim(),
        createdAt: now,
        updatedAt: now,
      };
      onSaveCustomers([newCustomer, ...customers]);
      onNotify(`เพิ่มลูกค้า คุณ${cleanName} เข้าระบบ CRM แล้ว`);
    }
    setFormOpen(false);
  };

  const handleDeleteCustomer = (customer: CustomerRecord) => {
    onSaveCustomers(customers.filter((c) => c.id !== customer.id));
    onNotify(`ลบข้อมูลลูกค้า คุณ${customer.name} แล้ว`);
  };

  const handleQuickStatusChange = (customerId: string, status: QuoteStatus) => {
    onSaveCustomers(
      customers.map((c) =>
        c.id === customerId
          ? { ...c, status, updatedAt: new Date().toISOString() }
          : c
      )
    );
  };

  const handleImportFromQuotes = () => {
    const existingKeys = new Set(
      customers.map(
        (c) =>
          `${c.name.trim().toLowerCase()}|${c.phone.replace(/\D/g, '')}`
      )
    );
    const additions: CustomerRecord[] = [];
    const now = new Date().toISOString();

    quoteSessions.forEach((s) => {
      const name = s.state.customerName.trim();
      const phone = s.state.customerPhone.trim();
      if (!name && !phone) return;
      const key = `${name.toLowerCase()}|${phone.replace(/\D/g, '')}`;
      if (existingKeys.has(key)) return;
      existingKeys.add(key);

      const trim = settings.trims.find((t) => t.id === s.state.selectedTrimId);
      additions.push({
        id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: name || 'ลูกค้าไม่ระบุชื่อ',
        phone,
        contactChannel: s.contactChannel || 'line',
        interestedTrimId: trim?.id,
        interestedModel: trim
          ? `${trim.modelName} · ${trim.trimName}`
          : 'ยังไม่ระบุรุ่น',
        status: getEffectiveQuoteStatus(s),
        nextFollowUpDate: s.nextFollowUpDate,
        note: s.followUpNote || s.state.quoteNote || '',
        createdAt: s.createdAt || now,
        updatedAt: s.updatedAt || now,
      });
    });

    if (additions.length === 0) {
      onNotify('ข้อมูลลูกค้าจากใบเสนอราคาทั้งหมดถูกซิงค์ใน CRM แล้ว');
      return;
    }
    onSaveCustomers([...additions, ...customers]);
    onNotify(`ดึงข้อมูลลูกค้าใหม่จากใบเสนอราคาเพิ่ม ${additions.length} รายแล้ว`);
  };

  const getLinkedQuotes = (c: CustomerRecord): QuoteSession[] => {
    const cName = c.name.trim().toLowerCase();
    const cPhone = c.phone.replace(/\D/g, '');
    return quoteSessions
      .filter((s) => {
        if (s.customerId && s.customerId === c.id) return true;
        const sPhone = s.state.customerPhone.replace(/\D/g, '');
        if (cPhone && sPhone && cPhone === sPhone) return true;
        const sName = s.state.customerName.trim().toLowerCase();
        if (cName && sName && cName === sName) return true;
        return false;
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
      );
  };

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (statusFilter !== 'all' && c.status !== statusFilter) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.interestedModel.toLowerCase().includes(q) ||
          c.note.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
      );
  }, [customers, searchQuery, statusFilter]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="card-premium rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-xl font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-500" />
            จัดการข้อมูลลูกค้า (Customer CRM)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            บันทึกเบอร์โทร ช่องทางติดต่อ รุ่นที่สนใจ สถานะการขาย และประวัติใบเสนอราคา
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleImportFromQuotes}
            className="liquid-swell min-h-[42px] px-3.5 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-amber-600 dark:text-amber-300" />
            ดึงจากใบเสนอราคา
          </button>
          <button
            type="button"
            onClick={openAddForm}
            className="btn-gold-copper liquid-swell min-h-[42px] px-4 py-2 text-xs font-extrabold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            เพิ่มลูกค้าใหม่
          </button>
        </div>
      </div>

      {/* Add / Edit Customer Form */}
      {formOpen && (
        <form
          onSubmit={handleSaveDraft}
          className="card-premium rounded-2xl p-4 sm:p-6 border border-amber-400/50 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
              {draft.id ? 'แก้ไขข้อมูลลูกค้า' : 'เพิ่มลูกค้าใหม่เข้าระบบ CRM'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
              aria-label="ปิดฟอร์ม"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                ชื่อลูกค้า *
              </label>
              <input
                type="text"
                required
                placeholder="เช่น สมชาย ใจดี"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                เบอร์โทรศัพท์
              </label>
              <input
                type="tel"
                placeholder="08x-xxx-xxxx"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                ช่องทางติดต่อ
              </label>
              <select
                value={draft.contactChannel}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    contactChannel: e.target.value as ContactChannel,
                  })
                }
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                {CONTACT_CHANNELS.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                รุ่นรถที่สนใจ
              </label>
              <select
                value={draft.interestedTrimId}
                onChange={(e) =>
                  setDraft({ ...draft, interestedTrimId: e.target.value })
                }
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                {settings.trims.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.modelName} — {t.trimName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                สถานะลูกค้า
              </label>
              <select
                value={draft.status}
                onChange={(e) =>
                  setDraft({ ...draft, status: e.target.value as QuoteStatus })
                }
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                {QUOTE_STATUS_LIST.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                วันนัดติดตามครั้งถัดไป
              </label>
              <input
                type="date"
                value={draft.nextFollowUpDate}
                onChange={(e) =>
                  setDraft({ ...draft, nextFollowUpDate: e.target.value })
                }
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              บันทึกการติดตาม / ความต้องการลูกค้า
            </label>
            <textarea
              rows={2}
              placeholder="เช่น สนใจสีขาว ดาวน์ 20% ต้องการรับรถเดือนหน้า"
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[42px] px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="btn-gold-copper min-h-[42px] px-5 py-2 text-xs font-extrabold rounded-xl cursor-pointer"
            >
              {draft.id ? 'บันทึกการแก้ไข' : 'บันทึกข้อมูลลูกค้า'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Status Filter */}
      <div className="card-premium rounded-2xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="ค้นหาชื่อลูกค้า เบอร์โทรศัพท์ รุ่นรถที่สนใจ หรือบันทึก..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`min-h-[34px] px-3 py-1 text-xs font-bold rounded-lg border cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-slate-950 text-amber-300 border-slate-950 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            ทั้งหมด ({customers.length})
          </button>
          {QUOTE_STATUS_LIST.map((st) => {
            const count = customers.filter((c) => c.status === st.id).length;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`min-h-[34px] px-3 py-1 text-xs font-bold rounded-lg border cursor-pointer ${
                  statusFilter === st.id
                    ? 'bg-slate-950 text-amber-300 border-slate-950 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {st.shortLabel} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Customer Cards Grid */}
      {filteredCustomers.length === 0 ? (
        <div className="card-premium rounded-2xl p-10 text-center space-y-3">
          <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <div className="text-sm font-bold text-slate-700 dark:text-slate-300">
            {customers.length === 0
              ? 'ยังไม่มีรายชื่อลูกค้าในระบบ CRM'
              : 'ไม่พบลูกค้าที่ตรงกับคำค้นหา'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {customers.length === 0
              ? 'กด "เพิ่มลูกค้าใหม่" หรือ "ดึงจากใบเสนอราคา" เพื่อเริ่มติดตามการขาย'
              : 'ลองล้างคำค้นหาหรือเปลี่ยนตัวกรองสถานะ'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {filteredCustomers.map((c) => {
            const linkedQuotes = getLinkedQuotes(c);
            const statusMeta = QUOTE_STATUS_MAP[c.status];
            const isExpanded = expandedCustomerId === c.id;

            return (
              <div
                key={c.id}
                className="liquid-swell-card card-premium h-full rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 border border-slate-200 dark:border-slate-800"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white truncate">
                        คุณ{c.name}
                      </h3>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                        {c.phone && (
                          <a
                            href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}
                            className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                          >
                            <Phone className="w-3 h-3" />
                            {c.phone}
                          </a>
                        )}
                        <span>· {CONTACT_CHANNEL_LABEL[c.contactChannel]}</span>
                      </div>
                    </div>
                    <select
                      aria-label="เปลี่ยนสถานะลูกค้า"
                      value={c.status}
                      onChange={(e) =>
                        handleQuickStatusChange(
                          c.id,
                          e.target.value as QuoteStatus
                        )
                      }
                      className={`min-h-[34px] px-2.5 py-1 text-[11px] font-bold rounded-lg border shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400 ${statusMeta.badgeClass}`}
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
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">
                        รุ่นที่สนใจ
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {c.interestedModel}
                      </span>
                    </div>
                    {c.nextFollowUpDate && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5 text-amber-500" />
                          นัดติดตาม
                        </span>
                        <span className="font-bold tabular-nums text-amber-700 dark:text-amber-300">
                          {c.nextFollowUpDate}
                        </span>
                      </div>
                    )}
                    {c.note && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                        {c.note}
                      </div>
                    )}
                  </div>

                  {/* Linked Quotation History */}
                  <CollapsibleSection
                    title="ประวัติใบเสนอราคา"
                    summary={
                      linkedQuotes.length > 0
                        ? `${linkedQuotes.length} ฉบับ`
                        : 'ยังไม่มี'
                    }
                    isOpen={isExpanded}
                    onToggle={() =>
                      setExpandedCustomerId(isExpanded ? null : c.id)
                    }
                  >
                    {linkedQuotes.length === 0 ? (
                      <div className="text-xs text-slate-500 py-2">
                        ยังไม่มีใบเสนอราคาที่เชื่อมกับลูกค้ารายนี้
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {linkedQuotes.map((s) => {
                          const sc = calculateQuote(settings, s.state);
                          return (
                            <div
                              key={s.id}
                              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {sc.trim.modelName} · {sc.trim.trimName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {sc.isCashPurchase
                                    ? `ซื้อสด ${formatTHB(sc.netCarPrice)} ฿`
                                    : `${formatTHB(sc.monthlyInstallment)} ฿/ด. (${sc.tenorMonths} งวด)`}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onOpenQuote(s.id)}
                                className="min-h-[34px] px-2.5 py-1 text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg inline-flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <FileText className="w-3 h-3" />
                                เปิดดู
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CollapsibleSection>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onCreateQuoteForCustomer(c)}
                    className="btn-gold-copper flex-1 min-h-[40px] px-3 py-1.5 text-xs font-extrabold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    เสนอราคาให้ลูกค้านี้
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(c)}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    แก้ไข
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomer(c)}
                    aria-label="ลบลูกค้า"
                    className="min-h-[40px] min-w-[40px] px-2.5 py-1.5 text-xs font-bold bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 rounded-xl inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
