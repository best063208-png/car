import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Download,
  FileText,
  Loader2,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { DEFAULT_SETTINGS } from '../data/defaultCatalog';
import { DealerSettings, SharedQuotationSnapshot } from '../types/dealer';
import {
  exportDataUrlsAsImages,
  exportImageDataUrlsAsPdf,
} from '../utils/exportQuote';
import {
  buildBenefitsSummaryCanvasImage,
  buildQuotationCanvasPages,
} from '../utils/quotationCanvas';
import { fetchSharedQuotation } from '../utils/sharedQuoteService';
import { BenefitsSummarySheet } from './BenefitsSummarySheet';
import { QuotationSheet } from './QuotationSheet';

interface SharedQuotationCustomerViewProps {
  quoteId: string;
  onBackToApp: () => void;
}

export const SharedQuotationCustomerView: React.FC<
  SharedQuotationCustomerViewProps
> = ({ quoteId, onBackToApp }) => {
  const [snapshot, setSnapshot] = useState<SharedQuotationSnapshot | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);

    fetchSharedQuotation(quoteId)
      .then((item) => {
        if (!cancelled) {
          setSnapshot(item);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'ไม่พบข้อมูลใบเสนอราคาออนไลน์ที่ต้องการ'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [quoteId]);

  const syntheticBundle = useMemo(() => {
    if (!snapshot) return null;
    const mappedFreebies = snapshot.freebieLabels.map((label, idx) => ({
      id: `shared-freebie-${idx}`,
      label,
      defaultChecked: true,
    }));
    const settings: DealerSettings = {
      ...DEFAULT_SETTINGS,
      showroom: snapshot.showroom,
      quotationDesign: snapshot.design,
      trims: [snapshot.calc.trim],
      freebiePresets: mappedFreebies,
    };
    const state = {
      ...snapshot.state,
      selectedFreebieIds: mappedFreebies.map((f) => f.id),
    };
    return { settings, state };
  }, [snapshot]);

  const handleSavePng = async () => {
    if (!snapshot || !syntheticBundle) return;
    setIsExporting(true);
    try {
      const pages =
        snapshot.variant === 'summary'
          ? [
              await buildBenefitsSummaryCanvasImage({
                settings: syntheticBundle.settings,
                state: syntheticBundle.state,
                calc: snapshot.calc,
                format: 'png',
              }),
            ]
          : await buildQuotationCanvasPages({
              settings: syntheticBundle.settings,
              state: syntheticBundle.state,
              calc: snapshot.calc,
              format: 'png',
              detailMode: snapshot.detailMode,
              fontSizeMode: snapshot.fontSizeMode,
              autoSplitPages: snapshot.design.autoSplitPages ?? true,
            });
      await exportDataUrlsAsImages(
        pages,
        'png',
        `ใบเสนอราคา ${snapshot.calc.trim.modelName}`
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleSavePdf = async () => {
    if (!snapshot || !syntheticBundle) return;
    setIsExporting(true);
    try {
      const pages =
        snapshot.variant === 'summary'
          ? [
              await buildBenefitsSummaryCanvasImage({
                settings: syntheticBundle.settings,
                state: syntheticBundle.state,
                calc: snapshot.calc,
                format: 'png',
              }),
            ]
          : await buildQuotationCanvasPages({
              settings: syntheticBundle.settings,
              state: syntheticBundle.state,
              calc: snapshot.calc,
              format: 'png',
              detailMode: snapshot.detailMode,
              fontSizeMode: snapshot.fontSizeMode,
              autoSplitPages: snapshot.design.autoSplitPages ?? true,
            });
      const safeName = `ใบเสนอราคา_${snapshot.calc.trim.modelName}_${snapshot.calc.trim.trimName}`
        .replace(/\s+/g, '_')
        .replace(/[^\w\u0E00-\u0E7F-]/g, '');
      await exportImageDataUrlsAsPdf(
        pages.map((p) => p.dataUrl),
        safeName
      );
    } finally {
      setIsExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
          กำลังเปิดใบเสนอราคาออนไลน์...
        </p>
      </div>
    );
  }

  if (errorMessage || !snapshot || !syntheticBundle) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4 shadow-lg">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-950 dark:text-white">
              ไม่พบใบเสนอราคาออนไลน์
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              {errorMessage || 'ลิงก์นี้อาจหมดอายุหรือไม่ถูกต้อง'}
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToApp}
            className="btn-gold-copper min-h-[44px] px-4 py-2.5 text-xs font-extrabold rounded-xl inline-flex items-center justify-center gap-1.5 w-full cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            เข้าสู่ระบบคำนวณใบเสนอราคา
          </button>
        </div>
      </div>
    );
  }

  const isAnonymous = Boolean(snapshot.state.anonymousMode);
  const rawPhone = (snapshot.showroom.salesPhone || snapshot.showroom.phone || '').replace(
    /[^\d+]/g,
    ''
  );
  const lineIdClean = (snapshot.showroom.lineId || '').replace(/^@/, '').trim();
  const lineAddUrl = snapshot.showroom.lineId?.startsWith('@')
    ? `https://line.me/R/ti/p/${encodeURIComponent(snapshot.showroom.lineId)}`
    : lineIdClean
    ? `https://line.me/ti/p/~${encodeURIComponent(lineIdClean)}`
    : '';

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 pb-24">
      {/* Top Customer Header */}
      <header className="no-print sticky top-0 z-30 bg-[#070d1f] text-white border-b border-amber-400/25">
        <div className="max-w-4xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-extrabold text-amber-300 truncate">
              {snapshot.variant === 'summary'
                ? 'ข้อเสนอราคาและของแถมเบื้องต้น'
                : 'ใบเสนอราคารถยนต์ออนไลน์'}
            </div>
            <div className="text-[11px] text-slate-300 truncate">
              {snapshot.calc.trim.modelName} · {snapshot.calc.trim.trimName}
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToApp}
            className="min-h-[38px] px-3 py-1.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            กลับระบบหลัก
          </button>
        </div>
      </header>

      {/* Main Mobile-Friendly Quotation */}
      <main className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
        {snapshot.variant === 'summary' ? (
          <BenefitsSummarySheet
            settings={syntheticBundle.settings}
            state={syntheticBundle.state}
            calc={snapshot.calc}
          />
        ) : (
          <QuotationSheet
            settings={syntheticBundle.settings}
            state={syntheticBundle.state}
            calc={snapshot.calc}
            detailMode={snapshot.detailMode}
            fontSizeMode={snapshot.fontSizeMode}
          />
        )}

        {/* Quick Contact Card */}
        {!isAnonymous && (rawPhone || lineAddUrl) && (
          <div className="no-print bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-slate-950 dark:text-white">
                สอบถามเพิ่มเติมกับที่ปรึกษาการขาย
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {snapshot.showroom.salesName} · {snapshot.showroom.showroomName}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
              {rawPhone && (
                <a
                  href={`tel:${rawPhone}`}
                  className="min-h-[44px] px-4 py-2 text-xs font-bold bg-slate-950 hover:bg-slate-800 text-amber-300 rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Phone className="w-4 h-4" />
                  โทรติดต่อเซลส์
                </a>
              )}
              {lineAddUrl && (
                <a
                  href={lineAddUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2 text-xs font-bold bg-[#06C755] hover:bg-[#05b34c] text-white rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  แอด LINE
                </a>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Sticky Export Bar for Customer */}
      <div className="no-print fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-3 py-2.5">
        <div className="max-w-4xl mx-auto grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isExporting}
            onClick={handleSavePng}
            className="btn-gold-copper min-h-[46px] px-3 py-2 text-xs sm:text-sm font-extrabold disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{isExporting ? 'กำลังสร้างไฟล์...' : 'บันทึกรูป PNG'}</span>
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={handleSavePdf}
            className="btn-midnight min-h-[46px] px-3 py-2 text-xs sm:text-sm font-bold disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-amber-300 shrink-0" />
            <span>ดาวน์โหลด PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
