import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronUp,
  ClipboardList,
  Download,
  FileText,
  Gift,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
  Palette,
  Plus,
  Scale,
  Send,
  Settings as SettingsIcon,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { BenefitsView } from './components/BenefitsView';
import { BrochureShareView } from './components/BrochureShareView';
import { CustomerCrmView } from './components/CustomerCrmView';
import { DashboardView } from './components/DashboardView';
import { FinanceSubmissionView } from './components/FinanceSubmissionView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PaymentComparisonPanel } from './components/PaymentComparisonPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  QuotationExportVariant,
  QuotationPreviewMode,
  QuotationPreviewView,
} from './components/QuotationPreviewView';
import { SettingsTab, SettingsView } from './components/SettingsView';
import { SharedQuotationCustomerView } from './components/SharedQuotationCustomerView';
import { StepWizard } from './components/StepWizard';
import { VehicleColorsGalleryView } from './components/VehicleColorsGalleryView';
import {
  ALL_BENEFIT_KEYS,
  createInitialQuoteState,
  createQuoteSession,
  DEFAULT_QUOTATION_DESIGN,
  DEFAULT_SETTINGS,
} from './data/defaultCatalog';
import {
  BenefitCategories,
  CustomerRecord,
  DealerSettings,
  FinanceAttachment,
  PaymentComparisonPlanInput,
  QuotationDetailMode,
  QuotationFontSizeMode,
  QuoteSession,
  QuoteState,
  QuoteStatus,
  SavedSpecialInterestPreset,
  SpecialInterestDefaultConfig,
  VehicleTrim,
  WizardStep,
} from './types/dealer';
import {
  exportDataUrlsAsImages,
  exportImageDataUrlsAsPdf,
  ExportImageFormat,
  isIosDevice,
  shareImageDataUrls,
} from './utils/exportQuote';
import {
  buildBenefitsSummaryCanvasImage,
  buildQuotationCanvasPages,
} from './utils/quotationCanvas';
import {
  buildBenefitsSummaryLineText,
  buildLineShareText,
  calculateQuote,
  getLineShareUrl,
} from './utils/finance';
import { createSharedQuotationLink } from './utils/sharedQuoteService';
import {
  deleteOnlineUpload,
  fetchOnlineUploads,
  uploadFileOnline,
} from './utils/uploadService';

type AppView =
  | 'dashboard'
  | 'calculator'
  | 'comparison'
  | 'benefits'
  | 'crm'
  | 'quotation'
  | 'brochure'
  | 'gallery'
  | 'finance'
  | 'settings';
export type ThemeMode = 'light' | 'dark';

const SETTINGS_STORAGE_KEY = 'jin_motor_dealer_settings_v2';
const SETTINGS_SAVED_AT_KEY = 'jin_motor_settings_saved_at_v1';
const QUOTES_STORAGE_KEY = 'jin_motor_quotes_v1';
const ACTIVE_QUOTE_STORAGE_KEY = 'jin_motor_active_quote_v1';
const THEME_STORAGE_KEY = 'jin_motor_theme_v1';
const CUSTOMERS_STORAGE_KEY = 'jin_motor_customers_v1';

