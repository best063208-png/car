import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Link2,
  Loader2,
  MessageCircle,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import {
  CalculatedQuote,
  DealerSettings,
  QuotationDetailMode,
  QuotationFontSizeMode,
  QuoteState,
} from '../types/dealer';
import { ExportImageFormat } from '../utils/exportQuote';
import {
  buildBenefitsSummaryCanvasImage,
  buildQuotationCanvasPages,
  QuotationCanvasResult,
} from '../utils/quotationCanvas';
import { QuotationExportVariant } from './QuotationPreviewView';

type DevicePreviewFrame = 'line' | 'iphone' | 'android';

interface MobileQuotationPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: DealerSettings;
  state: QuoteState;
  calc: CalculatedQuote;
  variant: QuotationExportVariant;
  detailMode: QuotationDetailMode;
  fontSizeMode: QuotationFontSizeMode;
  autoSplitPages: boolean;
  imageFormat: ExportImageFormat;
  lineText: string;
  onlineShareUrl?: string;
  isCreatingLink?: boolean;
  isExporting?: boolean;
  onChangeDetailMode: (mode: QuotationDetailMode) => void;
  onChangeFontSizeMode: (mode: QuotationFontSizeMode) => void;
  onChangeAutoSplitPages: (autoSplit: boolean) => void;
  onCreateOnlineLink: () => void;
  onCopyOnlineLink: () => void;
  onShareToLine: () => void;
  onExportImage: (format: ExportImageFormat) => void;
  onExportPdf: () => void;
}

const DETAIL_MODE_OPTIONS: { value: QuotationDetailMode; label: string }[] = [
  { value: 'compact', label: 'กระชับ (Compact)' },
  { value: 'standard', label: 'มาตรฐาน (Standard)' },
  { value: 'full', label: 'ละเอียด (Full)' },
];

const FONT_SIZE_OPTIONS: { value: QuotationFontSizeMode; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'medium', label: 'กลาง' },
  { value: 'large', label: 'ใหญ่ (แนะนำ)' },
  { value: 'xlarge', label: 'ใหญ่มาก' },
];

export const MobileQuotationPreviewModal: React.FC<
  MobileQuotationPreviewModalProps
