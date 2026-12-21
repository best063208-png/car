import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  RotateCcw,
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
  buildSalesBrochureMessage,
  getDefaultFollowUpInvite,
  matchBrochureIdsForModel,
  OFFICIAL_BROCHURES,
  SALES_MESSAGE_TEMPLATES,
  SalesPoliteEnding,
  SalesTemplateId,
} from '../data/brochures';
import { BrochureAsset, DealerSettings, QuoteSession } from '../types/dealer';
import {
  exportDataUrlAsImage,
  exportImageDataUrlAsPdf,
  shareFinanceFilesOnly,
  shareFinanceSubmissionToLine,
} from '../utils/exportQuote';
import {
  buildBenefitsSummaryCanvasImage,
  buildQuotationCanvasImage,
} from '../utils/quotationCanvas';
import { calculateQuote, formatTHB, getLineShareUrl } from '../utils/finance';
import {
  deleteOnlineUpload,
  fetchOnlineUploads,
  uploadFileOnline,
} from '../utils/uploadService';
import { BenefitsSummarySheet } from './BenefitsSummarySheet';
import { QuotationSheet } from './QuotationSheet';

const POLITE_ENDING_STORAGE_KEY = 'jin_motor_sales_polite_ending_v1';
const CUSTOM_INVITE_STORAGE_KEY = 'jin_motor_sales_custom_invite_v1';
const INCLUDE_DISCOUNT_STORAGE_KEY = 'jin_motor_brochure_include_discount_v1';

interface BrochureShareViewProps {
  settings: DealerSettings;
  quoteSessions: QuoteSession[];
  activeQuoteId: string;
  onSelectQuoteSession: (sessionId: string) => void;
  onNotify: (message: string) => void;
}