function loadSavedCustomers(): CustomerRecord[] {
  try {
    const raw = localStorage.getItem(CUSTOMERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSavedTimestamp(): string | null {
  try {
    return localStorage.getItem(SETTINGS_SAVED_AT_KEY);
  } catch {
    return null;
  }
}

function loadSavedTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function loadSavedSettings(): DealerSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<DealerSettings>;
    const mergedTrims =
      Array.isArray(parsed.trims) && parsed.trims.length > 0
        ? parsed.trims
        : DEFAULT_SETTINGS.trims;

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      showroom: { ...DEFAULT_SETTINGS.showroom, ...(parsed.showroom || {}) },
      deliveryDefaults: {
        ...DEFAULT_SETTINGS.deliveryDefaults,
        ...(parsed.deliveryDefaults || {}),
      },
      rateMatrices: {
        standard: {
          ...DEFAULT_SETTINGS.rateMatrices.standard,
          ...(parsed.rateMatrices?.standard || {}),
        },
        lumin: {
          ...DEFAULT_SETTINGS.rateMatrices.lumin,
          ...(parsed.rateMatrices?.lumin || {}),
        },
      },
      trims: mergedTrims,
      freebiePresets: Array.isArray(parsed.freebiePresets)
        ? parsed.freebiePresets
        : DEFAULT_SETTINGS.freebiePresets,
      quotationDesign: {
        ...DEFAULT_QUOTATION_DESIGN,
        ...(parsed.quotationDesign || {}),
      },
      savedDesigns: Array.isArray(parsed.savedDesigns)
        ? parsed.savedDesigns
        : [],
      defaultSpecialInterestDiscount: {
        enabled: Boolean(parsed.defaultSpecialInterestDiscount?.enabled),
        label:
          typeof parsed.defaultSpecialInterestDiscount?.label === 'string'
            ? parsed.defaultSpecialInterestDiscount.label
            : '',
        customBaseRate:
          parsed.defaultSpecialInterestDiscount?.customBaseRate !== null &&
          parsed.defaultSpecialInterestDiscount?.customBaseRate !== undefined &&
          !Number.isNaN(
            Number(parsed.defaultSpecialInterestDiscount.customBaseRate)
          )
            ? Math.max(
                0,
                Number(parsed.defaultSpecialInterestDiscount.customBaseRate)
              )
            : null,
        mode:
          parsed.defaultSpecialInterestDiscount?.mode === 'target_rate'
            ? 'target_rate'
            : 'discount_rate',
        discountRate:
          typeof parsed.defaultSpecialInterestDiscount?.discountRate ===
            'number' &&
          !Number.isNaN(parsed.defaultSpecialInterestDiscount.discountRate)
            ? Math.max(0, parsed.defaultSpecialInterestDiscount.discountRate)
            : 0,
        targetRate:
          parsed.defaultSpecialInterestDiscount?.targetRate !== null &&
          parsed.defaultSpecialInterestDiscount?.targetRate !== undefined &&
          !Number.isNaN(
            Number(parsed.defaultSpecialInterestDiscount.targetRate)
          )
            ? Math.max(
                0,
                Number(parsed.defaultSpecialInterestDiscount.targetRate)
              )
            : null,
      },
      savedSpecialInterestPresets: Array.isArray(
        parsed.savedSpecialInterestPresets
      )
        ? parsed.savedSpecialInterestPresets
        : [],
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function normalizeQuoteState(
  rawState: Partial<QuoteState> | undefined,
  settings: DealerSettings
): QuoteState {
  const base = createInitialQuoteState(settings);
  if (!rawState) return base;

  const customItems = Array.isArray(rawState.customDeliveryItems)
    ? rawState.customDeliveryItems.map((item, idx) => ({
        id: item?.id || `delivery-${idx}-${Date.now()}`,
        category: (item?.category === 'accessory' ? 'accessory' : 'other') as
          | 'accessory'
          | 'other',
        label: typeof item?.label === 'string' ? item.label : '',
        amount: item?.amount !== undefined ? String(item.amount) : '',
      }))
    : base.customDeliveryItems;

  return {
    ...base,
    ...rawState,
    purchaseType: rawState.purchaseType === 'cash' ? 'cash' : 'finance',
    vatMode:
      rawState.vatMode === 'included_no_subsidy_vat'
        ? 'included_no_subsidy_vat'
        : rawState.vatMode === 'included_with_subsidy_vat'
        ? 'included_with_subsidy_vat'
        : rawState.includeVat === false
        ? 'included_no_subsidy_vat'
        : 'included_with_subsidy_vat',
    anonymousMode:
      typeof rawState.anonymousMode === 'boolean'
        ? rawState.anonymousMode
        : Boolean(settings.defaultAnonymousMode),
    selectedBenefitKeys: Array.isArray(rawState.selectedBenefitKeys)
      ? rawState.selectedBenefitKeys.filter((k) => ALL_BENEFIT_KEYS.includes(k))
      : [...ALL_BENEFIT_KEYS],
    disabledExtraBenefitIndices: Array.isArray(
      rawState.disabledExtraBenefitIndices
    )
      ? rawState.disabledExtraBenefitIndices.filter(
          (i) => typeof i === 'number' && Number.isInteger(i) && i >= 0
        )
      : [],
    bookingDetails:
      typeof rawState.bookingDetails === 'string'
        ? rawState.bookingDetails
        : '',
    customDeliveryItems: customItems,
    enableSpecialInterestDiscount: Boolean(
      rawState.enableSpecialInterestDiscount
    ),
    specialInterestLabel:
      typeof rawState.specialInterestLabel === 'string'
        ? rawState.specialInterestLabel
        : '',
    specialInterestDiscountMode:
      rawState.specialInterestDiscountMode === 'target_rate'
        ? 'target_rate'
        : 'discount_rate',
    specialInterestDiscountRate:
      typeof rawState.specialInterestDiscountRate === 'number' &&
      !Number.isNaN(rawState.specialInterestDiscountRate)
        ? Math.max(0, rawState.specialInterestDiscountRate)
        : 0,
    specialInterestTargetRate:
      rawState.specialInterestTargetRate !== null &&
      rawState.specialInterestTargetRate !== undefined &&
      !Number.isNaN(Number(rawState.specialInterestTargetRate))
        ? Math.max(0, Number(rawState.specialInterestTargetRate))
        : null,
    customFirstInstallmentAmount:
      rawState.customFirstInstallmentAmount !== null &&
      rawState.customFirstInstallmentAmount !== undefined &&
      !Number.isNaN(Number(rawState.customFirstInstallmentAmount))
        ? Math.max(0, Math.round(Number(rawState.customFirstInstallmentAmount)))
        : null,
    vehicleColor:
      typeof rawState.vehicleColor === 'string' ? rawState.vehicleColor : '',
    financeNote:
      typeof rawState.financeNote === 'string' ? rawState.financeNote : '',
  };
}

function loadSavedQuoteSessions(settings: DealerSettings): QuoteSession[] {
  try {
    const raw = localStorage.getItem(QUOTES_STORAGE_KEY);
    if (!raw) return [createQuoteSession(settings)];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createQuoteSession(settings)];
    }
    return parsed.map((item: Partial<QuoteSession>) => {
      const fallback = createQuoteSession(settings);
      return {
        ...fallback,
        ...item,
        id: item.id || fallback.id,
        currentStep: item.currentStep ?? 1,
        hasVisitedPreview: Boolean(item.hasVisitedPreview),
        state: normalizeQuoteState(item.state, settings),
      };
    });
  } catch {
    return [createQuoteSession(settings)];
  }
}

export default function App() {
  const [sharedQuoteId, setSharedQuoteId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('quote')?.trim();
      return q || null;
    } catch {
      return null;
    }
  });
  const [settings, setSettings] = useState<DealerSettings>(() =>
    loadSavedSettings()
  );
  const [quoteSessions, setQuoteSessions] = useState<QuoteSession[]>(() =>
    loadSavedQuoteSessions(loadSavedSettings())
  );
  const [activeQuoteId, setActiveQuoteId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_QUOTE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [customers, setCustomers] = useState<CustomerRecord[]>(() =>
    loadSavedCustomers()
  );
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [quotationPreviewTab, setQuotationPreviewTab] =
    useState<QuotationPreviewMode>('single');
  const [quotationDetailMode, setQuotationDetailMode] =
    useState<QuotationDetailMode>(
      () =>
        loadSavedSettings().quotationDesign?.detailMode || 'standard'
    );
  const [quotationFontSizeMode, setQuotationFontSizeMode] =
    useState<QuotationFontSizeMode>(
      () =>
        loadSavedSettings().quotationDesign?.fontSizeMode || 'large'
    );
  const [quotationAutoSplitPages, setQuotationAutoSplitPages] = useState<boolean>(
    () => loadSavedSettings().quotationDesign?.autoSplitPages ?? true
  );
  const [includeOnlineLinkInShare, setIncludeOnlineLinkInShare] = useState(true);
  const [sharedQuoteLinks, setSharedQuoteLinks] = useState<
    Record<string, { id: string; url: string }>
  >({});
  const [isCreatingOnlineLink, setIsCreatingOnlineLink] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] =
    useState<SettingsTab>('showroom');
  const [theme, setTheme] = useState<ThemeMode>(() => loadSavedTheme());
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(() =>
    loadSavedTimestamp()
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [financeAttachmentsByQuoteId, setFinanceAttachmentsByQuoteId] =
    useState<Record<string, FinanceAttachment[]>>({});
  const [galleryModal, setGalleryModal] = useState<{
    dataUrls: string[];
    filename: string;
    permissionDenied: boolean;
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const scrollProgressRef = useRef<HTMLDivElement | null>(null);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);

  useEffect(() => {
    let ticking = false;
    const updateScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, y / docHeight)) : 0;
      if (scrollProgressRef.current) {
        scrollProgressRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
      setIsHeaderScrolled((prev) => {
        const next = y > 16;
        return prev === next ? prev : next;
      });
      ticking = false;
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateScroll);
      }
    };
    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const activeSession = useMemo(() => {
    return (
      quoteSessions.find((q) => q.id === activeQuoteId) || quoteSessions[0]
    );
  }, [quoteSessions, activeQuoteId]);

  useEffect(() => {
    if (activeSession && activeSession.id !== activeQuoteId) {
      setActiveQuoteId(activeSession.id);
    }
  }, [activeSession, activeQuoteId]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(customers));
    } catch {
      // Ignore storage errors
    }
  }, [customers]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(QUOTES_STORAGE_KEY, JSON.stringify(quoteSessions));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [quoteSessions]);

  useEffect(() => {
    if (!activeSession) return;
    try {
      localStorage.setItem(ACTIVE_QUOTE_STORAGE_KEY, activeSession.id);
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [activeSession]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  const updateActiveSession = (
    updater: (prev: QuoteSession) => QuoteSession
  ) => {
    if (!activeSession) return;
    setQuoteSessions((prevList) =>
      prevList.map((item) =>
        item.id === activeSession.id
          ? { ...updater(item), updatedAt: new Date().toISOString() }
          : item
      )
    );
  };

  const updateActiveQuoteState = (
    updater: (prev: QuoteState) => QuoteState
  ) => {
    updateActiveSession((session) => ({
      ...session,
      state: updater(session.state),
    }));
  };

  const calc = useMemo(
    () => calculateQuote(settings, activeSession.state),
    [settings, activeSession.state]
  );

  const activeFullShareKey = `${activeSession.id}:full`;
  const activeSummaryShareKey = `${activeSession.id}:summary`;
  const activeOnlineLinkFull = sharedQuoteLinks[activeFullShareKey]?.url || '';
  const activeOnlineLinkSummary =
    sharedQuoteLinks[activeSummaryShareKey]?.url || '';

  const lineShareText = useMemo(
    () =>
      buildLineShareText(settings, activeSession.state, calc, {
        detailMode: quotationDetailMode,
        onlineLink: includeOnlineLinkInShare ? activeOnlineLinkFull : '',
      }),
    [
      settings,
      activeSession.state,
      calc,
      quotationDetailMode,
      includeOnlineLinkInShare,
      activeOnlineLinkFull,
    ]
  );

  const lineShareUrl = useMemo(
    () => getLineShareUrl(lineShareText),
    [lineShareText]
  );

  const summaryLineShareText = useMemo(
    () =>
      buildBenefitsSummaryLineText(
        settings,
        activeSession.state,
        calc,
        includeOnlineLinkInShare ? activeOnlineLinkSummary : ''
      ),
    [
      settings,
      activeSession.state,
      calc,
      includeOnlineLinkInShare,
      activeOnlineLinkSummary,
    ]
  );

  const summaryLineShareUrl = useMemo(
    () => getLineShareUrl(summaryLineShareText),
    [summaryLineShareText]
  );

  const handleSelectTrim = (trim: VehicleTrim) => {
    updateActiveQuoteState((prev) => {
      const nextTenor =
        trim.rateTable === 'lumin' && prev.tenorMonths === 36
          ? 48
          : prev.tenorMonths;
      const nextDownPercent =
        trim.rateTable === 'lumin' &&
        prev.downMode === 'percent' &&
        prev.downPercentInput < 10
          ? 15
          : prev.downPercentInput;

      const savedBaseRate =
        settings.defaultSpecialInterestDiscount?.enabled &&
        typeof settings.defaultSpecialInterestDiscount.customBaseRate ===
          'number'
          ? settings.defaultSpecialInterestDiscount.customBaseRate
          : null;
      const keepSavedCustomBaseRate =
        savedBaseRate !== null &&
        prev.enableSpecialInterestDiscount &&
        prev.customInterestRate === savedBaseRate;

      return {
        ...prev,
        selectedTrimId: trim.id,
        vehicleDiscount: trim.defaultVehicleDiscount,
        downPaymentSubsidy: trim.defaultDownSubsidy,
        tenorMonths: nextTenor,
        downPercentInput: nextDownPercent,
        customInterestRate: keepSavedCustomBaseRate ? savedBaseRate : null,
        benefitsOverride: null,
        disabledExtraBenefitIndices: [],
      };
    });
  };

  const handleChangeWizardStep = (step: WizardStep) => {
    if (step === 'preview') {
      updateActiveSession((session) => ({
        ...session,
        currentStep: 'preview',
        hasVisitedPreview: true,
      }));
      setQuotationPreviewTab('single');
      setActiveView('quotation');
    } else {
      updateActiveSession((session) => ({
        ...session,
        currentStep: step,
      }));
      setActiveView('calculator');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateNewQuote = () => {
    const newSession = createQuoteSession(settings);
    setQuoteSessions((prev) => [newSession, ...prev]);
    setActiveQuoteId(newSession.id);
    setActiveView('calculator');
    showToast('สร้างใบเสนอราคาใหม่เรียบร้อยแล้ว');
  };

  const handleUpdateQuoteStatus = (sessionId: string, status: QuoteStatus) => {
    const now = new Date().toISOString();
    setQuoteSessions((prevList) =>
      prevList.map((item) =>
        item.id === sessionId ? { ...item, status, updatedAt: now } : item
      )
    );
    showToast('อัปเดตสถานะใบเสนอราคาแล้ว');
  };

  const handleDuplicateQuoteSession = (sessionId: string) => {
    const source = quoteSessions.find((q) => q.id === sessionId);
    if (!source) return;
    const now = new Date().toISOString();
    const cloned: QuoteSession = {
      ...source,
      id: `quote-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: now,
      updatedAt: now,
      currentStep: 1,
      hasVisitedPreview: false,
      status: 'new',
      state: {
        ...source.state,
        customerName: source.state.customerName
          ? `${source.state.customerName} (ฉบับใหม่)`
          : '',
        customDeliveryItems: source.state.customDeliveryItems.map((it, idx) => ({
          ...it,
          id: `delivery-${Date.now()}-${idx}`,
        })),
      },
    };
    setQuoteSessions((prev) => [cloned, ...prev]);
    setActiveQuoteId(cloned.id);
    setActiveView('calculator');
    showToast('คัดลอกสร้างใบเสนอราคาฉบับใหม่เรียบร้อยแล้ว');
  };

  const handleCreateQuoteForCustomer = (customer: CustomerRecord) => {
    const fresh = createQuoteSession(settings);
    const matchedTrim = customer.interestedTrimId
      ? settings.trims.find((t) => t.id === customer.interestedTrimId)
      : settings.trims[0];
    const nextSession: QuoteSession = {
      ...fresh,
      status: customer.status === 'new' ? 'new' : customer.status,
      contactChannel: customer.contactChannel,
      nextFollowUpDate: customer.nextFollowUpDate,
      followUpNote: customer.note,
      customerId: customer.id,
      state: {
        ...fresh.state,
        selectedTrimId: matchedTrim?.id || fresh.state.selectedTrimId,
        vehicleDiscount:
          matchedTrim?.defaultVehicleDiscount ?? fresh.state.vehicleDiscount,
        downPaymentSubsidy:
          matchedTrim?.defaultDownSubsidy ?? fresh.state.downPaymentSubsidy,
        customerName: customer.name,
        customerPhone: customer.phone,
        quoteNote: customer.note || fresh.state.quoteNote,
      },
    };
    setQuoteSessions((prev) => [nextSession, ...prev]);
    setActiveQuoteId(nextSession.id);
    setActiveView('calculator');
    showToast(`สร้างใบเสนอราคาสำหรับ คุณ${customer.name} แล้ว`);
  };

  const handleDuplicateActiveQuote = () => {
    if (!activeSession) return;
    const now = new Date();
    const cloned: QuoteSession = {
      ...activeSession,
      id: `quote-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      currentStep: 3,
      hasVisitedPreview: false,
      state: {
        ...activeSession.state,
        customerName: activeSession.state.customerName
          ? `${activeSession.state.customerName} (เทียบเงื่อนไข)`
          : '',
        customDeliveryItems: activeSession.state.customDeliveryItems.map(
          (item) => ({ ...item })
        ),
        benefitsOverride: activeSession.state.benefitsOverride
          ? {
              ...activeSession.state.benefitsOverride,
              extraItems: [...activeSession.state.benefitsOverride.extraItems],
            }
          : null,
      },
    };
    setQuoteSessions((prev) => [cloned, ...prev]);
    setActiveQuoteId(cloned.id);
    setActiveView('calculator');
    showToast('คัดลอกใบเสนอราคาเพื่อแก้ไขเทียบเงื่อนไขแล้ว');
  };

  const handleEditQuoteSession = (
    sessionId: string,
    step: Exclude<WizardStep, 'preview'>
  ) => {
    setQuoteSessions((prevList) =>
      prevList.map((item) =>
        item.id === sessionId ? { ...item, currentStep: step } : item
      )
    );
    setActiveQuoteId(sessionId);
    setActiveView('calculator');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectQuoteSession = (sessionId: string) => {
    setActiveQuoteId(sessionId);
    setQuotationPreviewTab('single');
    setActiveView('quotation');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('เปิดใบเสนอราคาที่เลือกแล้ว');
  };

  const handleDeleteQuoteSession = (sessionId: string) => {
    setQuoteSessions((prevList) => {
      if (prevList.length <= 1) {
        showToast('ต้องมีใบเสนอราคาอย่างน้อย 1 รายการในระบบ');
        return prevList;
      }
      const nextList = prevList.filter((item) => item.id !== sessionId);
      if (activeQuoteId === sessionId && nextList[0]) {
        setActiveQuoteId(nextList[0].id);
      }
      showToast('ลบใบเสนอราคาที่เลือกแล้ว');
      return nextList;
    });
  };

  const handleSaveBenefitsToModel = (
    trimId: string,
    benefits: BenefitCategories
  ) => {
    const cleanedBenefits: BenefitCategories = {
      ...benefits,
      extraItems: benefits.extraItems.map((s) => s.trim()).filter(Boolean),
    };
    setSettings((prev) => ({
      ...prev,
      trims: prev.trims.map((t) =>
        t.id === trimId ? { ...t, benefits: cleanedBenefits } : t
      ),
    }));
    updateActiveQuoteState((prev) => ({
      ...prev,
      benefitsOverride: null,
    }));
    showToast('บันทึกสิทธิประโยชน์เป็นค่าเริ่มต้นของรุ่นนี้เรียบร้อยแล้ว');
  };

  const handleSaveSpecialInterestDefault = (
    config: SpecialInterestDefaultConfig
  ) => {
    const savedAt = new Date().toISOString();
    setSettings((prev) => {
      const existingPresets = prev.savedSpecialInterestPresets || [];
      let nextPresets = existingPresets;
      if (config.enabled) {
        const cleanLabel = config.label.trim() || 'ส่วนลดดอกเบี้ยพิเศษ';
        const isDuplicate = existingPresets.some(
          (item) =>
            item.label === cleanLabel &&
            item.mode === config.mode &&
            item.discountRate === config.discountRate &&
            item.targetRate === config.targetRate &&
            item.customBaseRate === config.customBaseRate
        );
        if (!isDuplicate) {
          const newPreset: SavedSpecialInterestPreset = {
            id: `special-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            label: cleanLabel,
            customBaseRate: config.customBaseRate,
            mode: config.mode,
            discountRate: config.discountRate,
            targetRate: config.targetRate,
            createdAt: savedAt,
          };
          nextPresets = [newPreset, ...existingPresets].slice(0, 8);
        }
      }
      return {
        ...prev,
        defaultSpecialInterestDiscount: config,
        savedSpecialInterestPresets: nextPresets,
      };
    });
    setLastSavedAt(savedAt);
    try {
      localStorage.setItem(SETTINGS_SAVED_AT_KEY, savedAt);
    } catch {
      // Ignore storage quota errors gracefully
    }
    showToast(
      config.enabled
        ? 'บันทึกและจำส่วนลดดอกเบี้ยพิเศษแล้ว (เปิดใช้อัตโนมัติในใบเสนอราคาใหม่)'
        : 'ยกเลิกการจำค่าส่วนลดดอกเบี้ยพิเศษอัตโนมัติแล้ว'
    );
  };

  const handleDeleteSpecialInterestPreset = (presetId: string) => {
    setSettings((prev) => ({
      ...prev,
      savedSpecialInterestPresets: (
        prev.savedSpecialInterestPresets || []
      ).filter((item) => item.id !== presetId),
    }));
    showToast('ลบสูตรส่วนลดดอกเบี้ยที่บันทึกไว้แล้ว');
  };

  const handleCopyText = async (variant: QuotationExportVariant = 'full') => {
    const targetText =
      variant === 'summary' ? summaryLineShareText : lineShareText;
    try {
      await navigator.clipboard.writeText(targetText);
      showToast(
        variant === 'summary'
          ? 'คัดลอกข้อความสรุปราคาและของแถมสำหรับส่ง LINE เรียบร้อยแล้ว'
          : 'คัดลอกข้อความใบเสนอราคาสำหรับส่ง LINE เรียบร้อยแล้ว'
      );
    } catch {
      showToast('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  const buildSafeFilename = (variant: QuotationExportVariant = 'full') => {
    const prefix =
      variant === 'summary' ? 'สรุปราคาและของแถม' : 'ใบเสนอราคา';
    return `${prefix}_${calc.trim.modelName}_${calc.trim.trimName}`
      .replace(/\s+/g, '_')
      .replace(/[^\w\u0E00-\u0E7F-]/g, '');
  };

  const renderQuoteCanvasPagesByVariant = async (
    variant: QuotationExportVariant,
    format: ExportImageFormat
  ) => {
    if (variant === 'summary') {
      const single = await buildBenefitsSummaryCanvasImage({
        settings,
        state: activeSession.state,
        calc,
        format,
      });
      return [single];
    }
    return buildQuotationCanvasPages({
      settings,
      state: activeSession.state,
      calc,
      format,
      detailMode: quotationDetailMode,
      fontSizeMode: quotationFontSizeMode,
      autoSplitPages: quotationAutoSplitPages,
    });
  };

  const handleCreateOnlineLink = async (
    variant: QuotationExportVariant = 'full',
    silentCopy = false
  ): Promise<string | null> => {
    const shareKey = `${activeSession.id}:${variant}`;
    setIsCreatingOnlineLink(true);
    try {
      const result = await createSharedQuotationLink({
        existingShareId: sharedQuoteLinks[shareKey]?.id,
        settings,
        state: activeSession.state,
        calc,
        variant,
        detailMode: quotationDetailMode,
        fontSizeMode: quotationFontSizeMode,
        design: {
          ...DEFAULT_QUOTATION_DESIGN,
          ...(settings.quotationDesign || {}),
          detailMode: quotationDetailMode,
          fontSizeMode: quotationFontSizeMode,
          autoSplitPages: quotationAutoSplitPages,
        },
      });
      setSharedQuoteLinks((prev) => ({
        ...prev,
        [shareKey]: { id: result.id, url: result.shareUrl },
      }));
      if (!silentCopy) {
        try {
          await navigator.clipboard.writeText(result.shareUrl);
          showToast('สร้างและคัดลอกลิงก์ใบเสนอราคาออนไลน์เรียบร้อยแล้ว');
        } catch {
          showToast('สร้างลิงก์ใบเสนอราคาออนไลน์แล้ว');
        }
      }
      return result.shareUrl;
    } catch {
      if (!silentCopy) {
        showToast('ไม่สามารถสร้างลิงก์ออนไลน์ได้ในขณะนี้');
      }
      return null;
    } finally {
      setIsCreatingOnlineLink(false);
    }
  };

  const handleCopyOnlineLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('คัดลอกลิงก์ใบเสนอราคาออนไลน์แล้ว');
    } catch {
      showToast('ไม่สามารถคัดลอกลิงก์อัตโนมัติได้');
    }
  };

  const handleShareImage = async (variant: QuotationExportVariant = 'full') => {
    setIsExporting(true);
    const titlePrefix =
      variant === 'summary' ? 'สรุปราคา & ของแถม' : 'ใบเสนอราคา';
    try {
      const pages = await renderQuoteCanvasPagesByVariant(variant, 'png');
      const result = await shareImageDataUrls(
        pages,
        `${titlePrefix} ${calc.trim.modelName} ${calc.trim.trimName}`
      );

      if (result === 'permission_denied') {
        setGalleryModal({
          dataUrls: pages.map((p) => p.dataUrl),
          filename: pages[0]?.filename || `${buildSafeFilename(variant)}.png`,
          permissionDenied: true,
        });
        showToast('สิทธิ์เข้าถึงรูปภาพ/การแชร์ถูกจำกัด กรุณากดค้างที่รูปเพื่อบันทึก');
      } else if (result === 'shared') {
        showToast(
          pages.length > 1
            ? `เปิดหน้าต่างส่งรูปภาพ (${pages.length} หน้า — เฉพาะรูปภาพ) เข้า LINE แล้ว`
            : 'เปิดหน้าต่างส่งรูปภาพเข้า LINE แล้ว (เฉพาะรูปภาพ)'
        );
      } else {
        showToast(
          pages.length > 1
            ? `บันทึกรูปภาพ ${pages.length} หน้า (เฉพาะรูปภาพ) แล้ว สามารถส่งเข้า LINE ได้ทันที`
            : `บันทึกรูปภาพ${titlePrefix} (เฉพาะรูปภาพ) แล้ว สามารถส่งเข้า LINE ได้ทันที`
        );
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        showToast('เกิดข้อผิดพลาดในการสร้างรูปภาพสำหรับแชร์');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportImage = async (
    format: ExportImageFormat = 'png',
    variant: QuotationExportVariant = 'full'
  ) => {
    setIsExporting(true);
    const titlePrefix =
      variant === 'summary' ? 'สรุปราคา & ของแถม' : 'ใบเสนอราคา';
    try {
      const pages = await renderQuoteCanvasPagesByVariant(variant, format);
      const result = await exportDataUrlsAsImages(
        pages,
        format,
        `${titlePrefix} ${calc.trim.modelName} ${calc.trim.trimName}`
      );
      if (result.method === 'share_sheet') {
        showToast(
          'เปิดเมนูแชร์ iPhone แล้ว — แตะ "บันทึกรูปภาพ" (Save Image) เพื่อลง Photos'
        );
      } else if (result.method === 'permission_denied') {
        setGalleryModal({
          dataUrls: pages.map((p) => p.dataUrl),
          filename: result.filename,
          permissionDenied: true,
        });
        showToast('ไม่สามารถบันทึกอัตโนมัติได้ กรุณาตรวจสอบสิทธิ์รูปภาพหรือกดค้างเพื่อบันทึก');
      } else if (isIosDevice()) {
        setGalleryModal({
          dataUrls: pages.map((p) => p.dataUrl),
          filename: result.filename,
          permissionDenied: false,
        });
        showToast('สร้างรูปภาพแล้ว — สามารถกดค้างที่รูปเพื่อบันทึกลง Photos ได้ทันที');
      } else {
        showToast(
          pages.length > 1
            ? `บันทึกรูปภาพ ${pages.length} หน้าเรียบร้อยแล้ว`
            : `บันทึกรูปภาพ ${result.filename} เรียบร้อยแล้ว`
        );
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        showToast('เกิดข้อผิดพลาดในการสร้างรูปภาพ');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleOpenGalleryGuide = async (
    variant: QuotationExportVariant = 'full'
  ) => {
    const fallbackFilename = `${buildSafeFilename(variant)}.png`;
    let dataUrls: string[] = [];
    let filename = fallbackFilename;
    try {
      const pages = await renderQuoteCanvasPagesByVariant(variant, 'png');
      dataUrls = pages.map((p) => p.dataUrl);
      filename = pages[0]?.filename || fallbackFilename;
    } catch {
      dataUrls = [];
    }
    setGalleryModal({
      dataUrls,
      filename,
      permissionDenied: false,
    });
  };

  const handlePrintQuotation = () => {
    try {
      window.print();
    } catch {
      showToast('ไม่สามารถเปิดหน้าต่างพิมพ์ได้บนเบราว์เซอร์นี้ กรุณาลองกดปุ่มพิมพ์ของเบราว์เซอร์หรือบันทึกเป็น PDF');
    }
  };

  const handleExportPdf = async (variant: QuotationExportVariant = 'full') => {
    setIsExporting(true);
    try {
      const pages = await renderQuoteCanvasPagesByVariant(variant, 'png');
      await exportImageDataUrlsAsPdf(
        pages.map((p) => p.dataUrl),
        buildSafeFilename(variant)
      );
      showToast(
        variant === 'summary'
          ? 'สร้างไฟล์ PDF สรุปราคาและของแถมเรียบร้อยแล้ว'
          : pages.length > 1
          ? `สร้างไฟล์ PDF ใบเสนอราคา (${pages.length} หน้า) เรียบร้อยแล้ว`
          : 'สร้างไฟล์ PDF ใบเสนอราคาเรียบร้อยแล้ว'
      );
    } catch {
      showToast('เกิดข้อผิดพลาดในการสร้างไฟล์ PDF');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveAnonymousModePermanent = (enabled: boolean) => {
    const savedAt = new Date().toISOString();
    const nextSettings: DealerSettings = {
      ...settings,
      defaultAnonymousMode: enabled,
    };
    setSettings(nextSettings);
    setLastSavedAt(savedAt);
    setQuoteSessions((prevList) =>
      prevList.map((item) => ({
        ...item,
        state: {
          ...item.state,
          anonymousMode: enabled,
        },
      }))
    );
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
      localStorage.setItem(SETTINGS_SAVED_AT_KEY, savedAt);
    } catch {
      // Ignore storage quota errors gracefully
    }
    showToast(
      enabled
        ? 'บันทึกโหมดไม่ระบุตัวตนไว้ตลอดแล้ว (เปิดใช้งานอัตโนมัติทุกใบเสนอราคา)'
        : 'บันทึกปิดโหมดไม่ระบุตัวตนถาวรแล้ว (แสดงข้อมูลโชว์รูมและเซลส์ตามปกติ)'
    );
  };

  const handleSaveSettings = (nextSettings: DealerSettings) => {
    const savedAt = new Date().toISOString();
    const anonChanged =
      Boolean(nextSettings.defaultAnonymousMode) !==
      Boolean(settings.defaultAnonymousMode);
    setSettings(nextSettings);
    setLastSavedAt(savedAt);
    if (nextSettings.quotationDesign?.fontSizeMode) {
      setQuotationFontSizeMode(nextSettings.quotationDesign.fontSizeMode);
    }
    if (nextSettings.quotationDesign?.detailMode) {
      setQuotationDetailMode(nextSettings.quotationDesign.detailMode);
    }
    if (typeof nextSettings.quotationDesign?.autoSplitPages === 'boolean') {
      setQuotationAutoSplitPages(nextSettings.quotationDesign.autoSplitPages);
    }
    if (anonChanged) {
      const nextAnon = Boolean(nextSettings.defaultAnonymousMode);
      setQuoteSessions((prevList) =>
        prevList.map((item) => ({
          ...item,
          state: {
            ...item.state,
            anonymousMode: nextAnon,
          },
        }))
      );
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
      localStorage.setItem(SETTINGS_SAVED_AT_KEY, savedAt);
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors gracefully
    }
    showToast('บันทึกและจำการตั้งค่าเรียบร้อยแล้ว');
  };

  const handleResetDefaults = () => {
    setSettings(DEFAULT_SETTINGS);
    setLastSavedAt(null);
    const fresh = createQuoteSession(DEFAULT_SETTINGS);
    setQuoteSessions([fresh]);
    setActiveQuoteId(fresh.id);
    setActiveView('calculator');
    localStorage.removeItem(SETTINGS_STORAGE_KEY);
    localStorage.removeItem(SETTINGS_SAVED_AT_KEY);
    localStorage.removeItem(QUOTES_STORAGE_KEY);
    localStorage.removeItem(ACTIVE_QUOTE_STORAGE_KEY);
    showToast('คืนค่าข้อมูลเริ่มต้นทั้งหมดเรียบร้อยแล้ว');
  };

  const handleUpdateSessionStateById = (
    sessionId: string,
    updater: (prev: QuoteState) => QuoteState
  ) => {
    setQuoteSessions((prevList) =>
      prevList.map((item) =>
        item.id === sessionId
          ? {
              ...item,
              state: updater(item.state),
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
  };

  useEffect(() => {
    let active = true;
    fetchOnlineUploads({ category: 'finance' }).then((records) => {
      if (!active || records.length === 0) return;
      setFinanceAttachmentsByQuoteId((prev) => {
        const next = { ...prev };
        records.forEach((rec) => {
          const qId = rec.quoteId || 'default';
          const list = next[qId] || [];
          const alreadyExists = list.some(
            (item) =>
              item.onlineFilename === rec.filename || item.onlineUrl === rec.url
          );
          if (!alreadyExists) {
            next[qId] = [
              ...list,
              {
                id: rec.id,
                name: rec.originalName,
                size: rec.size,
                type: rec.mimeType,
                previewUrl: rec.url,
                onlineUrl: rec.url,
                onlineFilename: rec.filename,
                uploadStatus: 'uploaded',
                uploadProgress: 100,
              },
            ];
          }
        });
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const uploadSingleAttachment = async (
    sessionId: string,
    attachmentId: string,
    file: File
  ) => {
    setFinanceAttachmentsByQuoteId((prev) => ({
      ...prev,
      [sessionId]: (prev[sessionId] || []).map((item) =>
        item.id === attachmentId
          ? {
              ...item,
              uploadStatus: 'uploading',
              uploadProgress: 10,
              uploadError: undefined,
            }
          : item
      ),
    }));

    try {
      const record = await uploadFileOnline({
        file,
        category: 'finance',
        quoteId: sessionId,
        onProgress: (percent) => {
          setFinanceAttachmentsByQuoteId((prev) => ({
            ...prev,
            [sessionId]: (prev[sessionId] || []).map((item) =>
              item.id === attachmentId
                ? { ...item, uploadProgress: percent }
                : item
            ),
          }));
        },
      });
      setFinanceAttachmentsByQuoteId((prev) => ({
        ...prev,
        [sessionId]: (prev[sessionId] || []).map((item) =>
          item.id === attachmentId
            ? {
                ...item,
                onlineUrl: record.url,
                onlineFilename: record.filename,
                uploadStatus: 'uploaded',
                uploadProgress: 100,
                uploadError: undefined,
              }
            : item
        ),
      }));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'อัปโหลดออนไลน์ไม่สำเร็จ';
      setFinanceAttachmentsByQuoteId((prev) => ({
        ...prev,
        [sessionId]: (prev[sessionId] || []).map((item) =>
          item.id === attachmentId
            ? {
                ...item,
                uploadStatus: 'error',
                uploadError: msg,
              }
            : item
        ),
      }));
    }
  };

  const handleAddFinanceAttachments = (sessionId: string, files: File[]) => {
    const newItems: FinanceAttachment[] = files.map((file, idx) => ({
      id: `att-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      size: file.size,
      type: file.type,
      file,
      previewUrl: URL.createObjectURL(file),
      uploadStatus: 'uploading',
      uploadProgress: 5,
    }));
    setFinanceAttachmentsByQuoteId((prev) => ({
      ...prev,
      [sessionId]: [...(prev[sessionId] || []), ...newItems],
    }));

    newItems.forEach((item) => {
      if (item.file) {
        void uploadSingleAttachment(sessionId, item.id, item.file);
      }
    });
  };

  const handleRetryFinanceAttachment = (
    sessionId: string,
    attachmentId: string
  ) => {
    const target = (financeAttachmentsByQuoteId[sessionId] || []).find(
      (item) => item.id === attachmentId
    );
    if (target?.file) {
      void uploadSingleAttachment(sessionId, attachmentId, target.file);
    }
  };

  const handleReplaceFinanceAttachment = (
    sessionId: string,
    attachmentId: string,
    file: File
  ) => {
    const previous = (financeAttachmentsByQuoteId[sessionId] || []).find(
      (item) => item.id === attachmentId
    );
    if (previous?.onlineFilename) {
      void deleteOnlineUpload(previous.onlineFilename);
    }

    setFinanceAttachmentsByQuoteId((prev) => {
      const list = prev[sessionId] || [];
      return {
        ...prev,
        [sessionId]: list.map((item) => {
          if (item.id !== attachmentId) return item;
          if (item.previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(item.previewUrl);
          }
          return {
            id: item.id,
            name: file.name,
            size: file.size,
            type: file.type,
            file,
            previewUrl: URL.createObjectURL(file),
            uploadStatus: 'uploading',
            uploadProgress: 5,
          };
        }),
      };
    });

    void uploadSingleAttachment(sessionId, attachmentId, file);
  };

  const handleRemoveFinanceAttachment = (
    sessionId: string,
    attachmentId: string
  ) => {
    const target = (financeAttachmentsByQuoteId[sessionId] || []).find(
      (item) => item.id === attachmentId
    );
    if (target?.onlineFilename) {
      void deleteOnlineUpload(target.onlineFilename);
    }
    setFinanceAttachmentsByQuoteId((prev) => {
      const list = prev[sessionId] || [];
      const found = list.find((item) => item.id === attachmentId);
      if (found && found.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(found.previewUrl);
      }
      return {
        ...prev,
        [sessionId]: list.filter((item) => item.id !== attachmentId),
      };
    });
  };

  const handleClearFinanceAttachments = (sessionId: string) => {
    const listToDelete = financeAttachmentsByQuoteId[sessionId] || [];
    listToDelete.forEach((item) => {
      if (item.onlineFilename) {
        void deleteOnlineUpload(item.onlineFilename);
      }
    });
    setFinanceAttachmentsByQuoteId((prev) => {
      const list = prev[sessionId] || [];
      list.forEach((item) => {
        if (item.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
  };

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const workflowNavItems: {
    id: AppView;
    stepNum: number;
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'dashboard',
      stepNum: 1,
      label: 'แดชบอร์ดภาพรวม',
      description: 'สรุปใบเสนอราคา ลูกค้าติดตาม และรุ่นยอดนิยม',
      icon: LayoutDashboard,
    },
    {
      id: 'calculator',
      stepNum: 2,
      label: 'คำนวณราคา 5 ขั้นตอน',
      description: 'เลือกรุ่น ส่วนลด เงินดาวน์ และดอกเบี้ย',
      icon: ClipboardList,
    },
    {
      id: 'comparison',
      stepNum: 3,
      label: 'เปรียบเทียบแผนผ่อน',
      description: 'เทียบดาวน์ 10–25% และ 48–84 งวด',
      icon: Scale,
    },
    {
      id: 'benefits',
      stepNum: 4,
      label: 'โปรโมชั่นและของแถม',
      description: 'ประกันภัย โฮมชาร์จเจอร์ และแคมเปญ',
      icon: Gift,
    },
    {
      id: 'crm',
      stepNum: 5,
      label: 'ลูกค้า CRM',
      description: 'ข้อมูลติดต่อ สถานะการขาย และประวัติลูกค้า',
      icon: Users,
    },
    {
      id: 'quotation',
      stepNum: 6,
      label: 'ใบเสนอราคา & ประวัติ',
      description: 'สร้าง PNG/PDF ส่ง LINE และค้นหาประวัติ',
      icon: FileText,
    },
    {
      id: 'brochure',
      stepNum: 7,
      label: 'ส่งใบโบรชัวร์',
      description: 'เลือกรุ่นรถและส่งเอกสารรายละเอียดรถ',
      icon: BookOpen,
    },
    {
      id: 'gallery',
      stepNum: 8,
      label: 'สีรถและภาพประกอบ',
      description: 'เลือกสีภายนอก ภายใน ภาพมุมหน้าและด้านข้าง',
      icon: Palette,
    },
    {
      id: 'finance',
      stepNum: 9,
      label: 'ส่งงานไฟแนนซ์',
      description: 'จัดเตรียมเอกสารและส่งข้อมูลให้ฝ่ายไฟแนนซ์',
      icon: Send,
    },
  ];

  const settingsNavItem = {
    id: 'settings' as AppView,
    label: 'ตั้งค่า & สิทธิ์พนักงาน',
    description: 'รุ่นรถ ราคา ดอกเบี้ย โปรโมชั่น และทีมขาย',
    icon: SettingsIcon,
  };

  const allNavItems = [...workflowNavItems, settingsNavItem];
  const activeNavMeta =
    allNavItems.find((item) => item.id === activeView) || workflowNavItems[0];

  const handleNavClick = (viewId: AppView) => {
    if (viewId === 'settings') {
      setSettingsInitialTab('showroom');
    }
    setActiveView(viewId);
    setMobileMenuOpen(false);
    if (viewId === 'calculator' && activeSession.currentStep === 'preview') {
      updateActiveSession((s) => ({ ...s, currentStep: 1 }));
    }
  };

  const mobileBottomTabs: {
    id: AppView;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', shortLabel: 'ภาพรวม', icon: LayoutDashboard },
    { id: 'calculator', shortLabel: 'คำนวณ', icon: ClipboardList },
    { id: 'crm', shortLabel: 'ลูกค้า', icon: Users },
    { id: 'quotation', shortLabel: 'ใบเสนอราคา', icon: FileText },
  ];

  if (sharedQuoteId) {
    return (
      <SharedQuotationCustomerView
        quoteId={sharedQuoteId}
        onBackToApp={() => {
          setSharedQuoteId(null);
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('quote');
            window.history.replaceState({}, '', url.pathname + url.search);
          } catch {
            // Ignore history state errors
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-midnight-canvas text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <OfflineIndicator />

      {/* Sticky Top Header (Desktop & Mobile) with Liquid-Glass Scroll State */}
      <header
        className={`no-print sticky top-0 z-40 border-b transition-all duration-200 ${
          isHeaderScrolled
            ? 'header-midnight-scrolled border-amber-400/35'
            : 'header-midnight border-amber-400/20'
        }`}
      >
        <div className="h-1 gold-copper-bar" />
        <div className="px-3 sm:px-6 h-[52px] sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand Wordmark + Mobile Active Section Context */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => handleNavClick('calculator')}
              className="liquid-swell text-sm sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap truncate max-w-[42vw] sm:max-w-[260px] cursor-pointer text-left rounded-lg px-1 py-0.5 -ml-1"
            >
              {activeSession.state.anonymousMode
                ? 'ใบเสนอราคารถยนต์'
                : settings.showroom.showroomName || 'JIN MOTOR'}
            </button>
            <span className="md:hidden text-[11px] font-semibold text-amber-300 truncate max-w-[28vw]">
              · {activeNavMeta.label}
            </span>
          </div>

          {/* Zone 2: Current Workflow Context (Desktop) */}
          <div className="hidden md:flex items-center gap-2 min-w-0 flex-1 px-2">
            <span className="text-xs font-semibold text-slate-400 whitespace-nowrap">
              ขั้นตอนฝ่ายขาย:
            </span>
            <span className="text-sm font-bold text-amber-300 truncate">
              {activeNavMeta.label}
            </span>
            <span className="hidden lg:inline text-xs text-slate-300 truncate">
              — {activeNavMeta.description}
            </span>
          </div>

          {/* Zone 3: Scroll-to-top (appears on scroll) + 1 Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isHeaderScrolled && (
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                aria-label="เลื่อนขึ้นบนสุด"
                title="เลื่อนขึ้นบนสุด"
                className="liquid-swell min-w-[38px] min-h-[38px] sm:min-w-[40px] sm:min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-amber-300 border border-white/15 inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleCreateNewQuote}
              className="btn-gold-copper liquid-swell min-h-[40px] px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-bold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ใบเสนอราคาใหม่</span>
            </button>
          </div>
        </div>
        <div
          ref={scrollProgressRef}
          aria-hidden="true"
          className="sticky-scroll-progress"
        />
      </header>

      {/* Mobile App-Style Action Drawer / Bottom Sheet (All 8 Workflow Items + Settings + PWA Install) */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print md:hidden fixed inset-0 z-50 flex items-end"
        >
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="liquid-swell-sheet relative z-10 w-full max-h-[86vh] bg-[#070d1f]/95 backdrop-blur-xl rounded-t-3xl border-t border-amber-400/35 flex flex-col px-3.5 pt-2 pb-[calc(env(safe-area-inset-bottom)+1rem)] shadow-2xl">
            <div className="flex justify-center pb-2">
              <span className="w-10 h-1.5 rounded-full bg-slate-500/70" />
            </div>
            <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-white/10">
              <div className="text-xs font-extrabold text-amber-300 tracking-wide">
                ขั้นตอนการทำงานฝ่ายขายทั้งหมด
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="liquid-swell min-w-[40px] min-h-[40px] rounded-xl bg-white/10 text-white inline-flex items-center justify-center cursor-pointer"
                aria-label="ปิดเมนู"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              {workflowNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`liquid-swell w-full min-h-[52px] px-3 py-2.5 rounded-2xl text-left flex items-center gap-3 cursor-pointer ${
                      isActive
                        ? 'btn-gold-copper shadow-sm'
                        : 'text-slate-200 bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-slate-950' : 'text-amber-300'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold leading-tight truncate">
                        {item.stepNum}. {item.label}
                      </div>
                      <div
                        className={`text-[11px] leading-snug mt-0.5 line-clamp-1 ${
                          isActive ? 'text-slate-900/80 font-medium' : 'text-slate-400'
                        }`}
                      >
                        {item.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>

            <div className="mt-3 pt-3 border-t border-white/10 space-y-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => handleNavClick(settingsNavItem.id)}
                className={`w-full min-h-[50px] px-3 py-2 rounded-2xl text-left flex items-center gap-3 transition-colors cursor-pointer ${
                  activeView === 'settings'
                    ? 'btn-gold-copper shadow-sm'
                    : 'text-slate-200 bg-white/5 hover:bg-white/10'
                }`}
              >
                <SettingsIcon
                  className={`w-4 h-4 shrink-0 ${
                    activeView === 'settings' ? 'text-slate-950' : 'text-slate-400'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold leading-tight">
                    {settingsNavItem.label}
                  </div>
                  <div
                    className={`text-[11px] leading-snug mt-0.5 line-clamp-1 ${
                      activeView === 'settings'
                        ? 'text-slate-900/80 font-medium'
                        : 'text-slate-400'
                    }`}
                  >
                    {settingsNavItem.description}
                  </div>
                </div>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (Liquid Glass + Swell) */}
      <nav
        aria-label="แถบนำทางหลักบนมือถือ"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 liquid-swell-mobile-glass border-t border-amber-400/25 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-[60px] items-center">
          {mobileBottomTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleNavClick(tab.id)}
                className={`liquid-swell-nav-item h-full min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 cursor-pointer ${
                  isActive
                    ? 'liquid-swell-nav-active text-amber-300 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                    isActive ? 'scale-110' : ''
                  }`}
                />
                <span className="text-[10px] leading-none tracking-tight whitespace-nowrap">
                  {tab.shortLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`liquid-swell-nav-item h-full min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 cursor-pointer ${
              mobileMenuOpen ||
              activeView === 'comparison' ||
              activeView === 'benefits' ||
              activeView === 'brochure' ||
              activeView === 'gallery' ||
              activeView === 'finance' ||
              activeView === 'settings'
                ? 'liquid-swell-nav-active text-amber-300 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Menu className="w-5 h-5 shrink-0" />
            <span className="text-[10px] leading-none tracking-tight whitespace-nowrap">
              เมนูทั้งหมด
            </span>
          </button>
        </div>
      </nav>

      {/* Workspace Body: Left Vertical Sales Workflow Sidebar + Main Viewport */}
      <div className="flex-1 flex min-w-0">
        <aside
          aria-label="เมนูหลักขั้นตอนฝ่ายขาย"
          className="no-print hidden md:flex md:flex-col md:w-64 lg:w-[272px] shrink-0 bg-[#070d1f] border-r border-amber-400/20 sticky top-[68px] h-[calc(100vh-68px)] p-3"
        >
          <div className="px-2 pb-2 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/10">
            ขั้นตอนการทำงานฝ่ายขาย
          </div>

          {/* Frequent Workflow Items (1-7 at Top) */}
          <nav className="flex-1 overflow-y-auto space-y-1 pr-0.5">
            {workflowNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full min-h-[48px] px-3 py-2 rounded-xl text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                    isActive
                      ? 'btn-gold-copper shadow-sm'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isActive ? 'text-slate-950' : 'text-amber-300'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs lg:text-[13px] font-extrabold leading-tight truncate">
                      {item.stepNum}. {item.label}
                    </div>
                    <div
                      className={`text-[11px] leading-snug mt-0.5 truncate ${
                        isActive ? 'text-slate-900/80 font-medium' : 'text-slate-400'
                      }`}
                    >
                      {item.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Settings Pinned at Bottom */}
          <div className="mt-auto pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => handleNavClick(settingsNavItem.id)}
              className={`w-full min-h-[48px] px-3 py-2 rounded-xl text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                activeView === 'settings'
                  ? 'btn-gold-copper shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <SettingsIcon
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  activeView === 'settings' ? 'text-slate-950' : 'text-slate-400'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs lg:text-[13px] font-extrabold leading-tight">
                  {settingsNavItem.label}
                </div>
                <div
                  className={`text-[11px] leading-snug mt-0.5 truncate ${
                    activeView === 'settings'
                      ? 'text-slate-900/80 font-medium'
                      : 'text-slate-400'
                  }`}
                >
                  {settingsNavItem.description}
                </div>
              </div>
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 max-w-6xl mx-auto w-full px-3 sm:px-6 pt-4 pb-24 md:py-8">
          <div key={activeView} className="liquid-swell-view space-y-5 sm:space-y-6">
        {activeView === 'dashboard' && (
          <DashboardView
            settings={settings}
            quoteSessions={quoteSessions}
            customers={customers}
            onCreateNewQuote={handleCreateNewQuote}
            onOpenQuote={(sessionId) => {
              setActiveQuoteId(sessionId);
              setQuotationPreviewTab('single');
              setActiveView('quotation');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onUpdateQuoteStatus={handleUpdateQuoteStatus}
            onDeleteQuote={handleDeleteQuoteSession}
            onNavigate={(view) => {
              handleNavClick(view);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
        {activeView === 'crm' && (
          <CustomerCrmView
            settings={settings}
            customers={customers}
            quoteSessions={quoteSessions}
            onSaveCustomers={setCustomers}
            onCreateQuoteForCustomer={handleCreateQuoteForCustomer}
            onOpenQuote={(sessionId) => {
              setActiveQuoteId(sessionId);
              setQuotationPreviewTab('single');
              setActiveView('quotation');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNotify={showToast}
          />
        )}
        {activeView === 'calculator' && (
          <StepWizard
            settings={settings}
            session={activeSession}
            calc={calc}
            onUpdateState={updateActiveQuoteState}
            onSelectTrim={handleSelectTrim}
            onChangeStep={handleChangeWizardStep}
            onSaveBenefitsToModel={handleSaveBenefitsToModel}
            onSaveSpecialInterestDefault={handleSaveSpecialInterestDefault}
            onDeleteSpecialInterestPreset={handleDeleteSpecialInterestPreset}
            onSaveAnonymousModePermanent={handleSaveAnonymousModePermanent}
            onOpenBenefitsPage={() => setActiveView('benefits')}
            onCopyLineText={handleCopyText}
          />
        )}

        {activeView === 'comparison' && (
          <PaymentComparisonPanel
            settings={settings}
            state={activeSession.state}
            calc={calc}
            onApplyPlanToQuote={(
              plan: PaymentComparisonPlanInput,
              trimId: string
            ) => {
              const chosenTrim = settings.trims.find((t) => t.id === trimId);
              updateActiveQuoteState((p) => ({
                ...p,
                selectedTrimId: chosenTrim ? chosenTrim.id : p.selectedTrimId,
                purchaseType: 'finance',
                downMode: plan.downMode,
                downPercentInput: plan.downPercent,
                downAmountInput: plan.downAmount,
                tenorMonths: plan.tenorMonths,
                customInterestRate: plan.customInterestRate,
              }));
              showToast(
                `นำเงื่อนไข ${plan.label} (${plan.tenorMonths} งวด) ไปใช้ในใบเสนอราคาแล้ว`
              );
            }}
            onNotify={showToast}
          />
        )}

        {activeView === 'benefits' && (
          <BenefitsView
            settings={settings}
            state={activeSession.state}
            calc={calc}
            isExporting={isExporting}
            onUpdateState={updateActiveQuoteState}
            onSelectTrim={handleSelectTrim}
            onSaveBenefitsToModel={handleSaveBenefitsToModel}
            onOpenBenefitsSummary={() => {
              setQuotationPreviewTab('summary');
              setActiveView('quotation');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onShareSummaryImage={() => handleShareImage('summary')}
            onExportSummaryImage={() => handleExportImage('png', 'summary')}
            onGoToCalculator={() => {
              if (activeSession.currentStep === 'preview') {
                updateActiveSession((s) => ({ ...s, currentStep: 5 }));
              }
              setActiveView('calculator');
            }}
          />
        )}

        {activeView === 'quotation' && (
          <QuotationPreviewView
            settings={settings}
            session={activeSession}
            quoteSessions={quoteSessions}
            calc={calc}
            lineShareText={lineShareText}
            lineShareUrl={lineShareUrl}
            summaryLineShareText={summaryLineShareText}
            summaryLineShareUrl={summaryLineShareUrl}
            detailMode={quotationDetailMode}
            fontSizeMode={quotationFontSizeMode}
            autoSplitPages={quotationAutoSplitPages}
            includeOnlineLinkInShare={includeOnlineLinkInShare}
            onlineShareUrl={
              quotationPreviewTab === 'summary'
                ? activeOnlineLinkSummary
                : activeOnlineLinkFull
            }
            isCreatingOnlineLink={isCreatingOnlineLink}
            previewMode={quotationPreviewTab}
            onChangePreviewMode={setQuotationPreviewTab}
            onChangeDetailMode={setQuotationDetailMode}
            onChangeFontSizeMode={setQuotationFontSizeMode}
            onChangeAutoSplitPages={setQuotationAutoSplitPages}
            onToggleIncludeOnlineLink={setIncludeOnlineLinkInShare}
            onCreateOnlineLink={(v) => handleCreateOnlineLink(v)}
            onCopyOnlineLink={handleCopyOnlineLink}
            isExporting={isExporting}
            onJumpToStep={(step) => handleChangeWizardStep(step)}
            onSelectQuoteSession={handleSelectQuoteSession}
            onDeleteQuoteSession={handleDeleteQuoteSession}
            onEditQuoteSession={handleEditQuoteSession}
            onCreateNewQuote={handleCreateNewQuote}
            onDuplicateActiveQuote={handleDuplicateActiveQuote}
            onDuplicateQuoteSession={handleDuplicateQuoteSession}
            onUpdateQuoteStatus={handleUpdateQuoteStatus}
            onToggleAnonymousMode={() => {
              const nextVal = !activeSession.state.anonymousMode;
              updateActiveQuoteState((prev) => ({
                ...prev,
                anonymousMode: nextVal,
              }));
              showToast(
                nextVal
                  ? 'เปิดโหมดไม่ระบุตัวตน (แสดงเฉพาะใบเสนอราคา)'
                  : 'ปิดโหมดไม่ระบุตัวตน (แสดงข้อมูลโชว์รูมและเซลส์)'
              );
            }}
            onSaveAnonymousModePermanent={handleSaveAnonymousModePermanent}
            onCopyText={handleCopyText}
            onShareImage={handleShareImage}
            onExportImage={handleExportImage}
            onExportPdf={handleExportPdf}
            onPrintQuotation={handlePrintQuotation}
            onOpenGalleryGuide={handleOpenGalleryGuide}
            onOpenDesignSettings={() => {
              setSettingsInitialTab('design');
              setActiveView('settings');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeView === 'brochure' && (
          <BrochureShareView
            settings={settings}
            quoteSessions={quoteSessions}
            activeQuoteId={activeSession.id}
            onSelectQuoteSession={(sessionId) => setActiveQuoteId(sessionId)}
            onNotify={showToast}
          />
        )}

        {activeView === 'gallery' && (
          <VehicleColorsGalleryView
            settings={settings}
            activeSession={activeSession}
            onUpdateQuoteColor={(colorName) => {
              updateActiveQuoteState((prev) => ({
                ...prev,
                vehicleColor: colorName,
              }));
              showToast(`บันทึกสีรถ "${colorName}" ลงในใบเสนอราคาและข้อมูลส่งงานไฟแนนซ์แล้ว`);
            }}
            onNotify={showToast}
          />
        )}

        {activeView === 'finance' && (
          <FinanceSubmissionView
            settings={settings}
            quoteSessions={quoteSessions}
            activeQuoteId={activeSession.id}
            attachmentsByQuoteId={financeAttachmentsByQuoteId}
            onSelectQuoteSession={(sessionId) => setActiveQuoteId(sessionId)}
            onUpdateQuoteState={handleUpdateSessionStateById}
            onAddAttachments={handleAddFinanceAttachments}
            onReplaceAttachment={handleReplaceFinanceAttachment}
            onRetryUploadAttachment={handleRetryFinanceAttachment}
            onRemoveAttachment={handleRemoveFinanceAttachment}
            onClearAttachments={handleClearFinanceAttachments}
            onJumpToCalculatorStep={(sessionId, step) => {
              setActiveQuoteId(sessionId);
              handleEditQuoteSession(sessionId, step);
            }}
            onNotify={showToast}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            settings={settings}
            theme={theme}
            lastSavedAt={lastSavedAt}
            initialTab={settingsInitialTab}
            previewState={activeSession.state}
            onChangeTheme={(nextTheme) => {
              setTheme(nextTheme);
              try {
                localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
              } catch {
                // Ignore storage quota errors gracefully
              }
              showToast(
                nextTheme === 'dark'
                  ? 'เปลี่ยนเป็นโหมดกลางคืน (Dark Mode) แล้ว'
                  : 'เปลี่ยนเป็นโหมดสว่าง (Light Mode) แล้ว'
              );
            }}
            onSaveSettings={handleSaveSettings}
            onResetDefaults={handleResetDefaults}
            onNotify={showToast}
          />
        )}
          </div>
        </main>
      </div>

      {/* Mobile Gallery Save & Permission Guide Modal */}
      {galleryModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl">
            <div className="h-1 gold-copper-bar" />
            <div className="p-4 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${
                      galleryModal.permissionDenied
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                    }`}
                  >
                    {galleryModal.permissionDenied ? (
                      <AlertCircle className="w-5 h-5" />
                    ) : (
                      <ImageIcon className="w-5 h-5" />
                    )}
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
                      {galleryModal.permissionDenied
                        ? 'ระบบถูกปฏิเสธสิทธิ์บันทึกรูปภาพ'
                        : 'บันทึกรูปภาพลงแกลเลอรี (iPhone / Android)'}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      ชื่อไฟล์: <span className="font-mono-num">{galleryModal.filename}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGalleryModal(null)}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center cursor-pointer"
                  aria-label="ปิดหน้าต่าง"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {galleryModal.dataUrls.length > 0 && (
                <div className="space-y-3">
                  <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5 max-h-72 overflow-y-auto">
                    <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300 text-center">
                      กดค้างที่รูปภาพด้านล่าง แล้วเลือก &quot;บันทึกรูปภาพ&quot; / &quot;Add to Photos&quot;
                    </div>
                    {galleryModal.dataUrls.map((url, idx) => (
                      <div key={idx} className="space-y-1">
                        {galleryModal.dataUrls.length > 1 && (
                          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 text-center">
                            หน้า {idx + 1} / {galleryModal.dataUrls.length}
                          </div>
                        )}
                        <img
                          src={url}
                          alt={`${galleryModal.filename} ${idx + 1}`}
                          className="w-full max-h-60 object-contain rounded-lg mx-auto bg-white"
                        />
                      </div>
                    ))}
                  </div>
                  <a
                    href={galleryModal.dataUrls[0]}
                    download={galleryModal.filename}
                    className="btn-gold-copper w-full min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-extrabold rounded-xl inline-flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    ดาวน์โหลดไฟล์รูปภาพ ({galleryModal.filename.split('.').pop()?.toUpperCase()})
                  </a>
                </div>
              )}

              {/* Permission Guide for iPhone & Android */}
              <div className="space-y-2.5 text-xs">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  วิธีอนุญาตสิทธิ์เข้าถึงรูปภาพ / ดาวน์โหลด หากบันทึกไม่ได้
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">
                    สำหรับ iPhone / iPad (iOS)
                  </div>
                  <ol className="list-decimal pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                    <li>เปิดแอป <strong>การตั้งค่า (Settings)</strong> → <strong>แอป (Apps)</strong> → <strong>Safari</strong> (หรือ LINE / Chrome ที่ใช้อยู่)</li>
                    <li>แตะ <strong>รูปภาพ (Photos)</strong> แล้วเลือกอนุญาต <strong>เพิ่มรูปภาพเท่านั้น (Add Photos Only)</strong> หรือ <strong>ทั้งหมด</strong></li>
                    <li>หากกดปุ่มแชร์แล้ว ให้เลื่อนลงแล้วแตะ <strong>&quot;บันทึกรูปภาพ&quot; (Save Image)</strong> เพื่อลงแอป Photos ทันที</li>
                  </ol>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">
                    สำหรับ Android (Chrome / LINE)
                  </div>
                  <ol className="list-decimal pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                    <li>เปิด <strong>การตั้งค่า (Settings)</strong> → <strong>แอป (Apps)</strong> → เลือก <strong>Chrome</strong> หรือเบราว์เซอร์ที่ใช้งาน</li>
                    <li>แตะ <strong>การอนุญาต (Permissions)</strong> → <strong>รูปภาพและวิดีโอ (Photos and videos)</strong> → เลือก <strong>อนุญาต (Allow)</strong></li>
                    <li>ไฟล์รูปที่ดาวน์โหลดจะอยู่ในโฟลเดอร์ <strong>Downloads / Gallery</strong> ของเครื่องทันที</li>
                  </ol>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setGalleryModal(null)}
                className="w-full min-h-[44px] px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl cursor-pointer"
              >
                ปิดหน้าต่างนี้
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-[72px] md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 z-50 card-midnight-hero text-white text-xs sm:text-sm font-medium px-4 py-3 rounded-xl border border-amber-400/40 shadow-xl"
        >
          {toastMessage}
        </div>
      )}

      <footer className="no-print hidden md:block bg-[#070d1f] text-slate-300 border-t border-amber-400/20 mt-auto">
        {activeSession.state.anonymousMode ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-2 text-xs text-slate-400">
            <span>ใบเสนอราคารถยนต์ (โหมดไม่ระบุตัวตน)</span>
            <span>ไม่แสดงโลโก้ ชื่อโชว์รูม และข้อมูลติดต่อเซลส์</span>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
            <div>
              <span className="font-bold text-amber-300">
                {settings.showroom.showroomName}
              </span>{' '}
              · {settings.showroom.branchName}
            </div>
            <div className="font-mono-num text-slate-400">
              {settings.showroom.salesName} · {settings.showroom.salesPhone}
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