> = ({
  isOpen,
  onClose,
  settings,
  state,
  calc,
  variant,
  detailMode,
  fontSizeMode,
  autoSplitPages,
  imageFormat,
  lineText,
  onlineShareUrl,
  isCreatingLink = false,
  isExporting = false,
  onChangeDetailMode,
  onChangeFontSizeMode,
  onChangeAutoSplitPages,
  onCreateOnlineLink,
  onCopyOnlineLink,
  onShareToLine,
  onExportImage,
  onExportPdf,
}) => {
  const [deviceFrame, setDeviceFrame] = useState<DevicePreviewFrame>('line');
  const [pages, setPages] = useState<QuotationCanvasResult[]>([]);
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [isRendering, setIsRendering] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsRendering(true);

    const renderPages = async () => {
      try {
        const resultPages =
          variant === 'summary'
            ? [
                await buildBenefitsSummaryCanvasImage({
                  settings,
                  state,
                  calc,
                  format: imageFormat,
                }),
              ]
            : await buildQuotationCanvasPages({
                settings,
                state,
                calc,
                format: imageFormat,
                detailMode,
                fontSizeMode,
                autoSplitPages,
              });
        if (!cancelled) {
          setPages(resultPages);
          setActivePageIdx(0);
        }
      } catch {
        if (!cancelled) {
          setPages([]);
        }
      } finally {
        if (!cancelled) {
          setIsRendering(false);
        }
      }
    };

    void renderPages();
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    settings,
    state,
    calc,
    variant,
    detailMode,
    fontSizeMode,
    autoSplitPages,
    imageFormat,
  ]);

  if (!isOpen) return null;

  const activePage = pages[activePageIdx] || pages[0] || null;
  const frameWidthClass =
    deviceFrame === 'android' ? 'max-w-[360px]' : 'max-w-[390px]';
  const configuredFont = settings.quotationDesign?.fontFamily || 'Noto Sans Thai';

  const handleCopyLinkClick = () => {
    onCopyOnlineLink();
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ตัวอย่างก่อนส่งบนมือถือและ LINE"
      className="no-print fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-4xl max-h-[94vh] flex flex-col bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="h-1 gold-copper-bar shrink-0" />

        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white inline-flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white truncate">
                ตัวอย่างก่อนส่ง (Mobile &amp; LINE Preview)
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                จำลองภาพจริงความกว้าง 1080px ฟอนต์ {configuredFont}
                {activePage
                  ? ` · ${activePage.width} × ${activePage.height} px`
                  : ''}
                {pages.length > 1 ? ` · แบ่งอัตโนมัติ ${pages.length} หน้า` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="ปิดตัวอย่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Workspace */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-50 dark:bg-slate-950/70">
          {/* Quick Mode & Device Toolbar */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 space-y-3">
            {/* Device Frame Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 gap-1 overflow-x-auto max-w-full">
                {[
                  { id: 'line' as const, label: 'จำลองแชท LINE' },
                  { id: 'iphone' as const, label: 'iPhone (390px)' },
                  { id: 'android' as const, label: 'Android (360px)' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDeviceFrame(tab.id)}
                    className={`min-h-[36px] px-3 py-1 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                      deviceFrame === tab.id
                        ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {variant === 'full' && (
                <button
                  type="button"
                  onClick={() => onChangeAutoSplitPages(!autoSplitPages)}
                  className={`min-h-[36px] px-3 py-1 text-xs font-bold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    autoSplitPages
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {autoSplitPages
                    ? 'แบ่งหน้าอัตโนมัติ: เปิด'
                    : 'ภาพเดียวยาว: เปิด'}
                </button>
              )}
            </div>

            {variant === 'full' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    ระดับรายละเอียดข้อมูล (Detail Mode)
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DETAIL_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChangeDetailMode(opt.value)}
                        className={`min-h-[38px] px-2 py-1 text-[11px] font-bold rounded-lg border whitespace-nowrap cursor-pointer transition-all ${
                          detailMode === opt.value
                            ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 border-amber-400/70'
                            : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    ขนาดตัวอักษรในภาพ (Font Size)
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {FONT_SIZE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChangeFontSizeMode(opt.value)}
                        className={`min-h-[38px] px-2 py-1 text-[11px] font-bold rounded-lg border whitespace-nowrap cursor-pointer transition-all ${
                          fontSizeMode === opt.value
                            ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 border-amber-400/70'
                            : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Multi-page tabs if > 1 page */}
            {pages.length > 1 && deviceFrame !== 'line' && (
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 overflow-x-auto">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300 shrink-0">
                  เลือกดูหน้า:
                </span>
                {pages.map((p, idx) => (
                  <button
                    key={p.pageNumber}
                    type="button"
                    onClick={() => setActivePageIdx(idx)}
                    className={`min-h-[36px] px-3 py-1 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                      activePageIdx === idx
                        ? 'btn-gold-copper'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    หน้า {p.pageNumber} / {p.totalPages} ({p.pageLabel})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Frame Viewport */}
          <div className="flex justify-center">
            <div
              className={`w-full ${frameWidthClass} rounded-[28px] border-[6px] border-slate-900 dark:border-slate-700 shadow-xl overflow-hidden bg-white dark:bg-slate-900`}
            >
              {/* Simulated Mobile Status Bar */}
              <div
                className={`px-4 py-2 text-[11px] font-bold flex items-center justify-between ${
                  deviceFrame === 'line'
                    ? 'bg-[#2C3E50] text-white'
                    : 'bg-slate-950 text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  {deviceFrame === 'line' ? (
                    <>
                      <MessageCircle className="w-3.5 h-3.5 text-[#06C755]" />
                      ลูกค้า (แชท LINE)
                    </>
                  ) : deviceFrame === 'iphone' ? (
                    'iPhone · 390px'
                  ) : (
                    'Android · 360px'
                  )}
                </span>
                <span className="tabular-nums opacity-80">
                  {isRendering
                    ? 'กำลังสร้างภาพ...'
                    : activePage
                    ? `${activePage.width}×${activePage.height}`
                    : ''}
                </span>
              </div>

              {/* Screen Content */}
              {isRendering ? (
                <div className="min-h-[380px] flex flex-col items-center justify-center gap-2.5 p-6 bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-300">
                  <Loader2 className="w-7 h-7 animate-spin text-amber-500" />
                  <div className="text-xs font-bold">
                    กำลังเรนเดอร์ภาพความคมชัดสูง 1080px...
                  </div>
                </div>
              ) : pages.length === 0 ? (
                <div className="min-h-[300px] flex items-center justify-center p-6 text-xs text-rose-600">
                  ไม่สามารถสร้างตัวอย่างภาพได้ กรุณาลองใหม่อีกครั้ง
                </div>
              ) : deviceFrame === 'line' ? (
                /* Simulated LINE Chat Bubble View */
                <div className="bg-[#7494C0] p-3 space-y-2.5 max-h-[540px] overflow-y-auto">
                  {pages.map((p) => (
                    <div key={p.pageNumber} className="flex flex-col items-end gap-1">
                      <div className="max-w-[88%] rounded-2xl overflow-hidden bg-white shadow-md border border-black/10">
                        <img
                          src={p.dataUrl}
                          alt={`ใบเสนอราคา หน้า ${p.pageNumber}`}
                          className="w-full h-auto block"
                        />
                      </div>
                      <span className="text-[10px] text-white/90 px-1">
                        {pages.length > 1
                          ? `หน้า ${p.pageNumber}/${p.totalPages} · `
                          : ''}
                        อ่านแล้ว
                      </span>
                    </div>
                  ))}

                  {/* Accompanying LINE Text Message Bubble */}
                  <div className="flex flex-col items-end gap-1">
                    <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-[#8DE055] text-slate-950 px-3.5 py-2.5 text-[11px] leading-relaxed whitespace-pre-wrap shadow-sm font-sans">
                      {lineText}
                    </div>
                    <span className="text-[10px] text-white/90 px-1">
                      ส่งพร้อมข้อความสรุป
                    </span>
                  </div>
                </div>
              ) : (
                /* Direct Photo Gallery Viewer on iPhone / Android */
                <div className="bg-slate-950 p-2 max-h-[540px] overflow-y-auto">
                  {activePage && (
                    <img
                      src={activePage.dataUrl}
                      alt={activePage.filename}
                      className="w-full h-auto rounded-lg bg-white"
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Online Link Quick Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                ลิงก์ใบเสนอราคาออนไลน์ (เปิดดูบนมือถือลูกค้าได้ทันที)
              </div>
              {onlineShareUrl ? (
                <div className="mt-1 text-[11px] font-mono-num text-sky-700 dark:text-sky-300 truncate">
                  {onlineShareUrl}
                </div>
              ) : (
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  กดสร้างลิงก์เพื่อแนบไปกับแชท LINE ให้ลูกค้าเปิดอ่านบนเว็บได้โดยไม่ลดความคมชัด
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onlineShareUrl ? (
                <button
                  type="button"
                  onClick={handleCopyLinkClick}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedLink ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกลิงก์'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isCreatingLink}
                  onClick={onCreateOnlineLink}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-bold bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {isCreatingLink ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  {isCreatingLink ? 'กำลังสร้างลิงก์...' : 'สร้างลิงก์ออนไลน์'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Thumb-Zone Actions */}
        <div className="px-4 py-3 sm:px-6 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 shrink-0">
          <button
            type="button"
            disabled={isExporting || isRendering}
            onClick={onShareToLine}
            title="ส่งเฉพาะรูปภาพเข้า LINE (ไม่มีข้อความ)"
            className="min-h-[46px] px-3 py-2 text-xs sm:text-sm font-extrabold bg-[#06C755] hover:bg-[#05b34c] disabled:opacity-60 text-white rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shadow-sm"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>ส่งเฉพาะรูป LINE</span>
          </button>

          <button
            type="button"
            disabled={isExporting || isRendering}
            onClick={() => onExportImage(imageFormat)}
            className="btn-gold-copper min-h-[46px] px-3 py-2 text-xs sm:text-sm font-extrabold disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>บันทึก {imageFormat.toUpperCase()}</span>
          </button>

          <button
            type="button"
            disabled={isExporting || isRendering}
            onClick={onExportPdf}
            className="btn-midnight min-h-[46px] px-3 py-2 text-xs sm:text-sm font-bold disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer border border-transparent dark:border-slate-700"
          >
            <FileText className="w-4 h-4 text-amber-300 shrink-0" />
            <span>บันทึก PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