export const BrochureShareView: React.FC<BrochureShareViewProps> = ({
  settings,
  quoteSessions,
  activeQuoteId,
  onSelectQuoteSession,
  onNotify,
}) => {
  const sortedSessions = useMemo(() => {
    return [...quoteSessions].sort((a, b) => {
      const tA = Math.max(
        Date.parse(a.updatedAt || '') || 0,
        Date.parse(a.createdAt || '') || 0
      );
      const tB = Math.max(
        Date.parse(b.updatedAt || '') || 0,
        Date.parse(b.createdAt || '') || 0
      );
      return tB - tA;
    });
  }, [quoteSessions]);

  const selectedSession = useMemo(() => {
    return (
      sortedSessions.find((s) => s.id === activeQuoteId) || sortedSessions[0]
    );
  }, [sortedSessions, activeQuoteId]);

  const calc = useMemo(
    () => calculateQuote(settings, selectedSession.state),
    [settings, selectedSession.state]
  );

  const [localCustomBrochures, setLocalCustomBrochures] = useState<
    BrochureAsset[]
  >([]);
  const [selectedBrochureIds, setSelectedBrochureIds] = useState<string[]>(() =>
    matchBrochureIdsForModel(calc.trim.modelId)
  );
  const [includeQuotationImageInShare, setIncludeQuotationImageInShare] =
    useState(true);
  const [attachedQuoteVariant, setAttachedQuoteVariant] = useState<
    'full' | 'summary'
  >('full');
  const [templateId, setTemplateId] = useState<SalesTemplateId>('intro_promo');
  const [politeEnding, setPoliteEnding] = useState<SalesPoliteEnding>(() => {
    try {
      const saved = localStorage.getItem(POLITE_ENDING_STORAGE_KEY);
      if (saved === 'ka' || saved === 'krub' || saved === 'neutral') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'neutral';
  });
  const [customFollowUpInvite, setCustomFollowUpInvite] = useState<string>(
    () => {
      try {
        return localStorage.getItem(CUSTOM_INVITE_STORAGE_KEY) || '';
      } catch {
        return '';
      }
    }
  );
  const [includeVehicleDiscountInMessage, setIncludeVehicleDiscountInMessage] =
    useState<boolean>(() => {
      try {
        const saved = localStorage.getItem(INCLUDE_DISCOUNT_STORAGE_KEY);
        if (saved === 'false') return false;
      } catch {
        // Ignore storage errors
      }
      return true;
    });
  const [customMessage, setCustomMessage] = useState<string>('');
  const [isMessageEdited, setIsMessageEdited] = useState(false);
  const [showFullQuoteSheet, setShowFullQuoteSheet] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    title: string;
    url: string;
    mimeType?: string;
  } | null>(null);
  const [permissionPrompt, setPermissionPrompt] = useState<{
    scope: DevicePermissionScope;
    trigger: () => void;
  } | null>(null);
  const [isSharingLine, setIsSharingLine] = useState(false);
  const [isExportingQuote, setIsExportingQuote] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [showQuoteDetailsSection, setShowQuoteDetailsSection] = useState(false);
  const [showComposerOptions, setShowComposerOptions] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    fetchOnlineUploads({ category: 'brochure' }).then((records) => {
      if (!active || records.length === 0) return;
      setLocalCustomBrochures((prev) => {
        const existingFilenames = new Set(
          prev.map((b) => b.onlineFilename).filter(Boolean)
        );
        const restored: BrochureAsset[] = records
          .filter((r) => !existingFilenames.has(r.filename))
          .map((r) => ({
            id: r.id,
            title: r.originalName.replace(/\.[^.]+$/, '') || 'โบรชัวร์ออนไลน์',
            modelTag: calc.trim.modelName,
            imageUrl: r.url,
            highlights:
              r.mimeType === 'application/pdf'
                ? 'เอกสาร PDF โบรชัวร์ที่อัปโหลดออนไลน์'
                : 'รูปโบรชัวร์ที่อัปโหลดออนไลน์',
            matchedModelIds: [],
            isCustom: true,
            mimeType: r.mimeType,
            onlineFilename: r.filename,
            uploadStatus: 'uploaded',
            uploadProgress: 100,
          }));
        return restored.length > 0 ? [...restored, ...prev] : prev;
      });
    });
    return () => {
      active = false;
    };
  }, [calc.trim.modelName]);

  useEffect(() => {
    try {
      localStorage.setItem(POLITE_ENDING_STORAGE_KEY, politeEnding);
    } catch {
      // Ignore storage errors
    }
  }, [politeEnding]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_INVITE_STORAGE_KEY, customFollowUpInvite);
    } catch {
      // Ignore storage errors
    }
  }, [customFollowUpInvite]);

  useEffect(() => {
    try {
      localStorage.setItem(
        INCLUDE_DISCOUNT_STORAGE_KEY,
        String(includeVehicleDiscountInMessage)
      );
    } catch {
      // Ignore storage errors
    }
  }, [includeVehicleDiscountInMessage]);

  useEffect(() => {
    return () => {
      localCustomBrochures.forEach((b) => {
        if (b.imageUrl.startsWith('blob:')) {
          URL.revokeObjectURL(b.imageUrl);
        }
      });
    };
  }, [localCustomBrochures]);

  // Sync auto-matched brochures when changing quote session
  useEffect(() => {
    setSelectedBrochureIds(matchBrochureIdsForModel(calc.trim.modelId));
    setIsMessageEdited(false);
  }, [selectedSession.id, calc.trim.modelId]);

  const allBrochures: BrochureAsset[] = useMemo(() => {
    return [...OFFICIAL_BROCHURES, ...localCustomBrochures];
  }, [localCustomBrochures]);

  const selectedBrochures = useMemo(() => {
    return allBrochures.filter((b) => selectedBrochureIds.includes(b.id));
  }, [allBrochures, selectedBrochureIds]);

  const generatedMessage = useMemo(() => {
    return buildSalesBrochureMessage({
      templateId,
      settings,
      state: selectedSession.state,
      calc,
      politeEnding,
      customFollowUpInvite,
      includeVehicleDiscount: includeVehicleDiscountInMessage,
    });
  }, [
    templateId,
    settings,
    selectedSession.state,
    calc,
    politeEnding,
    customFollowUpInvite,
    includeVehicleDiscountInMessage,
  ]);

  useEffect(() => {
    if (!isMessageEdited) {
      setCustomMessage(generatedMessage);
    }
  }, [generatedMessage, isMessageEdited]);

  const toggleBrochureSelection = (id: string) => {
    setSelectedBrochureIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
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

  const handleAddLocalBrochure = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const added: BrochureAsset[] = files.map((file, idx) => {
      const isPdf =
        file.type === 'application/pdf' ||
        file.name.toLowerCase().endsWith('.pdf');
      return {
        id: `local-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        title: file.name.replace(/\.[^.]+$/, '') || 'โบรชัวร์เพิ่มเติม',
        modelTag: calc.trim.modelName,
        imageUrl: URL.createObjectURL(file),
        highlights: isPdf
          ? 'เอกสาร PDF ที่อัปโหลดจากอุปกรณ์'
          : 'รูปโบรชัวร์ที่อัปโหลดจากอุปกรณ์',
        matchedModelIds: [],
        isCustom: true,
        mimeType: file.type || (isPdf ? 'application/pdf' : 'image/jpeg'),
        uploadStatus: 'uploading',
        uploadProgress: 10,
      };
    });

    setLocalCustomBrochures((prev) => [...added, ...prev]);
    setSelectedBrochureIds((prev) => [...prev, ...added.map((a) => a.id)]);
    onNotify(`เพิ่มโบรชัวร์ ${files.length} รายการ และกำลังอัปโหลดออนไลน์`);

    added.forEach((entry, idx) => {
      const file = files[idx];
      void uploadFileOnline({
        file,
        category: 'brochure',
        quoteId: selectedSession.id,
        onProgress: (pct) => {
          setLocalCustomBrochures((prev) =>
            prev.map((b) =>
              b.id === entry.id ? { ...b, uploadProgress: pct } : b
            )
          );
        },
      })
        .then((rec) => {
          setLocalCustomBrochures((prev) =>
            prev.map((b) => {
              if (b.id !== entry.id) return b;
              if (b.imageUrl.startsWith('blob:')) {
                URL.revokeObjectURL(b.imageUrl);
              }
              return {
                ...b,
                imageUrl: rec.url,
                onlineFilename: rec.filename,
                uploadStatus: 'uploaded',
                uploadProgress: 100,
              };
            })
          );
        })
        .catch(() => {
          setLocalCustomBrochures((prev) =>
            prev.map((b) =>
              b.id === entry.id ? { ...b, uploadStatus: 'error' } : b
            )
          );
        });
    });
  };

  const handleRemoveCustomBrochure = (item: BrochureAsset) => {
    if (item.onlineFilename) {
      void deleteOnlineUpload(item.onlineFilename);
    }
    if (item.imageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(item.imageUrl);
    }
    setLocalCustomBrochures((prev) => prev.filter((b) => b.id !== item.id));
    setSelectedBrochureIds((prev) => prev.filter((id) => id !== item.id));
    onNotify('นำไฟล์โบรชัวร์ออกเรียบร้อยแล้ว');
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(customMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2000);
      onNotify('คัดลอกข้อความสำหรับส่ง LINE เรียบร้อยแล้ว');
    } catch {
      onNotify('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาลองอีกครั้ง');
    }
  };

  const buildBrochureImageFiles = async (
    brochures: BrochureAsset[]
  ): Promise<File[]> => {
    const files: File[] = [];
    for (let i = 0; i < brochures.length; i++) {
      const brochure = brochures[i];
      try {
        const res = await fetch(brochure.imageUrl);
        const blob = await res.blob();
        const ext =
          blob.type === 'application/pdf'
            ? 'pdf'
            : blob.type.includes('png')
            ? 'png'
            : blob.type.includes('webp')
            ? 'webp'
            : 'jpg';
        const safeTag = brochure.modelTag
          .replace(/\s+/g, '_')
          .replace(/[^\w\u0E00-\u0E7F-]/g, '');
        files.push(
          new File([blob], `โบรชัวร์_${safeTag || i + 1}_${i + 1}.${ext}`, {
            type: blob.type || brochure.mimeType || 'image/jpeg',
          })
        );
      } catch {
        // Skip failed fetch gracefully
      }
    }
    return files;
  };

  const buildQuotationImageFile = async (): Promise<File | null> => {
    try {
      const params = {
        settings,
        state: selectedSession.state,
        calc,
        format: 'png' as const,
      };
      const rendered =
        attachedQuoteVariant === 'summary'
          ? await buildBenefitsSummaryCanvasImage(params)
          : await buildQuotationCanvasImage(params);
      return new File([rendered.blob], rendered.filename, {
        type: rendered.mimeType,
      });
    } catch {
      return null;
    }
  };

  const handleShareImagesAndText = async () => {
    if (selectedBrochures.length === 0 && !includeQuotationImageInShare) {
      onNotify('กรุณาเลือกรูปโบรชัวร์หรือติ๊กแนบใบเสนอราคาอย่างน้อย 1 รูป');
      return;
    }
    setIsSharingLine(true);
    try {
      const files = await buildBrochureImageFiles(selectedBrochures);

      if (includeQuotationImageInShare) {
        const quoteFile = await buildQuotationImageFile();
        if (quoteFile) files.push(quoteFile);
      }

      const result = await shareFinanceSubmissionToLine(
        files,
        customMessage,
        `โบรชัวร์และใบเสนอราคา ${calc.trim.modelName}`
      );
      if (result === 'shared_with_files' || result === 'shared_text_only') {
        onNotify('เปิดหน้าต่างแชร์รูปโบรชัวร์พร้อมข้อความเข้า LINE แล้ว');
      } else if (result === 'shared_files_only') {
        await navigator.clipboard.writeText(customMessage).catch(() => {});
        onNotify(
          'เปิดแชร์รูปภาพแล้ว และคัดลอกข้อความไว้ในคลิปบอร์ดให้วางต่อในแชท LINE ได้ทันที'
        );
      } else if (result === 'permission_denied') {
        onNotify(
          'เบราว์เซอร์จำกัดสิทธิ์การแชร์ กรุณากดดาวน์โหลดรูปโบรชัวร์แล้วส่งเข้า LINE'
        );
      } else {
        await navigator.clipboard.writeText(customMessage).catch(() => {});
        if (files.length > 0) {
          await shareFinanceFilesOnly(
            files,
            `โบรชัวร์ ${calc.trim.modelName}`
          );
        }
        window.open(
          getLineShareUrl(customMessage),
          '_blank',
          'noopener,noreferrer'
        );
        onNotify(
          files.length > 0
            ? `บันทึกรูปภาพ ${files.length} รูป คัดลอกข้อความ และเปิดหน้าต่าง LINE แล้ว`
            : 'คัดลอกข้อความและเปิดหน้าต่างส่งเข้า LINE แล้ว'
        );
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('ไม่สามารถแชร์อัตโนมัติได้ กรุณาใช้ปุ่มคัดลอกหรือดาวน์โหลดรูป');
      }
    } finally {
      setIsSharingLine(false);
    }
  };

  const handleShareImagesOnly = async () => {
    if (selectedBrochures.length === 0 && !includeQuotationImageInShare) {
      onNotify('กรุณาเลือกรูปโบรชัวร์อย่างน้อย 1 รูป');
      return;
    }
    setIsSharingLine(true);
    try {
      const files = await buildBrochureImageFiles(selectedBrochures);
      if (includeQuotationImageInShare) {
        const quoteFile = await buildQuotationImageFile();
        if (quoteFile) files.push(quoteFile);
      }
      if (files.length === 0) {
        onNotify('ไม่สามารถเตรียมไฟล์รูปโบรชัวร์ได้');
        return;
      }
      const res = await shareFinanceFilesOnly(
        files,
        `รูปโบรชัวร์ ${calc.trim.modelName}`
      );
      if (res === 'shared') {
        onNotify('เปิดหน้าต่างส่งรูปโบรชัวร์เข้า LINE เรียบร้อยแล้ว');
      } else if (res === 'permission_denied') {
        onNotify('เบราว์เซอร์จำกัดสิทธิ์การแชร์ กรุณากดดาวน์โหลดรูปแทน');
      } else {
        onNotify(
          `บันทึกรูปภาพ ${files.length} รูปแล้ว สามารถแนบส่งเป็นรูปในแชท LINE ได้ทันที`
        );
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('ไม่สามารถส่งรูปอัตโนมัติได้ กรุณากดดาวน์โหลดรูป');
      }
    } finally {
      setIsSharingLine(false);
    }
  };

  const handleShareSingleBrochureToLine = async (item: BrochureAsset) => {
    setIsSharingLine(true);
    try {
      const files = await buildBrochureImageFiles([item]);
      if (files.length === 0) {
        onNotify('ไม่สามารถเตรียมไฟล์รูปโบรชัวร์ได้');
        return;
      }
      const res = await shareFinanceFilesOnly(files, item.title);
      if (res === 'shared') {
        onNotify(`เปิดหน้าต่างส่งรูป ${item.modelTag} เข้า LINE แล้ว`);
      } else if (res === 'permission_denied') {
        onNotify('เบราว์เซอร์จำกัดสิทธิ์การแชร์ กรุณากดดาวน์โหลดรูปแทน');
      } else {
        onNotify(
          `บันทึกรูปโบรชัวร์ ${item.modelTag} แล้ว สามารถส่งในแชท LINE ได้ทันที`
        );
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('ไม่สามารถส่งรูปโบรชัวร์ได้ กรุณากดดาวน์โหลดรูป');
      }
    } finally {
      setIsSharingLine(false);
    }
  };

  const handleDownloadBrochureImage = async (item: BrochureAsset) => {
    try {
      const res = await fetch(item.imageUrl);
      const blob = await res.blob();
      const ext =
        blob.type === 'application/pdf'
          ? 'pdf'
          : blob.type.includes('png')
          ? 'png'
          : blob.type.includes('webp')
          ? 'webp'
          : 'jpg';
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${item.modelTag.replace(/\s+/g, '_')}_brochure.${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify(`ดาวน์โหลดโบรชัวร์ ${item.title} เรียบร้อยแล้ว`);
    } catch {
      onNotify('ไม่สามารถดาวน์โหลดรูปโบรชัวร์ได้');
    }
  };

  const handleExportQuotePng = async () => {
    setIsExportingQuote(true);
    try {
      const params = {
        settings,
        state: selectedSession.state,
        calc,
        format: 'png' as const,
      };
      const rendered =
        attachedQuoteVariant === 'summary'
          ? await buildBenefitsSummaryCanvasImage(params)
          : await buildQuotationCanvasImage(params);
      await exportDataUrlAsImage(
        rendered.dataUrl,
        rendered.filename,
        'png',
        `${
          attachedQuoteVariant === 'summary' ? 'สรุปราคาและของแถม' : 'ใบเสนอราคา'
        } ${calc.trim.modelName}`
      );
      onNotify(
        attachedQuoteVariant === 'summary'
          ? 'สร้างและดาวน์โหลดรูปภาพสรุปราคา & ของแถมเรียบร้อยแล้ว'
          : 'สร้างและดาวน์โหลดรูปภาพใบเสนอราคาเรียบร้อยแล้ว'
      );
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify('ไม่สามารถสร้างรูปภาพใบเสนอราคาได้');
      }
    } finally {
      setIsExportingQuote(false);
    }
  };

  const handleExportQuotePdf = async () => {
    setIsExportingQuote(true);
    try {
      const params = {
        settings,
        state: selectedSession.state,
        calc,
        format: 'png' as const,
      };
      const rendered =
        attachedQuoteVariant === 'summary'
          ? await buildBenefitsSummaryCanvasImage(params)
          : await buildQuotationCanvasImage(params);
      const prefix =
        attachedQuoteVariant === 'summary' ? 'สรุปราคาและของแถม' : 'ใบเสนอราคา';
      const baseFilename = `${prefix}_${calc.trim.modelName}_${calc.trim.trimName}`
        .replace(/\s+/g, '_')
        .replace(/[^\w\u0E00-\u0E7F-]/g, '');
      await exportImageDataUrlAsPdf(rendered.dataUrl, baseFilename);
      onNotify('ดาวน์โหลดเอกสารเป็น PDF เรียบร้อยแล้ว');
    } catch {
      onNotify('ไม่สามารถสร้างไฟล์ PDF ได้');
    } finally {
      setIsExportingQuote(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner + Quote Selector */}
      <section className="card-premium rounded-2xl overflow-hidden">
        <div className="h-1 gold-copper-bar" />
        <div className="p-4 sm:p-6 space-y-4">
          <div>
            <div className="text-xs font-bold text-amber-700 dark:text-amber-400">
              ส่งใบโบรชัวร์พร้อมใบเสนอราคา
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold text-slate-950 dark:text-white mt-0.5">
              ส่งใบโบรชัวร์ พร้อมรายละเอียดราคา โปรโมชั่น และเงื่อนไขต่าง ๆ
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
              เลือกรูปโบรชัวร์คู่กับใบเสนอราคาที่คำนวณไว้ ดาวน์โหลดรูปหรือไฟล์ PDF และส่งข้อความแนะนำรถให้ลูกค้าทาง LINE ได้ทันที
            </p>
          </div>

          {/* Step 1: Select Quotation */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              1. เลือกใบเสนอราคาที่ต้องการแนบส่งพร้อมโบรชัวร์
            </label>
            <select
              value={selectedSession.id}
              onChange={(e) => onSelectQuoteSession(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 text-sm font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              {sortedSessions.map((item, idx) => {
                const c = calculateQuote(settings, item.state);
                const customerText = item.state.customerName.trim()
                  ? `คุณ${item.state.customerName.trim()}`
                  : 'ไม่ระบุชื่อลูกค้า';
                const payText = c.isCashPurchase
                  ? `ซื้อสด ${formatTHB(c.netCarPrice)} ฿`
                  : `ดาวน์ ${formatTHB(c.downPaymentGross)} ฿ · ผ่อน ${formatTHB(
                      c.monthlyInstallment
                    )} ฿/ด.`;
                return (
                  <option key={item.id} value={item.id}>
                    {idx === 0 ? '[ล่าสุด] ' : ''}
                    {c.trim.modelName} {c.trim.trimName} — {customerText} ({payText})
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Brochure Gallery + Quotation Details */}
        <div className="lg:col-span-7 space-y-6">
          {/* 2. Brochure Picker */}
          <section className="card-premium rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs font-bold text-amber-700 dark:text-amber-400">
                  2. คลังรูปภาพโบรชัวร์รถยนต์ (เลือกได้ {selectedBrochureIds.length} รูป)
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  เลือกรูปโบรชัวร์รุ่นรถที่ต้องการส่งให้ลูกค้า หรือเพิ่มรูปภาพโปรโมชั่นจากเครื่อง
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerWithPermission('camera', () =>
                      cameraInputRef.current?.click()
                    )
                  }
                  className="min-h-[44px] px-3.5 py-2 text-xs font-bold btn-gold-copper rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>ถ่ายภาพ</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerWithPermission('files', () =>
                      uploadInputRef.current?.click()
                    )
                  }
                  className="min-h-[44px] px-3.5 py-2 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>เพิ่มเติม (รูป / PDF)</span>
                </button>
              </div>
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                multiple
                onChange={handleAddLocalBrochure}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleAddLocalBrochure}
                className="hidden"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
              {allBrochures.map((item) => {
                const isSelected = selectedBrochureIds.includes(item.id);
                const isAutoMatch = item.matchedModelIds.includes(
                  calc.trim.modelId
                );
                const isPdf =
                  item.mimeType === 'application/pdf' ||
                  item.imageUrl.toLowerCase().endsWith('.pdf');

                return (
                  <div
                    key={item.id}
                    className={`liquid-swell-card h-full rounded-2xl border overflow-hidden flex flex-col ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-500/10 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60'
                    }`}
                  >
                    <div className="relative bg-slate-200 dark:bg-slate-950 aspect-[3/4] overflow-hidden flex items-center justify-center">
                      {isPdf ? (
                        <div className="flex flex-col items-center justify-center gap-2 p-6 text-center">
                          <FileText className="w-12 h-12 text-rose-500" />
                          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                            เอกสาร PDF โบรชัวร์
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            กดขยายดู หรือส่งเข้า LINE ได้ทันที
                          </span>
                        </div>
                      ) : (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      )}
                      {item.uploadStatus === 'uploading' && (
                        <div className="absolute top-2.5 left-2.5 right-2.5 px-2.5 py-1.5 rounded-lg bg-slate-950/85 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1.5">
                          <UploadCloud className="w-3.5 h-3.5 animate-pulse" />
                          <span>อัปโหลด {item.uploadProgress ?? 0}%</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxImage({
                            title: item.title,
                            url: item.imageUrl,
                            mimeType: item.mimeType,
                          })
                        }
                        className="absolute bottom-2.5 right-2.5 min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-950 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        ขยายดู
                      </button>
                    </div>

                    <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs sm:text-sm font-extrabold text-slate-950 dark:text-white">
                            {item.title}
                          </div>
                          {isAutoMatch && (
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                              ตรงกับรุ่นที่เลือก
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          {item.highlights}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => toggleBrochureSelection(item.id)}
                          className={`flex-1 min-h-[40px] px-2.5 py-1.5 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                            isSelected
                              ? 'btn-gold-copper'
                              : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          <span>{isSelected ? 'เลือกแนบแล้ว' : 'เลือกแนบส่ง'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isSharingLine}
                          onClick={() => handleShareSingleBrochureToLine(item)}
                          className="min-h-[40px] px-2.5 py-1.5 text-[11px] font-bold bg-[#06C755] hover:bg-[#05b24c] disabled:opacity-60 text-white rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 transition-colors"
                          title="ส่งรูปโบรชัวร์นี้เข้า LINE"
                        >
                          <Share2 className="w-3.5 h-3.5 shrink-0" />
                          <span>ส่งเข้า LINE</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownloadBrochureImage(item)}
                          className="min-w-[40px] min-h-[40px] px-2.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 inline-flex items-center justify-center cursor-pointer"
                          title="ดาวน์โหลดรูปโบรชัวร์"
                          aria-label={`ดาวน์โหลดโบรชัวร์ ${item.title}`}
                        >
                          <Download className="w-4 h-4" />
                        </button>

                        {item.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomBrochure(item)}
                            className="min-w-[40px] min-h-[40px] px-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 inline-flex items-center justify-center cursor-pointer"
                            title="นำรูปนี้ออก"
                            aria-label={`ลบ ${item.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. Quotation Details + Download Controls (Collapsible) */}
          <CollapsibleSection
            title={`${calc.trim.modelName} · ${calc.trim.trimName}`}
            subtitle="รายละเอียดใบเสนอราคาที่แนบคู่กับโบรชัวร์"
            summary={`สุทธิ ${formatTHB(calc.netCarPrice)} ฿ · ${
              calc.isCashPurchase
                ? 'ซื้อเงินสด'
                : `ดาวน์ ${calc.downPercentActual.toFixed(0)}% · ผ่อน ${formatTHB(
                    calc.monthlyInstallment
                  )} ฿/ด.`
            }`}
            icon={<FileText className="w-4 h-4" />}
            isOpen={showQuoteDetailsSection}
            onToggle={() => setShowQuoteDetailsSection((v) => !v)}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isExportingQuote}
                  onClick={handleExportQuotePng}
                  className="min-h-[44px] px-3.5 py-2 text-xs font-bold btn-gold-copper rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>โหลดใบเสนอราคา (PNG)</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingQuote}
                  onClick={handleExportQuotePdf}
                  className="min-h-[44px] px-3.5 py-2 text-xs font-bold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>บันทึก PDF</span>
                </button>
              </div>

              {/* Key Quote Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    ราคาสุทธิ
                  </div>
                  <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-950 dark:text-white mt-0.5">
                    {formatTHB(calc.netCarPrice)} ฿
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {calc.isCashPurchase
                      ? 'รูปแบบชำระ'
                      : `ดาวน์ (${calc.downPercentActual.toFixed(0)}%)`}
                  </div>
                  <div className="text-sm sm:text-base font-extrabold font-mono-num text-slate-950 dark:text-white mt-0.5">
                    {calc.isCashPurchase
                      ? 'ซื้อเงินสด'
                      : `${formatTHB(calc.downPaymentGross)} ฿`}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {calc.customerRefundAmount > 0
                      ? 'ยอดคืนเงินลูกค้าสุทธิ'
                      : 'รวมจ่ายวันรับรถ'}
                  </div>
                  <div
                    className={`text-sm sm:text-base font-extrabold font-mono-num mt-0.5 ${
                      calc.customerRefundAmount > 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-950 dark:text-white'
                    }`}
                  >
                    {calc.customerRefundAmount > 0
                      ? `คืน ${formatTHB(calc.customerRefundAmount)} ฿`
                      : `${formatTHB(calc.totalDeliveryCashDue)} ฿`}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-gradient-to-br from-[#070d1f] to-[#162652] text-white border border-amber-400/50">
                  <div className="text-[11px] text-slate-300">
                    {calc.isCashPurchase ? 'ยอดสุทธิ' : `ผ่อน ${calc.tenorMonths} งวด`}
                  </div>
                  <div className="text-sm sm:text-base font-extrabold font-mono-num text-amber-300 mt-0.5">
                    {calc.isCashPurchase
                      ? `${formatTHB(calc.netCarPrice)} ฿`
                      : `${formatTHB(calc.monthlyInstallment)} ฿/ด.`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowFullQuoteSheet((v) => !v)}
                  className="flex-1 min-h-[44px] px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>
                    {showFullQuoteSheet
                      ? 'ซ่อนตัวอย่างเอกสาร'
                      : attachedQuoteVariant === 'summary'
                      ? 'ดูตัวอย่างแบบสรุปราคา & ของแถม (เบื้องต้น)'
                      : 'ดูตัวอย่างใบเสนอราคาฉบับเต็ม (ราคา โปรโมชั่น เงื่อนไข)'}
                  </span>
                </button>
              </div>

              {showFullQuoteSheet && (
                <div className="pt-2 overflow-x-auto">
                  {attachedQuoteVariant === 'summary' ? (
                    <BenefitsSummarySheet
                      settings={settings}
                      state={selectedSession.state}
                      calc={calc}
                    />
                  ) : (
                    <QuotationSheet
                      settings={settings}
                      state={selectedSession.state}
                      calc={calc}
                    />
                  )}
                </div>
              )}
            </div>
          </CollapsibleSection>
        </div>

        {/* Right Column: Sales Message Composer + Send */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <div className="card-premium rounded-2xl overflow-hidden">
            <div className="h-1.5 gold-copper-bar" />
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-[#06C755] text-white inline-flex items-center justify-center shrink-0">
                    <MessageSquare className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="text-xs font-extrabold text-slate-950 dark:text-white">
                      3. ส่งโบรชัวร์ &amp; ข้อความให้ลูกค้า
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      กดส่งเข้า LINE ทันที หรือเปิดดูและปรับแต่งข้อความเพิ่มเติมได้
                    </div>
                  </div>
                </div>
                {isMessageEdited && (
                  <button
                    type="button"
                    onClick={() => setIsMessageEdited(false)}
                    className="min-h-[36px] px-2 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>รีเซ็ตข้อความ</span>
                  </button>
                )}
              </div>

              {/* Primary Send Actions First for Instant 1-Tap Sharing */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={isSharingLine}
                  onClick={handleShareImagesAndText}
                  className="w-full min-h-[48px] px-4 py-3 text-sm font-extrabold bg-[#06C755] hover:bg-[#05b24c] disabled:opacity-60 text-white rounded-xl inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>
                    {isSharingLine
                      ? 'กำลังเตรียมรูปและข้อความ...'
                      : `ส่งรูปโบรชัวร์ (${selectedBrochures.length} รูป${
                          includeQuotationImageInShare ? ' + ใบเสนอราคา' : ''
                        }) + ข้อความเข้า LINE`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isSharingLine}
                  onClick={handleShareImagesOnly}
                  className="w-full min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-bold btn-gold-copper rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <ImageIcon className="w-4 h-4 shrink-0" />
                  <span>
                    {`ส่งใบโบรชัวร์เป็นรูปภาพเข้า LINE (${
                      selectedBrochures.length +
                      (includeQuotationImageInShare ? 1 : 0)
                    } รูป)`}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="min-h-[44px] px-3 py-2 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {copiedMsg ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{copiedMsg ? 'คัดลอกแล้ว' : 'คัดลอกข้อความ'}</span>
                  </button>

                  <a
                    href={getLineShareUrl(customMessage)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 py-2 text-xs font-bold bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5 text-[#06C755] shrink-0" />
                    <span>ส่งเฉพาะข้อความ</span>
                  </a>
                </div>
              </div>

              {/* Progressive Disclosure for Message Templates & Options */}
              <CollapsibleSection
                variant="subtle"
                title="ปรับแต่งข้อความ เทมเพลต และใบเสนอราคาแนบ"
                summary={`${
                  SALES_MESSAGE_TEMPLATES.find((t) => t.id === templateId)
                    ?.label || 'ข้อความแนะนำ'
                } · ${
                  includeQuotationImageInShare
                    ? `แนบ${
                        attachedQuoteVariant === 'summary'
                          ? 'สรุปราคา & ของแถม'
                          : 'ใบเสนอราคาเต็ม'
                      }`
                    : 'ส่งเฉพาะรูปโบรชัวร์'
                }`}
                isOpen={showComposerOptions}
                onToggle={() => setShowComposerOptions((v) => !v)}
              >
                <div className="space-y-4">
                  {/* Sales Message Templates */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      ข้อความสำเร็จรูปสำหรับฝ่ายขาย:
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SALES_MESSAGE_TEMPLATES.map((tpl) => {
                        const active = templateId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              setTemplateId(tpl.id);
                              setIsMessageEdited(false);
                            }}
                            className={`min-h-[44px] px-2.5 py-1.5 text-[11px] font-bold rounded-lg border text-left transition-all cursor-pointer ${
                              active
                                ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 border-amber-400/60'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-400'
                            }`}
                          >
                            {tpl.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Polite Ending Preference */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      คำลงท้ายข้อความ:
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'neutral', label: 'ไม่ใส่คำลงท้าย' },
                          { id: 'ka', label: 'ค่ะ / นะคะ' },
                          { id: 'krub', label: 'ครับ / นะครับ' },
                        ] as const
                      ).map((opt) => {
                        const active = politeEnding === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setPoliteEnding(opt.id);
                              setIsMessageEdited(false);
                            }}
                            className={`min-h-[40px] px-2 py-1 text-[11px] font-bold rounded-lg border transition-all whitespace-nowrap cursor-pointer ${
                              active
                                ? 'btn-gold-copper border-amber-400'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Editable Invitation Phrase for Test Drive / Showroom Visit */}
                  {templateId === 'follow_up_test_drive' && (
                    <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-500/10 border border-amber-300/70 dark:border-amber-500/30 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-bold text-amber-900 dark:text-amber-300">
                          ข้อความเชิญชวนชมรถ / นัดทดลองขับ (แก้ไขได้เอง):
                        </label>
                        {customFollowUpInvite.trim() !== '' && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomFollowUpInvite('');
                              setIsMessageEdited(false);
                            }}
                            className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                          >
                            ใช้ค่าแนะนำ
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={customFollowUpInvite}
                        placeholder={getDefaultFollowUpInvite(politeEnding)}
                        onChange={(e) => {
                          setCustomFollowUpInvite(e.target.value);
                          setIsMessageEdited(false);
                        }}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-amber-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                  )}

                  {/* Vehicle Discount Visibility Option in Message */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      การแสดงส่วนลดตัวรถในข้อความ:
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeVehicleDiscountInMessage(true);
                          setIsMessageEdited(false);
                        }}
                        className={`min-h-[40px] px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${
                          includeVehicleDiscountInMessage
                            ? 'btn-gold-copper border-amber-400'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        แสดงส่วนลดตัวรถ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeVehicleDiscountInMessage(false);
                          setIsMessageEdited(false);
                        }}
                        className={`min-h-[40px] px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${
                          !includeVehicleDiscountInMessage
                            ? 'btn-gold-copper border-amber-400'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        ไม่ต้องแจ้งส่วนลดตัวรถ
                      </button>
                    </div>
                  </div>

                  {/* Attach Quotation PNG Checkbox + Variant Selector */}
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeQuotationImageInShare}
                        onChange={(e) =>
                          setIncludeQuotationImageInShare(e.target.checked)
                        }
                        className="w-4 h-4 accent-amber-500 rounded"
                      />
                      <span>
                        แนบไฟล์รูปใบเสนอราคา (PNG) รวมไปพร้อมรูปโบรชัวร์เมื่อกดส่ง
                      </span>
                    </label>

                    {includeQuotationImageInShare && (
                      <div className="grid grid-cols-2 gap-1.5 pl-6">
                        <button
                          type="button"
                          onClick={() => setAttachedQuoteVariant('full')}
                          className={`min-h-[38px] px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${
                            attachedQuoteVariant === 'full'
                              ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 border-amber-400/60'
                              : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          ใบเสนอราคาเต็ม
                        </button>
                        <button
                          type="button"
                          onClick={() => setAttachedQuoteVariant('summary')}
                          className={`min-h-[38px] px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${
                            attachedQuoteVariant === 'summary'
                              ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 border-amber-400/60'
                              : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          ราคา &amp; ของแถม (เบื้องต้น)
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Editable Message Textarea */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      แก้ไขข้อความก่อนส่งให้ลูกค้า (ไม่มีลิงก์รูปภาพ)
                    </label>
                    <textarea
                      rows={8}
                      value={customMessage}
                      onChange={(e) => {
                        setCustomMessage(e.target.value);
                        setIsMessageEdited(true);
                      }}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400 leading-relaxed"
                    />
                  </div>
                </div>
              </CollapsibleSection>
            </div>
          </div>
        </aside>
      </div>

      {/* Lightbox Modal */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-4xl w-full max-h-[92vh] flex flex-col bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-white">
              <span className="text-xs sm:text-sm font-bold truncate">
                {lightboxImage.title}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 inline-flex items-center justify-center cursor-pointer"
                aria-label="ปิด"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 sm:p-4 overflow-auto flex-1 flex items-center justify-center bg-slate-950">
              {lightboxImage.mimeType === 'application/pdf' ||
              lightboxImage.url.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={lightboxImage.url}
                  title={lightboxImage.title}
                  className="w-full h-[76vh] rounded-lg bg-white"
                />
              ) : (
                <img
                  src={lightboxImage.url}
                  alt={lightboxImage.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[78vh] w-auto object-contain rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Camera / Files Permission Advisory Modal */}
      <DevicePermissionModal
        scope={permissionPrompt?.scope || null}
        onClose={() => setPermissionPrompt(null)}
        onProceed={() => {
          permissionPrompt?.trigger();
        }}
      />
    </div>
  );
};
