import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Cloud,
  Copy,
  Download,
  Edit3,
  Eye,
  FileImage,
  FileText,
  ImagePlus,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { CollapsibleSection } from './CollapsibleSection';
import {
  DevicePermissionModal,
  DevicePermissionScope,
  isPermissionPrePromptDismissed,
} from './DevicePermissionModal';
import {
  DealerSettings,
  FinanceAttachment,
  QuoteSession,
  QuoteState,
  WizardStep,
} from '../types/dealer';
import {
  FinanceShareResult,
  shareFinanceFilesOnly,
  shareFinanceSubmissionToLine,
} from '../utils/exportQuote';
import {
  buildFinanceSubmissionLineText,
  calculateQuote,
  formatTHB,
  getLineShareUrl,
} from '../utils/finance';
import { fetchUrlAsFile, formatFileSizeLabel } from '../utils/uploadService';

interface FinanceSubmissionViewProps {
  settings: DealerSettings;
  quoteSessions: QuoteSession[];
  activeQuoteId: string;
  attachmentsByQuoteId: Record<string, FinanceAttachment[]>;
  onSelectQuoteSession: (sessionId: string) => void;
  onUpdateQuoteState: (
    sessionId: string,
    updater: (prev: QuoteState) => QuoteState
  ) => void;
  onAddAttachments: (sessionId: string, files: File[]) => void;
  onReplaceAttachment: (
    sessionId: string,
    attachmentId: string,
    file: File
  ) => void;
  onRetryUploadAttachment?: (sessionId: string, attachmentId: string) => void;
  onRemoveAttachment: (sessionId: string, attachmentId: string) => void;
  onClearAttachments: (sessionId: string) => void;
  onJumpToCalculatorStep: (
    sessionId: string,
    step: Exclude<WizardStep, 'preview'>
  ) => void;
  onNotify: (message: string) => void;
}

export const FinanceSubmissionView: React.FC<FinanceSubmissionViewProps> = ({
  settings,
  quoteSessions,
  activeQuoteId,
  attachmentsByQuoteId,
  onSelectQuoteSession,
  onUpdateQuoteState,
  onAddAttachments,
  onReplaceAttachment,
  onRetryUploadAttachment,
  onRemoveAttachment,
  onClearAttachments,
  onJumpToCalculatorStep,
  onNotify,
}) => {
  const sortedSessions = useMemo(() => {
    return [...quoteSessions].sort((a, b) => {
      const timeA = Math.max(
        Date.parse(a.updatedAt || '') || 0,
        Date.parse(a.createdAt || '') || 0
      );
      const timeB = Math.max(
        Date.parse(b.updatedAt || '') || 0,
        Date.parse(b.createdAt || '') || 0
      );
      return timeB - timeA;
    });
  }, [quoteSessions]);

  const selectedSession = useMemo(() => {
    return (
      quoteSessions.find((q) => q.id === activeQuoteId) ||
      sortedSessions[0] ||
      quoteSessions[0]
    );
  }, [quoteSessions, sortedSessions, activeQuoteId]);

  const calc = useMemo(
    () => calculateQuote(settings, selectedSession.state),
    [settings, selectedSession.state]
  );

  const financeLineText = useMemo(
    () => buildFinanceSubmissionLineText(selectedSession.state, calc),
    [selectedSession.state, calc]
  );

  const lineTextOnlyUrl = useMemo(
    () => getLineShareUrl(financeLineText),
    [financeLineText]
  );

  const attachments = attachmentsByQuoteId[selectedSession.id] || [];

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const [replacingAttachmentId, setReplacingAttachmentId] = useState<
    string | null
  >(null);
  const [previewLightbox, setPreviewLightbox] =
    useState<FinanceAttachment | null>(null);
  const [permissionPrompt, setPermissionPrompt] = useState<{
    scope: DevicePermissionScope;
    trigger: () => void;
  } | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [copiedJustNow, setCopiedJustNow] = useState(false);
  const [sendMode, setSendMode] = useState<
    'together' | 'image_first' | 'text_first'
  >('together');
  const [stepProgress, setStepProgress] = useState<{
    sessionId: string;
    imagesSent: boolean;
    textSent: boolean;
  }>({
    sessionId: selectedSession.id,
    imagesSent: false,
    textSent: false,
  });
  const [shareFallbackModal, setShareFallbackModal] = useState<{
    mode: FinanceShareResult;
  } | null>(null);
  const [showSyncedSummary, setShowSyncedSummary] = useState(false);
  const [showNotesField, setShowNotesField] = useState(() =>
    Boolean(selectedSession.state.financeNote?.trim())
  );
  const [showFinanceTextPreview, setShowFinanceTextPreview] = useState(false);

  const imagesSent =
    stepProgress.sessionId === selectedSession.id && stepProgress.imagesSent;
  const textSent =
    stepProgress.sessionId === selectedSession.id && stepProgress.textSent;

  const uploadingCount = attachments.filter(
    (a) => a.uploadStatus === 'uploading'
  ).length;
  const uploadedCount = attachments.filter(
    (a) => a.uploadStatus === 'uploaded'
  ).length;

  const markImagesSent = () =>
    setStepProgress((prev) => ({
      sessionId: selectedSession.id,
      imagesSent: true,
      textSent: prev.sessionId === selectedSession.id ? prev.textSent : false,
    }));

  const markTextSent = () =>
    setStepProgress((prev) => ({
      sessionId: selectedSession.id,
      imagesSent:
        prev.sessionId === selectedSession.id ? prev.imagesSent : false,
      textSent: true,
    }));

  const updateState = (updater: (prev: QuoteState) => QuoteState) => {
    onUpdateQuoteState(selectedSession.id, updater);
  };

  const triggerWithPermission = (
    scope: DevicePermissionScope,
    action: () => void
  ) => {
    if (isPermissionPrePromptDismissed(scope)) {
      action();
      return;
    }
    setPermissionPrompt({ scope, trigger: action });
  };

  const handleGalleryPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []).filter(
      (f) =>
        f.type.startsWith('image/') ||
        f.type === 'application/pdf' ||
        f.name.toLowerCase().endsWith('.pdf')
    );
    if (picked.length > 0) {
      onAddAttachments(selectedSession.id, picked);
      onNotify(`เพิ่มไฟล์แนบ ${picked.length} รายการ และกำลังอัปโหลดออนไลน์`);
    }
    e.target.value = '';
  };

  const handleReplacePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && replacingAttachmentId) {
      onReplaceAttachment(selectedSession.id, replacingAttachmentId, file);
      onNotify('เปลี่ยนไฟล์แนบและอัปโหลดขึ้นระบบใหม่เรียบร้อยแล้ว');
    }
    setReplacingAttachmentId(null);
    e.target.value = '';
  };

  const resolveAttachmentFiles = async (): Promise<File[]> => {
    const resolved = await Promise.all(
      attachments.map(async (item) => {
        if (item.file) return item.file;
        try {
          return await fetchUrlAsFile(
            item.onlineUrl || item.previewUrl,
            item.name,
            item.type || 'image/jpeg'
          );
        } catch {
          return null;
        }
      })
    );
    return resolved.filter((f): f is File => f !== null);
  };

  const handleDownloadAttachment = async (item: FinanceAttachment) => {
    try {
      const targetUrl = item.onlineUrl || item.previewUrl;
      const link = document.createElement('a');
      link.href = targetUrl;
      link.download = item.name || 'เอกสารไฟแนนซ์';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onNotify(`ดาวน์โหลดไฟล์ "${item.name}" ลงอุปกรณ์แล้ว`);
    } catch {
      onNotify('ไม่สามารถดาวน์โหลดไฟล์นี้ได้');
    }
  };

  const handleCopyFinanceText = async () => {
    try {
      await navigator.clipboard.writeText(financeLineText);
      setCopiedJustNow(true);
      window.setTimeout(() => setCopiedJustNow(false), 2000);
      onNotify('คัดลอกข้อความส่งงานไฟแนนซ์แล้ว');
    } catch {
      onNotify('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกจากช่องข้อความด้านบน');
    }
  };

  const handleSendToLine = async () => {
    setIsSharing(true);
    try {
      const files = await resolveAttachmentFiles();
      const result = await shareFinanceSubmissionToLine(
        files,
        financeLineText,
        `ส่งงานไฟแนนซ์ ${calc.trim.modelName} ${calc.trim.trimName}`
      );

      if (result === 'shared_with_files') {
        markImagesSent();
        markTextSent();
        onNotify('เปิดหน้าต่างแชร์ข้อความและไฟล์แนบไปยัง LINE เรียบร้อยแล้ว');
      } else if (result === 'shared_files_only') {
        markImagesSent();
        try {
          await navigator.clipboard.writeText(financeLineText);
        } catch {
          // Ignore clipboard errors gracefully
        }
        setShareFallbackModal({ mode: 'shared_files_only' });
        onNotify('แชร์ไฟล์แล้ว และคัดลอกข้อความงานไฟแนนซ์ไว้ให้สำหรับวางใน LINE');
      } else if (result === 'shared_text_only') {
        markTextSent();
        onNotify('เปิดหน้าต่างแชร์ข้อความงานไฟแนนซ์เรียบร้อยแล้ว');
      } else {
        try {
          await navigator.clipboard.writeText(financeLineText);
        } catch {
          // Ignore clipboard errors gracefully
        }
        setShareFallbackModal({ mode: result });
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('ไม่สามารถเปิดเมนูแชร์ได้ กรุณาใช้ตัวเลือกคัดลอกข้อความและแนบไฟล์');
        setShareFallbackModal({ mode: 'fallback_required' });
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleSendImagesStep = async () => {
    if (attachments.length === 0) {
      onNotify('กรุณาแนบรูปภาพหรือเอกสารอย่างน้อย 1 รายการก่อนส่ง');
      return;
    }
    setIsSharing(true);
    try {
      const files = await resolveAttachmentFiles();
      const res = await shareFinanceFilesOnly(
        files,
        `เอกสารใบจอง ${calc.trim.modelName} ${calc.trim.trimName}`
      );
      if (res === 'shared') {
        markImagesSent();
        onNotify('ส่งไฟล์ใบจองเข้า LINE แล้ว สามารถกดส่งข้อความในขั้นตอนถัดไปได้ทันที');
      } else if (res === 'downloaded') {
        markImagesSent();
        onNotify('บันทึกไฟล์ลงเครื่องแล้ว สามารถเลือกแนบในแชท LINE ได้ทันที');
      } else {
        onNotify('สิทธิ์การแชร์ถูกจำกัด กรุณาบันทึกไฟล์แล้วแนบส่งใน LINE');
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('ไม่สามารถแชร์ไฟล์ได้ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleSendTextStep = async (copyAndOpenLine = true) => {
    try {
      await navigator.clipboard.writeText(financeLineText);
      setCopiedJustNow(true);
      window.setTimeout(() => setCopiedJustNow(false), 2000);
    } catch {
      // Ignore clipboard error on restricted contexts
    }
    markTextSent();
    if (copyAndOpenLine) {
      onNotify('เปิด LINE เพื่อส่งข้อความงานไฟแนนซ์แล้ว (คัดลอกข้อความสำรองไว้ด้วย)');
    } else {
      onNotify('คัดลอกข้อความส่งงานไฟแนนซ์แล้ว สามารถวาง (Paste) ในแชท LINE เดิมได้เลย');
    }
  };

  const handleShareFilesOnly = async () => {
    if (attachments.length === 0) return;
    try {
      const files = await resolveAttachmentFiles();
      const res = await shareFinanceFilesOnly(files, 'เอกสารและรูปภาพใบจอง');
      if (res === 'shared') {
        markImagesSent();
        onNotify('เปิดเมนูแชร์ไฟล์ใบจองแล้ว');
      } else if (res === 'downloaded') {
        markImagesSent();
        onNotify('บันทึกไฟล์ลงเครื่องแล้ว สามารถเลือกส่งในแชท LINE ได้ทันที');
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('เกิดข้อผิดพลาดในการส่งไฟล์ใบจอง');
      }
    }
  };

  const downPctLabel = Number.isInteger(Number(calc.downPercentActual.toFixed(1)))
    ? String(Math.round(calc.downPercentActual))
    : calc.downPercentActual.toFixed(1);

  return (
    <div className="space-y-6">
      {/* Hidden File Inputs for Gallery, Camera, PDF/Documents & Replace */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        multiple
        onChange={handleGalleryPick}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleGalleryPick}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        multiple
        onChange={handleGalleryPick}
        className="hidden"
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={handleReplacePick}
        className="hidden"
      />

      {/* Page Header & Quotation Selector */}
      <section className="card-premium rounded-2xl overflow-hidden">
        <div className="h-1 gold-copper-bar" />
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-amber-700 dark:text-amber-400">
                ส่งงานไฟแนนซ์ · ดึงข้อมูลจากใบเสนอราคาอัตโนมัติ
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-950 dark:text-white mt-0.5">
                เตรียมข้อมูลส่งงานไฟแนนซ์ พร้อมแนบรูปใบจองส่ง LINE
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                เชื่อมโยงข้อมูลชุดเดียวกับใบเสนอราคา แก้ไขเบอร์โทร สีรถ หรือหมายเหตุได้ทันทีโดยไม่ต้องกรอกซ้ำ
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onJumpToCalculatorStep(selectedSession.id, 3)}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                แก้ไขเงินดาวน์ / ดอกเบี้ย
              </button>
              <button
                type="button"
                onClick={() => onJumpToCalculatorStep(selectedSession.id, 5)}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                เปิดขั้นตอนที่ 5
              </button>
            </div>
          </div>

          {/* Step 1: Select Quotation */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <label
              htmlFor="finance-quote-selector"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              1. เลือกใบเสนอราคาที่ต้องการส่งงาน ({sortedSessions.length} รายการ)
            </label>
            <select
              id="finance-quote-selector"
              value={selectedSession.id}
              onChange={(e) => onSelectQuoteSession(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 text-xs sm:text-sm font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              {sortedSessions.map((item, idx) => {
                const c = calculateQuote(settings, item.state);
                const rankLabel = idx === 0 ? '[ล่าสุด] ' : '';
                const customer = item.state.customerName.trim()
                  ? `คุณ${item.state.customerName.trim()}`
                  : 'ไม่ระบุชื่อลูกค้า';
                const pay = c.isCashPurchase
                  ? 'ซื้อสด'
                  : `ดาวน์ ${Math.round(c.downPercentActual)}% · ผ่อน ${formatTHB(
                      c.monthlyInstallment
                    )} ฿/ด.`;
                return (
                  <option key={item.id} value={item.id}>
                    {rankLabel}
                    {c.trim.modelName} {c.trim.trimName} — {customer} ({pay})
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </section>

      {/* Cash Mode Advisory */}
      {calc.isCashPurchase && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs sm:text-sm font-extrabold text-amber-950 dark:text-amber-200">
                ใบเสนอราคานี้อยู่ในรูปแบบ &quot;ซื้อเงินสด&quot;
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300/80 mt-0.5">
                หากต้องการส่งงานจัดไฟแนนซ์ สามารถสลับรูปแบบเป็นจัดไฟแนนซ์เพื่อคำนวณเงินดาวน์ ยอดจัด และค่างวดได้ทันที
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              updateState((prev) => ({ ...prev, purchaseType: 'finance' }));
              onNotify('เปลี่ยนใบเสนอราคาเป็นรูปแบบจัดไฟแนนซ์แล้ว');
            }}
            className="min-h-[42px] px-4 py-2 text-xs font-extrabold btn-gold-copper rounded-xl shrink-0 cursor-pointer"
          >
            เปลี่ยนเป็นจัดไฟแนนซ์ทันที
          </button>
        </div>
      )}

      {/* Main Two-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Synced Quote Summary + Missing Fields + Booking Slip Images */}
        <div className="lg:col-span-7 space-y-6">
          {/* Step 2: Synced Auto-Pulled Vehicle & Loan Summary (Collapsible) */}
          <CollapsibleSection
            title={`${calc.trim.modelName} · ${calc.trim.trimName}`}
            subtitle="2. ข้อมูลที่ดึงจากใบเสนอราคาอัตโนมัติ (ซิงก์ล่าสุด)"
            summary={
              calc.isCashPurchase
                ? `ซื้อเงินสด · ราคาสุทธิ ${formatTHB(calc.netCarPrice)} ฿`
                : `จัด ${formatTHB(calc.financeAmount)} ฿ · ดาวน์ ${downPctLabel}% · ผ่อน ${formatTHB(
                    calc.monthlyInstallment
                  )} ฿/ด. (${calc.effectiveInterestRate.toFixed(2)}%)`
            }
            isOpen={showSyncedSummary}
            onToggle={() => setShowSyncedSummary((v) => !v)}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  ราคารถสุทธิ
                </div>
                <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-950 dark:text-white mt-0.5">
                  {formatTHB(calc.netCarPrice)} ฿
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  เงินดาวน์ ({downPctLabel}%)
                </div>
                <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-950 dark:text-white mt-0.5">
                  {formatTHB(calc.downPaymentGross)} ฿
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  ยอดจัดไฟแนนซ์
                </div>
                <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-950 dark:text-white mt-0.5">
                  {formatTHB(calc.financeAmount)} ฿
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  อัตราดอกเบี้ย
                </div>
                <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-950 dark:text-white mt-0.5">
                  {calc.effectiveInterestRate.toFixed(2)}% / ปี
                </div>
                {calc.specialDiscountActive && (
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5 truncate">
                    {calc.specialDiscountLabel}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  ชำระงวดแรกวันรับรถ
                </div>
                <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-950 dark:text-white mt-0.5">
                  {selectedSession.state.payFirstInstallmentOnDelivery &&
                  calc.firstInstallmentDueOnDelivery > 0
                    ? `${formatTHB(calc.firstInstallmentDueOnDelivery)} ฿`
                    : 'ไม่มี'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-gradient-to-br from-[#070d1f] to-[#162652] text-white border border-amber-400/50">
                <div className="text-[11px] text-slate-300">
                  ผ่อน ({calc.tenorMonths} งวด)
                </div>
                <div className="text-sm sm:text-base font-extrabold font-mono-num text-amber-300 mt-0.5">
                  {formatTHB(calc.monthlyInstallment)} ฿/ด.
                </div>
              </div>
            </div>
          </CollapsibleSection>

          {/* Step 3 & 4: Customer Info, Vehicle Color & Notes (Synced back to Quote) */}
          <section className="card-premium rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="text-xs font-bold text-amber-700 dark:text-amber-400">
                3–4. ตรวจสอบข้อมูลลูกค้าและสีรถ
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ข้อมูลที่กรอกหรือแก้ไขที่นี่จะเชื่อมโยงกับใบเสนอราคานี้โดยอัตโนมัติ
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  ชื่อลูกค้า
                </label>
                <input
                  type="text"
                  value={selectedSession.state.customerName}
                  placeholder="ระบุชื่อลูกค้า เช่น สมชาย ใจดี"
                  onChange={(e) =>
                    updateState((prev) => ({
                      ...prev,
                      customerName: e.target.value,
                    }))
                  }
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  เบอร์โทรศัพท์
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={selectedSession.state.customerPhone}
                  placeholder="08X-XXX-XXXX"
                  onChange={(e) =>
                    updateState((prev) => ({
                      ...prev,
                      customerPhone: e.target.value,
                    }))
                  }
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  สีรถ (สำหรับแจ้งส่งงานไฟแนนซ์)
                </label>
                <input
                  type="text"
                  value={selectedSession.state.vehicleColor || ''}
                  placeholder="เช่น ขาวมุก / เทา / ดำ / เงิน"
                  onChange={(e) =>
                    updateState((prev) => ({
                      ...prev,
                      vehicleColor: e.target.value,
                    }))
                  }
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            </div>

            <CollapsibleSection
              variant="subtle"
              title="หมายเหตุเพิ่มเติม (ส่งไฟแนนซ์)"
              summary={
                selectedSession.state.financeNote?.trim()
                  ? selectedSession.state.financeNote.trim()
                  : 'ซ่อนไว้ — แตะ + เพิ่มเติม เพื่อระบุเงื่อนไขพิเศษหรือนัดเซ็นเอกสาร'
              }
              isOpen={showNotesField}
              onToggle={() => setShowNotesField((v) => !v)}
              actionLabel="เพิ่มเติม"
              onAction={() => setShowNotesField(true)}
            >
              <textarea
                rows={2}
                value={selectedSession.state.financeNote || ''}
                placeholder="ระบุเงื่อนไขพิเศษ อาชีพลูกค้า นัดเซ็นเอกสาร หรือรายละเอียดเพิ่มเติม..."
                onChange={(e) =>
                  updateState((prev) => ({
                    ...prev,
                    financeNote: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </CollapsibleSection>
          </section>

          {/* Step 5: Booking Slip & Document Attachments (Online Stored + Mobile Ready) */}
          <section className="card-premium rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs font-bold text-amber-700 dark:text-amber-400">
                  5. แนบรูปภาพใบจองและเอกสาร PDF (จัดเก็บออนไลน์อัตโนมัติ)
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  เลือกจากคลังภาพ ถ่ายจากกล้อง หรือเลือกไฟล์ PDF บน iOS / Android (แนบแล้ว{' '}
                  <span className="font-mono-num font-bold">{attachments.length}</span> รายการ)
                </p>
              </div>
              {attachments.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClearAttachments(selectedSession.id);
                    onNotify('ลบไฟล์แนบทั้งหมดแล้ว');
                  }}
                  className="min-h-[38px] px-3 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg cursor-pointer"
                >
                  ลบทั้งหมด
                </button>
              )}
            </div>

            {/* Online Upload Status Strip */}
            {attachments.length > 0 && (
              <div
                className={`px-3.5 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  uploadingCount > 0
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-600/40 text-amber-900 dark:text-amber-200'
                    : 'bg-emerald-50 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-700/50 text-emerald-900 dark:text-emerald-200'
                }`}
              >
                <div className="inline-flex items-center gap-2 font-bold">
                  {uploadingCount > 0 ? (
                    <UploadCloud className="w-4 h-4 animate-pulse shrink-0" />
                  ) : (
                    <Cloud className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {uploadingCount > 0
                      ? `กำลังอัปโหลดไฟล์ขึ้นระบบออนไลน์ (${uploadingCount} ไฟล์)...`
                      : `จัดเก็บไฟล์ออนไลน์เรียบร้อยแล้ว (${uploadedCount}/${attachments.length} ไฟล์) พร้อมเปิดดูและส่งเข้า LINE`}
                  </span>
                </div>
              </div>
            )}

            {/* Three Mobile-First Touch-Friendly Upload Triggers */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  triggerWithPermission('camera', () =>
                    cameraInputRef.current?.click()
                  )
                }
                className="min-h-[48px] px-3.5 py-3 text-xs font-bold btn-gold-copper rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>ถ่ายภาพจากกล้อง</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  triggerWithPermission('gallery', () =>
                    galleryInputRef.current?.click()
                  )
                }
                className="min-h-[48px] px-3.5 py-3 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] dark:hover:bg-[#1e336b] text-amber-300 border border-transparent dark:border-amber-400/40 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <ImagePlus className="w-4 h-4 shrink-0" />
                <span>เลือกจากคลังภาพ</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  triggerWithPermission('files', () =>
                    fileInputRef.current?.click()
                  )
                }
                className="min-h-[48px] px-3.5 py-3 text-xs font-bold bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-900 dark:text-white border-2 border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>เพิ่มเติม (ไฟล์ / PDF)</span>
              </button>
            </div>

            {attachments.length === 0 ? (
              <div className="p-6 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-center space-y-1.5">
                <FileImage className="w-7 h-7 text-slate-400 mx-auto" />
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  ยังไม่มีรูปภาพหรือเอกสารที่แนบไว้
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  กดถ่ายภาพจากกล้อง เลือกจากคลังภาพ หรือเลือกไฟล์ PDF เพื่อจัดเก็บออนไลน์และส่งเข้า LINE ได้ทันที
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 items-stretch">
                {attachments.map((item, idx) => {
                  const isPdf =
                    item.type === 'application/pdf' ||
                    item.name.toLowerCase().endsWith('.pdf');
                  const status = item.uploadStatus || 'uploaded';
                  const pct = item.uploadProgress ?? 100;

                  return (
                    <div
                      key={item.id}
                      className="liquid-swell-card h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 overflow-hidden flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewLightbox(item)}
                        className="relative group aspect-[4/3] w-full bg-slate-200 dark:bg-slate-950 overflow-hidden cursor-pointer flex items-center justify-center"
                        aria-label={`เปิดดูไฟล์ ${item.name}`}
                      >
                        {isPdf ? (
                          <div className="flex flex-col items-center justify-center gap-1.5 p-4 text-center">
                            <FileText className="w-10 h-10 text-rose-500" />
                            <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200">
                              เอกสาร PDF
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">
                              แตะเพื่อเปิดอ่าน
                            </span>
                          </div>
                        ) : (
                          <img
                            src={item.onlineUrl || item.previewUrl}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                          <Eye className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                        </span>
                      </button>

                      <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                            ไฟล์ที่ {idx + 1}: {item.name}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
                            <span className="text-slate-500 dark:text-slate-400">
                              {formatFileSizeLabel(item.size)}
                            </span>
                            {status === 'uploading' && (
                              <span className="text-amber-700 dark:text-amber-400 font-bold">
                                กำลังอัปโหลด {pct}%
                              </span>
                            )}
                            {status === 'uploaded' && (
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold inline-flex items-center gap-0.5">
                                <Check className="w-3 h-3" />
                                ออนไลน์แล้ว
                              </span>
                            )}
                            {status === 'error' && (
                              <span className="text-rose-600 dark:text-rose-400 font-bold">
                                อัปโหลดไม่สำเร็จ
                              </span>
                            )}
                          </div>

                          {status === 'uploading' && (
                            <progress
                              value={pct}
                              max={100}
                              aria-label={`ความคืบหน้าการอัปโหลด ${pct}%`}
                              className="w-full h-1.5 rounded-full overflow-hidden accent-amber-500 bg-slate-200 dark:bg-slate-800"
                            />
                          )}
                        </div>

                        <div className="space-y-1.5">
                          {status === 'error' && onRetryUploadAttachment && (
                            <button
                              type="button"
                              onClick={() =>
                                onRetryUploadAttachment(selectedSession.id, item.id)
                              }
                              className="w-full min-h-[36px] px-2 py-1 text-[11px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              อัปโหลดซ้ำ
                            </button>
                          )}

                          <div className="grid grid-cols-3 gap-1">
                            <button
                              type="button"
                              onClick={() => handleDownloadAttachment(item)}
                              className="min-h-[38px] px-1.5 py-1 text-[11px] font-semibold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                              title="ดาวน์โหลดไฟล์ลงเครื่อง"
                            >
                              <Download className="w-3 h-3" />
                              <span>โหลด</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReplacingAttachmentId(item.id);
                                replaceInputRef.current?.click();
                              }}
                              className="min-h-[38px] px-1.5 py-1 text-[11px] font-semibold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>เปลี่ยน</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRemoveAttachment(selectedSession.id, item.id)
                              }
                              className="min-h-[38px] px-1.5 py-1 text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>ลบ</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Live LINE Message Preview & Primary Send Action */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <div className="card-premium rounded-2xl overflow-hidden">
            <div className="h-1.5 gold-copper-bar" />
            <div className="p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-[#06C755] text-white inline-flex items-center justify-center shrink-0">
                    <MessageSquare className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="text-xs font-bold text-slate-950 dark:text-white">
                      6–7. ตรวจสอบข้อความและส่งงานเข้า LINE
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      อัปเดตข้อความอัตโนมัติตามข้อมูลใบเสนอราคา
                    </div>
                  </div>
                </div>
              </div>

              {/* Collapsible Formatted LINE Message Preview */}
              <CollapsibleSection
                variant="subtle"
                title="ดูตัวอย่างข้อความส่งงานไฟแนนซ์"
                summary={`คุณ${
                  selectedSession.state.customerName.trim() || '-'
                } · ${calc.trim.modelName} · จัด ${formatTHB(calc.financeAmount)} ฿`}
                isOpen={showFinanceTextPreview}
                onToggle={() => setShowFinanceTextPreview((v) => !v)}
              >
                <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-sans border border-slate-800 max-h-[340px] overflow-y-auto">
                  {financeLineText}
                </pre>
              </CollapsibleSection>

              {/* Send Mode Selector: Together vs Image-First vs Chat/Text-First */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    เลือกรูปแบบการส่งเข้า LINE
                  </span>
                  {(imagesSent || textSent) && (
                    <button
                      type="button"
                      onClick={() =>
                        setStepProgress({
                          sessionId: selectedSession.id,
                          imagesSent: false,
                          textSent: false,
                        })
                      }
                      className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      รีเซ็ตสถานะการส่ง
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSendMode('together')}
                    className={`min-h-[38px] px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                      sendMode === 'together'
                        ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    ส่งรูป + ข้อความพร้อมกัน
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendMode('image_first')}
                    className={`min-h-[38px] px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                      sendMode === 'image_first'
                        ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    ส่งรูปก่อน → ข้อความ
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendMode('text_first')}
                    className={`min-h-[38px] px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                      sendMode === 'text_first'
                        ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    ส่งข้อความ/แชทก่อน → รูป
                  </button>
                </div>
              </div>

              {/* Action Controls Based on Selected Mode */}
              {sendMode === 'together' && (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={isSharing}
                    onClick={handleSendToLine}
                    className="w-full min-h-[48px] px-4 py-3 text-sm font-extrabold bg-[#06C755] hover:bg-[#05b24c] disabled:opacity-60 text-white rounded-xl inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                  >
                    <Share2 className="w-4 h-4 shrink-0" />
                    <span>
                      {attachments.length > 0
                        ? `ส่งรูปใบจอง (${attachments.length} รูป) + ข้อความพร้อมกัน`
                        : 'ส่งข้อความงานเข้า LINE'}
                    </span>
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleCopyFinanceText}
                      className="min-h-[44px] px-3 py-2 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] dark:hover:bg-[#1e336b] text-amber-300 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedJustNow ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedJustNow ? 'คัดลอกแล้ว' : 'คัดลอกข้อความ'}</span>
                    </button>

                    <a
                      href={lineTextOnlyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markTextSent()}
                      className="min-h-[44px] px-3 py-2 text-xs font-bold bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5 text-[#06C755]" />
                      <span>เปิดแชท LINE</span>
                    </a>
                  </div>
                </div>
              )}

              {sendMode === 'image_first' && (
                <div className="space-y-3">
                  {/* Step 1: Send Images First */}
                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      imagesSent
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-400'
                        : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-950 dark:text-white">
                        ขั้นตอนที่ 1: ส่งรูปใบจองเข้า LINE ก่อน
                      </span>
                      {imagesSent && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          ส่งรูปแล้ว
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isSharing || attachments.length === 0}
                      onClick={handleSendImagesStep}
                      className="w-full min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-extrabold btn-gold-copper disabled:opacity-50 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>
                        {attachments.length > 0
                          ? `ส่งรูปภาพใบจอง (${attachments.length} รูป)`
                          : 'กรุณาแนบรูปภาพใบจองด้านซ้ายก่อน'}
                      </span>
                    </button>
                  </div>

                  {/* Step 2: Send Text / Open LINE Chat */}
                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      textSent
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-400'
                        : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-950 dark:text-white">
                        ขั้นตอนที่ 2: ส่งข้อความเข้าแชท LINE ต่อ
                      </span>
                      {textSent && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          ส่งข้อความแล้ว
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={lineTextOnlyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleSendTextStep(true)}
                        className="min-h-[44px] px-3 py-2 text-xs font-extrabold bg-[#06C755] hover:bg-[#05b24c] text-white rounded-xl inline-flex items-center justify-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span>เปิดแชท LINE ส่งข้อความ</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleSendTextStep(false)}
                        className="min-h-[44px] px-3 py-2 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                        <span>คัดลอกไปวางแชทเดิม</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {sendMode === 'text_first' && (
                <div className="space-y-3">
                  {/* Step 1: Send Text / Chat First */}
                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      textSent
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-400'
                        : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-950 dark:text-white">
                        ขั้นตอนที่ 1: ส่งข้อความ / เปิดแชท LINE ก่อน
                      </span>
                      {textSent && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          ส่งข้อความแล้ว
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={lineTextOnlyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleSendTextStep(true)}
                        className="min-h-[46px] px-3 py-2 text-xs font-extrabold bg-[#06C755] hover:bg-[#05b24c] text-white rounded-xl inline-flex items-center justify-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" />
                        <span>เปิดแชท LINE ส่งข้อความ</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleSendTextStep(false)}
                        className="min-h-[46px] px-3 py-2 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                        <span>คัดลอกข้อความ</span>
                      </button>
                    </div>
                  </div>

                  {/* Step 2: Send Booking Slip Images After */}
                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      imagesSent
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-400'
                        : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-950 dark:text-white">
                        ขั้นตอนที่ 2: ส่งรูปใบจองตามเข้าแชทเดิม
                      </span>
                      {imagesSent && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          ส่งรูปแล้ว
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isSharing || attachments.length === 0}
                      onClick={handleSendImagesStep}
                      className="w-full min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-extrabold btn-gold-copper disabled:opacity-50 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>
                        {attachments.length > 0
                          ? `ส่งรูปภาพใบจอง (${attachments.length} รูป) เข้าแชท`
                          : 'กรุณาแนบรูปภาพใบจองด้านซ้ายก่อน'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                สามารถส่งรูปพร้อมข้อความในคำสั่งเดียว (เมื่ออุปกรณ์รองรับ) หรือสลับเลือกส่งรูปก่อนแล้วค่อยส่งข้อความ / ส่งข้อความเข้าแชทก่อนแล้วตามด้วยรูปใบจองได้ทันทีครับ
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* File Preview Lightbox Modal (Supports Images & PDFs) */}
      {previewLightbox && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => setPreviewLightbox(null)}
        >
          <div
            className="max-w-3xl w-full max-h-[92vh] flex flex-col bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 text-white">
              <div className="text-xs sm:text-sm font-bold truncate">
                {previewLightbox.name}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadAttachment(previewLightbox)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ดาวน์โหลด</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLightbox(null)}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 inline-flex items-center justify-center cursor-pointer"
                  aria-label="ปิดตัวอย่างไฟล์"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-3 bg-slate-950 flex items-center justify-center">
              {previewLightbox.type === 'application/pdf' ||
              previewLightbox.name.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={previewLightbox.onlineUrl || previewLightbox.previewUrl}
                  title={previewLightbox.name}
                  className="w-full h-[72vh] rounded-lg bg-white"
                />
              ) : (
                <img
                  src={previewLightbox.onlineUrl || previewLightbox.previewUrl}
                  alt={previewLightbox.name}
                  className="max-h-[75vh] w-auto object-contain rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Camera / Gallery / Files Permission Advisory Modal */}
      <DevicePermissionModal
        scope={permissionPrompt?.scope || null}
        onClose={() => setPermissionPrompt(null)}
        onProceed={() => {
          permissionPrompt?.trigger();
        }}
      />

      {/* Fallback Modal when OS/Browser doesn't send both Text & Files together */}
      {shareFallbackModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl">
            <div className="h-1 gold-copper-bar" />
            <div className="p-4 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
                    {shareFallbackModal.mode === 'shared_files_only'
                      ? 'แชร์รูปใบจองแล้ว — ขั้นตอนส่งข้อความประกอบ'
                      : 'ส่งงานเข้า LINE แบบแยกขั้นตอน'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {shareFallbackModal.mode === 'shared_files_only'
                      ? 'ระบบคัดลอกข้อความงานไฟแนนซ์ไว้ในคลิปบอร์ดแล้ว สามารถวาง (Paste) ในแชท LINE ที่เพิ่งส่งรูปได้เลย'
                      : 'อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการส่งไฟล์ภาพพร้อมข้อความในคำสั่งเดียว กรุณาส่งตาม 2 ขั้นตอนด้านล่าง'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShareFallbackModal(null)}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center cursor-pointer"
                  aria-label="ปิด"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 space-y-2">
                  <div className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                    ขั้นตอนที่ 1: ส่งข้อความงานไฟแนนซ์
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleCopyFinanceText}
                      className="min-h-[44px] px-3 py-2 text-xs font-bold bg-slate-950 text-amber-300 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      คัดลอกข้อความ
                    </button>
                    <a
                      href={lineTextOnlyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-3 py-2 text-xs font-bold bg-[#06C755] text-white rounded-xl inline-flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      เปิด LINE ส่งข้อความ
                    </a>
                  </div>
                </div>

                {attachments.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="text-xs font-extrabold text-slate-950 dark:text-white">
                      ขั้นตอนที่ 2: แนบรูปภาพใบจอง ({attachments.length} รูป)
                    </div>
                    <button
                      type="button"
                      onClick={handleShareFilesOnly}
                      className="w-full min-h-[44px] px-3 py-2 text-xs font-bold btn-gold-copper rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      ส่ง / บันทึกรูปภาพใบจองเพื่อแนบใน LINE
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShareFallbackModal(null)}
                className="w-full min-h-[44px] px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl cursor-pointer"
              >
                ปิดหน้าต่างนี้
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
