import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  Calculator,
  Check,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  History,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  RotateCcw,
  Save,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import CollapsibleSection from './CollapsibleSection';
import {
  CalculatedComparisonPlan,
  CalculatedQuote,
  ComparisonPriceBasis,
  DealerSettings,
  PaymentComparisonPlanInput,
  QuoteState,
  SavedPaymentComparison,
  TenorMonths,
} from '../types/dealer';
import {
  exportDataUrlAsImage,
  shareFinanceFilesOnly,
  shareFinanceSubmissionToLine,
} from '../utils/exportQuote';
import { buildPaymentComparisonCanvasImage } from '../utils/comparisonCanvas';
import {
  calculateQuote,
  formatTHB,
  formatTHBDecimal,
  getLineShareUrl,
} from '../utils/finance';
import {
  buildPaymentComparisonLineText,
  calculateComparisonPlans,
  COMPARISON_TENOR_CHOICES,
  createDefaultComparisonPlans,
  formatSignedTHB,
  PLAN_LABELS,
} from '../utils/paymentComparison';

const SAVED_COMPARISONS_KEY = 'jin_motor_payment_comparisons_v1';
const POLITE_ENDING_STORAGE_KEY = 'jin_motor_sales_polite_ending_v1';

interface PaymentComparisonPanelProps {
  settings: DealerSettings;
  state: QuoteState;
  calc: CalculatedQuote;
  onApplyPlanToQuote: (plan: PaymentComparisonPlanInput, trimId: string) => void;
  onNotify?: (message: string) => void;
}

function loadSavedComparisons(): SavedPaymentComparison[] {
  try {
    const raw = localStorage.getItem(SAVED_COMPARISONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatSavedTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('th-TH', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

const ComparisonExportCard: React.FC<{
  sheetRef?: React.RefObject<HTMLDivElement | null>;
  settings: DealerSettings;
  state: QuoteState;
  plans: CalculatedComparisonPlan[];
  priceBasis: ComparisonPriceBasis;
  customerName: string;
  note: string;
}> = ({
  sheetRef,
  settings,
  state,
  plans,
  priceBasis,
  customerName,
  note,
}) => {
  if (plans.length === 0) return null;
  const firstCalc = plans[0].calc;
  const isAnonymous = Boolean(state.anonymousMode);
  const lowestMonthly = Math.min(...plans.map((p) => p.calc.monthlyInstallment));

  return (
    <div
      ref={sheetRef}
      className="w-full max-w-[820px] bg-white text-slate-900 border border-slate-200 rounded-2xl overflow-hidden shadow-sm"
      style={{ fontFamily: "'Noto Sans Thai', 'Prompt', sans-serif", lineHeight: 1.5 }}
    >
      {/* Top Gold-Copper Accent */}
      <div
        className="h-2 w-full"
        style={{
          background:
            'linear-gradient(90deg, #b45309 0%, #f59e0b 45%, #d97706 100%)',
        }}
      />

      {/* Dark Navy Header */}
      <div
        className="px-7 py-5 text-white flex items-center justify-between gap-4"
        style={{
          background: 'linear-gradient(135deg, #070d1f 0%, #162652 100%)',
        }}
      >
        <div className="space-y-1">
          <div className="text-xs font-bold tracking-wide text-amber-300 uppercase">
            ตารางเปรียบเทียบค่างวดรถยนต์ · Payment Comparison
          </div>
          <div className="text-2xl font-extrabold text-white">
            {firstCalc.trim.modelName} รุ่น {firstCalc.trim.trimName}
          </div>
          <div className="text-xs text-slate-300">
            {customerName.trim()
              ? `จัดทำสำหรับ คุณ${customerName.trim()} · `
              : ''}
            {priceBasis === 'actual'
              ? 'ยอดเสนอจริงตามเงื่อนไขไฟแนนซ์'
              : 'ยอดประมาณการเบื้องต้น'}
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[11px] text-slate-300">ราคารถสุทธิ</div>
          <div className="text-2xl font-extrabold tabular-nums text-amber-300">
            {formatTHB(firstCalc.netCarPrice)} บาท
          </div>
          {!isAnonymous && (
            <div className="text-[11px] text-slate-300 mt-1">
              {settings.showroom.showroomName || 'JIN MOTOR'}
              {settings.showroom.salesName
                ? ` · ${settings.showroom.salesName}`
                : ''}
            </div>
          )}
        </div>
      </div>

      {/* Comparison Table */}
      <div className="p-6 space-y-4">
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="py-3 px-4 text-xs font-bold w-[28%]">
                  รายละเอียดเงื่อนไข
                </th>
                {plans.map((p, idx) => (
                  <th
                    key={p.input.id}
                    className={`py-3 px-3 text-center text-sm font-extrabold border-l border-slate-700 ${
                      idx === 0 ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    <div>{p.input.label}</div>
                    <div className="text-[11px] font-normal text-slate-300 mt-0.5">
                      {p.calc.tenorMonths} งวด ({p.calc.tenorYears} ปี)
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              <tr className="bg-slate-50/70">
                <td className="py-3 px-4 font-bold text-slate-700">เงินดาวน์</td>
                {plans.map((p) => {
                  const pct = Math.round(p.calc.downPercentActual * 10) / 10;
                  return (
                    <td
                      key={p.input.id}
                      className="py-3 px-3 text-center font-bold tabular-nums border-l border-slate-200"
                    >
                      <div>{formatTHB(p.calc.downPaymentGross)} ฿</div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        ({pct}%)
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 px-4 font-bold text-slate-700">
                  ยอดจัดไฟแนนซ์
                </td>
                {plans.map((p) => (
                  <td
                    key={p.input.id}
                    className="py-3 px-3 text-center font-semibold tabular-nums border-l border-slate-200"
                  >
                    {formatTHB(p.calc.financeAmount)} ฿
                  </td>
                ))}
              </tr>

              <tr className="bg-slate-50/70">
                <td className="py-3 px-4 font-bold text-slate-700">
                  จำนวนงวด / ระยะเวลาผ่อน
                </td>
                {plans.map((p) => (
                  <td
                    key={p.input.id}
                    className="py-3 px-3 text-center font-bold tabular-nums border-l border-slate-200"
                  >
                    {p.calc.tenorMonths} งวด ({p.calc.tenorYears} ปี)
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 px-4 font-bold text-slate-700">
                  อัตราดอกเบี้ยต่อปี
                </td>
                {plans.map((p) => (
                  <td
                    key={p.input.id}
                    className="py-3 px-3 text-center font-bold tabular-nums border-l border-slate-200 text-sky-800"
                  >
                    {p.calc.effectiveInterestRate.toFixed(2)}%
                  </td>
                ))}
              </tr>

              <tr className="bg-amber-50/80">
                <td className="py-4 px-4 font-extrabold text-slate-950">
                  ค่างวด / เดือน
                </td>
                {plans.map((p) => {
                  const isLowest =
                    p.calc.monthlyInstallment === lowestMonthly &&
                    plans.length > 1;
                  return (
                    <td
                      key={p.input.id}
                      className="py-4 px-3 text-center tabular-nums border-l border-amber-200"
                    >
                      <div className="text-xl font-extrabold text-slate-950">
                        {formatTHB(p.calc.monthlyInstallment)} ฿
                      </div>
                      {isLowest && (
                        <div className="text-[11px] font-bold text-emerald-700 mt-0.5">
                          ค่างวดต่อเดือนต่ำสุด
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 px-4 font-bold text-slate-700">
                  ส่วนต่างค่างวด (เทียบแบบ 1)
                </td>
                {plans.map((p, idx) => (
                  <td
                    key={p.input.id}
                    className={`py-3 px-3 text-center font-bold tabular-nums border-l border-slate-200 ${
                      idx === 0
                        ? 'text-slate-500'
                        : p.monthlyDiffFromBase < 0
                        ? 'text-emerald-700'
                        : p.monthlyDiffFromBase > 0
                        ? 'text-amber-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {idx === 0
                      ? 'แบบหลัก'
                      : `${formatSignedTHB(p.monthlyDiffFromBase)} / ด.`}
                  </td>
                ))}
              </tr>

              <tr className="bg-slate-50/70">
                <td className="py-3 px-4 font-bold text-slate-700">
                  ดอกเบี้ยรวมตลอดสัญญา
                </td>
                {plans.map((p) => (
                  <td
                    key={p.input.id}
                    className="py-3 px-3 text-center font-semibold tabular-nums border-l border-slate-200 text-slate-700"
                  >
                    {formatTHBDecimal(p.calc.totalInterest)} ฿
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Footer Note & Contact */}
        <div className="flex items-start justify-between gap-4 pt-1 text-xs text-slate-600">
          <div className="space-y-1">
            <div className="font-bold text-slate-800">
              หมายเหตุ:{' '}
              {priceBasis === 'actual'
                ? 'ตัวเลขคำนวณตามอัตราดอกเบี้ยและเงื่อนไขไฟแนนซ์จริง'
                : 'ตัวเลขเป็นการประมาณการเบื้องต้น สามารถปรับเปลี่ยนเงินดาวน์และงวดได้'}
            </div>
            {note.trim() && (
              <div className="text-slate-600">{note.trim()}</div>
            )}
          </div>
          {!isAnonymous && (
            <div className="text-right shrink-0 text-slate-700">
              <div className="font-bold">
                {settings.showroom.showroomName || 'JIN MOTOR'}
              </div>
              <div>
                {settings.showroom.salesPhone || settings.showroom.phone}
                {settings.showroom.lineId
                  ? ` · LINE: ${settings.showroom.lineId}`
                  : ''}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const PaymentComparisonPanel: React.FC<PaymentComparisonPanelProps> = ({
  settings,
  state,
  calc,
  onApplyPlanToQuote,
  onNotify,
}) => {
  const [comparisonTrimId, setComparisonTrimId] = useState<string>(
    () => state.selectedTrimId
  );
  const [plans, setPlans] = useState<PaymentComparisonPlanInput[]>(() =>
    createDefaultComparisonPlans(state, calc.netCarPrice)
  );
  const [sharedDownMode, setSharedDownMode] = useState<'percent' | 'amount'>(
    () => (state.downMode === 'amount' ? 'amount' : 'percent')
  );
  const [sharedDownPercent, setSharedDownPercent] = useState<number>(
    () => state.downPercentInput || 25
  );
  const [sharedDownAmount, setSharedDownAmount] = useState<number>(() =>
    state.downMode === 'amount'
      ? state.downAmountInput
      : Math.round(calc.netCarPrice * ((state.downPercentInput || 25) / 100))
  );
  const [priceBasis, setPriceBasis] = useState<ComparisonPriceBasis>(() =>
    state.customInterestRate === null ? 'actual' : 'estimate'
  );
  const [comparisonNote, setComparisonNote] = useState<string>('');
  const [customerNameInput, setCustomerNameInput] = useState<string>(
    () => state.customerName || ''
  );
  const [customerPhoneInput, setCustomerPhoneInput] = useState<string>(
    () => state.customerPhone || ''
  );
  const [savedComparisons, setSavedComparisons] = useState<
    SavedPaymentComparison[]
  >(() => loadSavedComparisons());
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showPresetsAndTable, setShowPresetsAndTable] = useState(false);
  const [showDownMatrix, setShowDownMatrix] = useState(false);
  const [showCustomerAndEditor, setShowCustomerAndEditor] = useState(false);
  const [isExportingImage, setIsExportingImage] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [customLineMessage, setCustomLineMessage] = useState<string>('');
  const [isMessageEdited, setIsMessageEdited] = useState(false);
  const [politeEnding, setPoliteEnding] = useState<'neutral' | 'ka' | 'krub'>(
    () => {
      try {
        const saved = localStorage.getItem(POLITE_ENDING_STORAGE_KEY);
        if (saved === 'ka' || saved === 'krub' || saved === 'neutral') {
          return saved;
        }
      } catch {
        // Ignore storage errors
      }
      return 'neutral';
    }
  );

  // Sync trim & customer fields if Step 1 or Step 5 updates
  useEffect(() => {
    setComparisonTrimId(state.selectedTrimId);
  }, [state.selectedTrimId]);

  useEffect(() => {
    if (state.customerName) setCustomerNameInput(state.customerName);
  }, [state.customerName]);

  useEffect(() => {
    if (state.customerPhone) setCustomerPhoneInput(state.customerPhone);
  }, [state.customerPhone]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SAVED_COMPARISONS_KEY,
        JSON.stringify(savedComparisons)
      );
    } catch {
      // Ignore storage errors
    }
  }, [savedComparisons]);

  useEffect(() => {
    try {
      localStorage.setItem(POLITE_ENDING_STORAGE_KEY, politeEnding);
    } catch {
      // Ignore storage errors
    }
  }, [politeEnding]);

  const activeTrims = useMemo(
    () => settings.trims.filter((t) => t.active),
    [settings.trims]
  );

  const comparisonBaseCalc = useMemo(() => {
    const tempState: QuoteState = {
      ...state,
      selectedTrimId: comparisonTrimId,
      purchaseType: 'finance',
    };
    return calculateQuote(settings, tempState);
  }, [settings, state, comparisonTrimId]);

  const calculatedPlans = useMemo(
    () => calculateComparisonPlans(settings, state, plans, comparisonTrimId),
    [settings, state, plans, comparisonTrimId]
  );

  const generatedLineText = useMemo(
    () =>
      buildPaymentComparisonLineText({
        settings,
        state,
        plans: calculatedPlans,
        priceBasis,
        customerName: customerNameInput,
        note: comparisonNote,
        politeEnding,
      }),
    [
      settings,
      state,
      calculatedPlans,
      priceBasis,
      customerNameInput,
      comparisonNote,
      politeEnding,
    ]
  );

  useEffect(() => {
    if (!isMessageEdited) {
      setCustomLineMessage(generatedLineText);
    }
  }, [generatedLineText, isMessageEdited]);

  const lowestMonthlyInstallment = useMemo(() => {
    if (calculatedPlans.length === 0) return 0;
    return Math.min(
      ...calculatedPlans.map((p) => p.calc.monthlyInstallment)
    );
  }, [calculatedPlans]);

  const updatePlan = (
    planId: string,
    updater: (prev: PaymentComparisonPlanInput) => PaymentComparisonPlanInput
  ) => {
    setPlans((prev) => prev.map((p) => (p.id === planId ? updater(p) : p)));
    setIsMessageEdited(false);
  };

  const applySharedDownPaymentToAll = (
    mode: 'percent' | 'amount',
    pctVal: number,
    amtVal: number
  ) => {
    setSharedDownMode(mode);
    setSharedDownPercent(pctVal);
    setSharedDownAmount(amtVal);
    setPlans((prev) =>
      prev.map((p) => ({
        ...p,
        downMode: mode,
        downPercent: pctVal,
        downAmount: amtVal,
      }))
    );
    setIsMessageEdited(false);
  };

  const handleAddPlan = () => {
    if (plans.length >= 4) {
      onNotify?.('เปรียบเทียบได้สูงสุด 4 แผนพร้อมกัน');
      return;
    }
    const usedTenors = new Set(plans.map((p) => p.tenorMonths));
    const nextTenor: TenorMonths =
      COMPARISON_TENOR_CHOICES.find((t) => !usedTenors.has(t.months))?.months ||
      72;
    const basePlan = plans[0];
    const nextIdx = plans.length;

    const newPlan: PaymentComparisonPlanInput = {
      id: `plan-${Date.now()}-${nextIdx}`,
      label: PLAN_LABELS[nextIdx] || `แบบ ${nextIdx + 1}`,
      downMode: basePlan?.downMode || sharedDownMode,
      downPercent: basePlan?.downPercent ?? sharedDownPercent,
      downAmount: basePlan?.downAmount ?? sharedDownAmount,
      tenorMonths: nextTenor,
      customInterestRate: basePlan?.customInterestRate ?? state.customInterestRate,
    };

    setPlans((prev) => [...prev, newPlan]);
    setIsMessageEdited(false);
    onNotify?.(`เพิ่ม ${newPlan.label} (${nextTenor} งวด) แล้ว`);
  };

  const handleRemovePlan = (planId: string) => {
    if (plans.length <= 2) {
      onNotify?.('ต้องมีอย่างน้อย 2 แบบสำหรับเปรียบเทียบ');
      return;
    }
    setPlans((prev) =>
      prev
        .filter((p) => p.id !== planId)
        .map((p, idx) => ({
          ...p,
          label: PLAN_LABELS[idx] || `แบบ ${idx + 1}`,
        }))
    );
    setIsMessageEdited(false);
  };

  const handleApplyPreset60vs84 = () => {
    const mode = sharedDownMode;
    const pct = sharedDownPercent;
    const amt = sharedDownAmount;
    setPlans([
      {
        id: 'plan-a',
        label: 'แบบ 1',
        downMode: mode,
        downPercent: pct,
        downAmount: amt,
        tenorMonths: 60,
        customInterestRate: null,
      },
      {
        id: 'plan-b',
        label: 'แบบ 2',
        downMode: mode,
        downPercent: pct,
        downAmount: amt,
        tenorMonths: 84,
        customInterestRate: null,
      },
    ]);
    setIsMessageEdited(false);
    onNotify?.('จัดชุดเปรียบเทียบ 60 งวด vs 84 งวด (ดาวน์เท่ากัน) แล้ว');
  };

  const handleApplyPresetAll4Tenors = () => {
    const mode = sharedDownMode;
    const pct = sharedDownPercent;
    const amt = sharedDownAmount;
    setPlans([48, 60, 72, 84].map((months, idx) => ({
      id: `plan-preset-${months}`,
      label: PLAN_LABELS[idx],
      downMode: mode,
      downPercent: pct,
      downAmount: amt,
      tenorMonths: months as TenorMonths,
      customInterestRate: null,
    })));
    setIsMessageEdited(false);
    onNotify?.('สร้างตารางเปรียบเทียบครบทั้ง 48 / 60 / 72 / 84 งวดแล้ว');
  };

  const handleApplyPresetDownTiers = () => {
    const tenor = (plans[0]?.tenorMonths || state.tenorMonths || 60) as TenorMonths;
    setPlans(
      [10, 15, 20, 25].map((pct, idx) => ({
        id: `plan-down-${pct}`,
        label: `${PLAN_LABELS[idx]} (ดาวน์ ${pct}%)`,
        downMode: 'percent',
        downPercent: pct,
        downAmount: Math.round(comparisonBaseCalc.netCarPrice * (pct / 100)),
        tenorMonths: tenor,
        customInterestRate: null,
      }))
    );
    setIsMessageEdited(false);
    onNotify?.(`สร้างตารางเปรียบเทียบดาวน์ 10% / 15% / 20% / 25% (${tenor} งวด) แล้ว`);
  };

  const handleRecalculateFromCurrentQuote = () => {
    const currentNet = comparisonBaseCalc.netCarPrice;
    const nextMode = state.downMode === 'amount' ? 'amount' : 'percent';
    const nextPct = state.downPercentInput || 25;
    const nextAmt =
      nextMode === 'amount'
        ? state.downAmountInput
        : Math.round(currentNet * (nextPct / 100));

    setSharedDownMode(nextMode);
    setSharedDownPercent(nextPct);
    setSharedDownAmount(nextAmt);
    setPlans((prev) =>
      prev.map((p, idx) => ({
        ...p,
        downMode: idx === 0 ? nextMode : p.downMode,
        downPercent: idx === 0 ? nextPct : p.downPercent,
        downAmount: idx === 0 ? nextAmt : p.downAmount,
        tenorMonths:
          idx === 0 && state.tenorMonths !== 36
            ? state.tenorMonths
            : p.tenorMonths,
        customInterestRate:
          idx === 0 ? state.customInterestRate : p.customInterestRate,
      }))
    );
    setIsMessageEdited(false);
    onNotify?.('คำนวณค่างวดเปรียบเทียบใหม่ตามข้อมูลล่าสุดเรียบร้อยแล้ว');
  };

  const handleResetComparison = () => {
    const defaults = createDefaultComparisonPlans(
      state,
      comparisonBaseCalc.netCarPrice
    );
    setPlans(defaults);
    setComparisonNote('');
    setIsMessageEdited(false);
    setSharedDownMode(state.downMode === 'amount' ? 'amount' : 'percent');
    setSharedDownPercent(state.downPercentInput || 25);
    setSharedDownAmount(
      state.downMode === 'amount'
        ? state.downAmountInput
        : Math.round(
            comparisonBaseCalc.netCarPrice *
              ((state.downPercentInput || 25) / 100)
          )
    );
    onNotify?.('ล้างข้อมูลตารางเปรียบเทียบเรียบร้อยแล้ว');
  };

  const handleSaveComparison = () => {
    const cleanName = customerNameInput.trim() || 'ลูกค้าทั่วไป';
    const record: SavedPaymentComparison = {
      id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      savedAt: new Date().toISOString(),
      customerName: cleanName,
      customerPhone: customerPhoneInput.trim(),
      trimId: comparisonBaseCalc.trim.id,
      modelDisplayName: `${comparisonBaseCalc.trim.modelName} ${comparisonBaseCalc.trim.trimName}`,
      netCarPrice: comparisonBaseCalc.netCarPrice,
      priceBasis,
      note: comparisonNote.trim(),
      plans: plans.map((p) => ({ ...p })),
    };

    setSavedComparisons((prev) => [record, ...prev].slice(0, 30));
    setShowHistory(true);
    onNotify?.(`บันทึกตารางเปรียบเทียบสำหรับ "${cleanName}" เรียบร้อยแล้ว`);
  };

  const handleLoadSavedComparison = (record: SavedPaymentComparison) => {
    setComparisonTrimId(record.trimId);
    setPlans(record.plans.map((p) => ({ ...p })));
    setPriceBasis(record.priceBasis);
    setComparisonNote(record.note);
    setCustomerNameInput(
      record.customerName === 'ลูกค้าทั่วไป' ? '' : record.customerName
    );
    setCustomerPhoneInput(record.customerPhone);
    if (record.plans[0]) {
      setSharedDownMode(record.plans[0].downMode);
      setSharedDownPercent(record.plans[0].downPercent);
      setSharedDownAmount(record.plans[0].downAmount);
    }
    setIsMessageEdited(false);
    onNotify?.(`โหลดข้อมูลเปรียบเทียบของ "${record.customerName}" แล้ว`);
  };

  const handleDeleteSavedComparison = (id: string) => {
    setSavedComparisons((prev) => prev.filter((item) => item.id !== id));
    onNotify?.('ลบประวัติการเปรียบเทียบแล้ว');
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(customLineMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2000);
      onNotify?.('คัดลอกข้อความเปรียบเทียบค่างวดเรียบร้อยแล้ว');
    } catch {
      onNotify?.('ไม่สามารถคัดลอกข้อความอัตโนมัติได้');
    }
  };

  const buildImageFile = async (): Promise<File | null> => {
    try {
      const rendered = await buildPaymentComparisonCanvasImage({
        settings,
        state,
        plans: calculatedPlans,
        priceBasis,
        customerName: customerNameInput,
        note: comparisonNote,
        format: 'png',
      });
      return new File([rendered.blob], rendered.filename, {
        type: rendered.mimeType,
      });
    } catch {
      return null;
    }
  };

  const handleDownloadComparisonImage = async () => {
    setIsExportingImage(true);
    try {
      const rendered = await buildPaymentComparisonCanvasImage({
        settings,
        state,
        plans: calculatedPlans,
        priceBasis,
        customerName: customerNameInput,
        note: comparisonNote,
        format: 'png',
      });
      await exportDataUrlAsImage(
        rendered.dataUrl,
        rendered.filename,
        'png',
        `เปรียบเทียบค่างวด ${comparisonBaseCalc.trim.modelName}`
      );
      onNotify?.('บันทึกรูปตารางเปรียบเทียบค่างวดเรียบร้อยแล้ว');
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify?.('เกิดข้อผิดพลาดในการสร้างรูปตารางเปรียบเทียบ');
      }
    } finally {
      setIsExportingImage(false);
    }
  };

  const handleShareLineImageOnly = async () => {
    setIsExportingImage(true);
    try {
      const file = await buildImageFile();
      if (!file) {
        onNotify?.('ไม่สามารถสร้างรูปภาพเปรียบเทียบได้');
        return;
      }
      const res = await shareFinanceFilesOnly(
        [file],
        `เปรียบเทียบค่างวด ${comparisonBaseCalc.trim.modelName}`
      );
      if (res === 'shared') {
        onNotify?.('เปิดหน้าต่างส่งรูปตารางเปรียบเทียบเข้า LINE แล้ว');
      } else if (res === 'permission_denied') {
        onNotify?.('สิทธิ์การแชร์ถูกจำกัด กรุณากดดาวน์โหลดรูปตารางแทน');
      } else {
        onNotify?.('บันทึกรูปตารางเปรียบเทียบแล้ว สามารถส่งเข้า LINE ได้ทันที');
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify?.('ไม่สามารถส่งรูปภาพอัตโนมัติได้ กรุณากดดาวน์โหลดรูป');
      }
    } finally {
      setIsExportingImage(false);
    }
  };

  const handleShareLineImageAndText = async () => {
    setIsExportingImage(true);
    try {
      const file = await buildImageFile();
      const files = file ? [file] : [];
      const result = await shareFinanceSubmissionToLine(
        files,
        customLineMessage,
        `เปรียบเทียบค่างวด ${comparisonBaseCalc.trim.modelName}`
      );
      if (result === 'shared_with_files' || result === 'shared_text_only') {
        onNotify?.('เปิดหน้าต่างแชร์รูปภาพพร้อมข้อความเข้า LINE แล้ว');
      } else if (result === 'shared_files_only') {
        await navigator.clipboard.writeText(customLineMessage).catch(() => {});
        onNotify?.(
          'เปิดแชร์รูปตารางแล้ว และคัดลอกข้อความไว้ในคลิปบอร์ดให้วางในแชท LINE ได้ทันที'
        );
      } else {
        await navigator.clipboard.writeText(customLineMessage).catch(() => {});
        if (files.length > 0) {
          await shareFinanceFilesOnly(files, 'ตารางเปรียบเทียบค่างวด');
        }
        window.open(
          getLineShareUrl(customLineMessage),
          '_blank',
          'noopener,noreferrer'
        );
        onNotify?.('บันทึกรูป คัดลอกข้อความ และเปิดหน้าต่าง LINE แล้ว');
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        onNotify?.('ไม่สามารถแชร์อัตโนมัติได้ กรุณาใช้ปุ่มส่งข้อความหรือดาวน์โหลดรูป');
      }
    } finally {
      setIsExportingImage(false);
    }
  };

  return (
    <div
      id="payment-comparison-section"
      className="rounded-2xl border border-amber-300/70 dark:border-amber-400/35 bg-white dark:bg-slate-900/90 overflow-hidden shadow-sm scroll-mt-20"
    >
      <div className="h-1 gold-copper-bar" />

      <div className="p-4 sm:p-6 space-y-5">
        {/* Section Header + Top Action Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="space-y-1">
            <div className="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4" />
              <span>ระบบเปรียบเทียบค่างวดรถ (Payment Comparison)</span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-950 dark:text-white">
              เปรียบเทียบค่างวดหลายงวด / เงินดาวน์ เพื่อส่งให้ลูกค้าทาง LINE ทันที
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              เปรียบเทียบได้ 2–4 แผนพร้อมส่วนต่างค่างวดต่อเดือน โดยไม่ต้องสร้างใบเสนอราคาใหม่ทุกครั้ง
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddPlan}
              disabled={plans.length >= 4}
              className="min-h-[40px] px-3 py-1.5 text-xs font-bold btn-gold-copper rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>เพิ่มแผนเปรียบเทียบ ({plans.length}/4)</span>
            </button>

            <button
              type="button"
              onClick={handleRecalculateFromCurrentQuote}
              className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>คำนวณค่างวดใหม่</span>
            </button>

            <button
              type="button"
              onClick={handleResetComparison}
              className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ล้างข้อมูล</span>
            </button>
          </div>
        </div>

        {/* Row 1: Vehicle Model + Estimate/Actual Basis */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              รุ่นรถและราคาที่ใช้เปรียบเทียบ (ดึงจากขั้นตอนที่ 1–2 อัตโนมัติ)
            </label>
            <select
              value={comparisonTrimId}
              onChange={(e) => {
                setComparisonTrimId(e.target.value);
                setIsMessageEdited(false);
              }}
              className="w-full min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-bold bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              {activeTrims.map((trim) => (
                <option key={trim.id} value={trim.id}>
                  {trim.modelName} {trim.trimName} — ราคาปกติ{' '}
                  {formatTHB(trim.specialPrice)} ฿
                </option>
              ))}
            </select>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
              ราคาสุทธิที่ใช้คำนวณ:{' '}
              <span className="font-extrabold text-slate-900 dark:text-amber-300">
                {formatTHB(comparisonBaseCalc.netCarPrice)} บาท
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-1.5">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
              ระบุสถานะตัวเลขที่แจ้งลูกค้า
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPriceBasis('estimate');
                  setIsMessageEdited(false);
                }}
                className={`min-h-[44px] px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                  priceBasis === 'estimate'
                    ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 border-amber-400/60'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                ยอดประมาณการ
              </button>
              <button
                type="button"
                onClick={() => {
                  setPriceBasis('actual');
                  setIsMessageEdited(false);
                }}
                className={`min-h-[44px] px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                  priceBasis === 'actual'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                ยอดเสนอจริง
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Shared Down Payment Control (Change Down Payment Without Restarting) */}
        <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs sm:text-sm font-extrabold text-slate-950 dark:text-white">
                กำหนดเงินดาวน์ร่วมกันทุกแผน (ปรับเงินดาวน์ได้ทันทีโดยไม่ต้องเริ่มใหม่)
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                ปรับที่นี่เพื่ออัปเดตเงินดาวน์เท่ากันทุกแผน หรือแก้ไขแยกทีละแผนในการ์ดด้านล่างได้
              </div>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() => {
                  const pct =
                    comparisonBaseCalc.netCarPrice > 0
                      ? Math.round(
                          (sharedDownAmount / comparisonBaseCalc.netCarPrice) *
                            100
                        )
                      : sharedDownPercent;
                  applySharedDownPaymentToAll('percent', pct, sharedDownAmount);
                }}
                className={`px-3 py-1 text-xs font-bold rounded-md cursor-pointer ${
                  sharedDownMode === 'percent'
                    ? 'btn-gold-copper'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                คิดเป็น %
              </button>
              <button
                type="button"
                onClick={() => {
                  const amt = Math.round(
                    comparisonBaseCalc.netCarPrice * (sharedDownPercent / 100)
                  );
                  applySharedDownPaymentToAll('amount', sharedDownPercent, amt);
                }}
                className={`px-3 py-1 text-xs font-bold rounded-md cursor-pointer ${
                  sharedDownMode === 'amount'
                    ? 'btn-gold-copper'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ระบุเป็นบาท
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full sm:w-56">
              {sharedDownMode === 'percent' ? (
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    max={95}
                    step={1}
                    value={sharedDownPercent}
                    onChange={(e) => {
                      const pct = Math.min(
                        95,
                        Math.max(0, Number(e.target.value) || 0)
                      );
                      const amt = Math.round(
                        comparisonBaseCalc.netCarPrice * (pct / 100)
                      );
                      applySharedDownPaymentToAll('percent', pct, amt);
                    }}
                    className="w-full min-h-[42px] px-3.5 pr-9 py-2 text-sm font-extrabold font-mono-num bg-white dark:bg-slate-900 text-slate-950 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    %
                  </span>
                </div>
              ) : (
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={sharedDownAmount}
                    onChange={(e) => {
                      const amt = Math.max(0, Number(e.target.value) || 0);
                      const pct =
                        comparisonBaseCalc.netCarPrice > 0
                          ? Number(
                              (
                                (amt / comparisonBaseCalc.netCarPrice) *
                                100
                              ).toFixed(1)
                            )
                          : 0;
                      applySharedDownPaymentToAll('amount', pct, amt);
                    }}
                    className="w-full min-h-[42px] px-3.5 pr-12 py-2 text-sm font-extrabold font-mono-num bg-white dark:bg-slate-900 text-slate-950 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    บาท
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[30, 25, 20, 15, 10].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    const amt = Math.round(
                      comparisonBaseCalc.netCarPrice * (pct / 100)
                    );
                    applySharedDownPaymentToAll('percent', pct, amt);
                  }}
                  className={`min-h-[36px] px-3 py-1 text-xs font-bold font-mono-num rounded-lg border cursor-pointer ${
                    sharedDownMode === 'percent' &&
                    Math.abs(sharedDownPercent - pct) < 0.05
                      ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 border-amber-400/60'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {pct}% (
                  {formatTHB(
                    Math.round(comparisonBaseCalc.netCarPrice * (pct / 100))
                  )}
                  )
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 3: Editable Plan Cards (2-4 Plans) */}
        <div
          className={`grid grid-cols-1 gap-4 items-stretch ${
            plans.length === 2
              ? 'md:grid-cols-2'
              : plans.length === 3
              ? 'md:grid-cols-2 lg:grid-cols-3'
              : 'md:grid-cols-2 xl:grid-cols-4'
          }`}
        >
          {calculatedPlans.map((item, idx) => {
            const p = item.input;
            const c = item.calc;
            const isLowest =
              c.monthlyInstallment === lowestMonthlyInstallment &&
              calculatedPlans.length > 1;

            return (
              <div
                key={p.id}
                className={`liquid-swell-card h-full rounded-2xl border p-4 space-y-3 flex flex-col justify-between ${
                  idx === 0
                    ? 'border-amber-400 bg-amber-50/40 dark:bg-amber-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60'
                }`}
              >
                <div className="space-y-3">
                  {/* Card Title */}
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold text-slate-950 dark:text-white">
                        {p.label}{' '}
                        {idx === 0 && (
                          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                            · แบบหลัก
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        {c.tenorMonths} งวด ({c.tenorYears} ปี) · ดอกเบี้ย{' '}
                        {c.effectiveInterestRate.toFixed(2)}%
                      </div>
                    </div>

                    {plans.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlan(p.id)}
                        aria-label={`ลบ ${p.label}`}
                        className="min-w-[32px] min-h-[32px] rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Per-plan Down Payment */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      <span>เงินดาวน์ ({p.downMode === 'percent' ? '%' : 'บาท'})</span>
                      <button
                        type="button"
                        onClick={() =>
                          updatePlan(p.id, (prev) => ({
                            ...prev,
                            downMode:
                              prev.downMode === 'percent' ? 'amount' : 'percent',
                            downAmount:
                              prev.downMode === 'percent'
                                ? Math.round(
                                    c.netCarPrice * (prev.downPercent / 100)
                                  )
                                : prev.downAmount,
                            downPercent:
                              prev.downMode === 'amount' && c.netCarPrice > 0
                                ? Number(
                                    (
                                      (prev.downAmount / c.netCarPrice) *
                                      100
                                    ).toFixed(1)
                                  )
                                : prev.downPercent,
                          }))
                        }
                        className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        สลับเป็น {p.downMode === 'percent' ? 'บาท' : '%'}
                      </button>
                    </div>

                    <input
                      type="number"
                      min={0}
                      step={p.downMode === 'percent' ? 1 : 5000}
                      value={
                        p.downMode === 'percent' ? p.downPercent : p.downAmount
                      }
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        updatePlan(p.id, (prev) =>
                          prev.downMode === 'percent'
                            ? {
                                ...prev,
                                downPercent: Math.min(95, val),
                                downAmount: Math.round(
                                  c.netCarPrice * (Math.min(95, val) / 100)
                                ),
                              }
                            : {
                                ...prev,
                                downAmount: val,
                                downPercent:
                                  c.netCarPrice > 0
                                    ? Number(
                                        ((val / c.netCarPrice) * 100).toFixed(1)
                                      )
                                    : 0,
                              }
                        );
                      }}
                      className="w-full min-h-[38px] px-3 py-1.5 text-sm font-bold font-mono-num bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                      ดาวน์ {formatTHB(c.downPaymentGross)} ฿ (
                      {c.downPercentActual.toFixed(1)}%)
                    </div>
                  </div>

                  {/* Per-plan Tenor (48 / 60 / 72 / 84) */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      จำนวนงวด
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {COMPARISON_TENOR_CHOICES.map((t) => {
                        const active = p.tenorMonths === t.months;
                        return (
                          <button
                            key={t.months}
                            type="button"
                            onClick={() =>
                              updatePlan(p.id, (prev) => ({
                                ...prev,
                                tenorMonths: t.months,
                              }))
                            }
                            className={`min-h-[34px] py-1 text-xs font-extrabold font-mono-num rounded-lg border cursor-pointer ${
                              active
                                ? 'bg-slate-950 dark:bg-[#162652] text-amber-300 border-amber-400/60'
                                : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {t.months}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Interest Rate Override */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      <span>ดอกเบี้ยตั้งต้น (%)</span>
                      {p.customInterestRate !== null && (
                        <button
                          type="button"
                          onClick={() =>
                            updatePlan(p.id, (prev) => ({
                              ...prev,
                              customInterestRate: null,
                            }))
                          }
                          className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          ใช้ตามตาราง
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      step={0.01}
                      min={0}
                      max={25}
                      value={
                        p.customInterestRate !== null
                          ? p.customInterestRate
                          : c.tableRate ?? ''
                      }
                      placeholder={
                        c.isRateUnavailable
                          ? 'ระบุอัตราดอกเบี้ย'
                          : 'อัตโนมัติตามตาราง'
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        updatePlan(p.id, (prev) => ({
                          ...prev,
                          customInterestRate:
                            raw === ''
                              ? null
                              : Math.min(25, Math.max(0, Number(raw) || 0)),
                        }));
                      }}
                      className="w-full min-h-[36px] px-3 py-1 text-xs font-bold font-mono-num bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>

                {/* Computed Monthly Payment Highlight */}
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                      ค่างวด/เดือน
                    </span>
                    <span className="text-lg font-extrabold font-mono-num text-slate-950 dark:text-amber-300">
                      {formatTHB(c.monthlyInstallment)} ฿
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono-num">
                    <span className="text-slate-500 dark:text-slate-400">
                      เทียบแบบ 1
                    </span>
                    <span
                      className={`font-bold ${
                        idx === 0
                          ? 'text-slate-500 dark:text-slate-400'
                          : item.monthlyDiffFromBase < 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : item.monthlyDiffFromBase > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-600'
                      }`}
                    >
                      {idx === 0
                        ? isLowest
                          ? 'แบบหลัก (ต่ำสุด)'
                          : 'แบบหลัก'
                        : `${formatSignedTHB(item.monthlyDiffFromBase)}/ด.`}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onApplyPlanToQuote(p, comparisonTrimId)}
                    className="w-full min-h-[36px] px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg cursor-pointer transition-colors"
                  >
                    ใช้แผนนี้ในใบเสนอราคา
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Row 4: Collapsible Presets & Detailed Comparison Table */}
        <CollapsibleSection
          variant="subtle"
          title="ชุดเปรียบเทียบด่วน & ตารางสรุปตัวเลขละเอียด"
          summary={`เทียบ ${calculatedPlans.length} แผน · ค่างวดต่ำสุด ${formatTHB(lowestMonthlyInstallment)} ฿/ด.`}
          isOpen={showPresetsAndTable}
          onToggle={setShowPresetsAndTable}
          actionLabel={plans.length < 4 ? 'เพิ่มเติม' : undefined}
          onAction={plans.length < 4 ? handleAddPlan : undefined}
        >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
              ชุดเปรียบเทียบด่วน:
            </span>
            <button
              type="button"
              onClick={handleApplyPreset60vs84}
              className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl whitespace-nowrap cursor-pointer"
            >
              60 งวด vs 84 งวด (ดาวน์เท่ากัน)
            </button>
            <button
              type="button"
              onClick={handleApplyPresetAll4Tenors}
              className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl whitespace-nowrap cursor-pointer"
            >
              ครบ 4 งวด (48 / 60 / 72 / 84)
            </button>
            <button
              type="button"
              onClick={handleApplyPresetDownTiers}
              className="min-h-[40px] px-3 py-1.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-400/40 rounded-xl whitespace-nowrap cursor-pointer"
            >
              ดาวน์ 10 / 15 / 20 / 25%
            </button>
          </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto bg-white dark:bg-slate-950">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-950 dark:bg-[#162652] text-white">
                <th className="py-3 px-4 font-bold">รายการเปรียบเทียบ</th>
                {calculatedPlans.map((item, idx) => (
                  <th
                    key={item.input.id}
                    className={`py-3 px-3 text-center font-extrabold border-l border-slate-800 ${
                      idx === 0 ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    {item.input.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              <tr className="bg-slate-50/70 dark:bg-slate-900/40">
                <td className="py-2.5 px-4 font-bold text-slate-700 dark:text-slate-300">
                  เงินดาวน์
                </td>
                {calculatedPlans.map((item) => (
                  <td
                    key={item.input.id}
                    className="py-2.5 px-3 text-center font-bold font-mono-num border-l border-slate-200 dark:border-slate-800"
                  >
                    {formatTHB(item.calc.downPaymentGross)} ฿{' '}
                    <span className="text-[11px] font-normal text-slate-500">
                      ({item.calc.downPercentActual.toFixed(1)}%)
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-bold text-slate-700 dark:text-slate-300">
                  ยอดจัดไฟแนนซ์
                </td>
                {calculatedPlans.map((item) => (
                  <td
                    key={item.input.id}
                    className="py-2.5 px-3 text-center font-semibold font-mono-num border-l border-slate-200 dark:border-slate-800"
                  >
                    {formatTHB(item.calc.financeAmount)} ฿
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-50/70 dark:bg-slate-900/40">
                <td className="py-2.5 px-4 font-bold text-slate-700 dark:text-slate-300">
                  จำนวนงวด / ระยะเวลาผ่อน
                </td>
                {calculatedPlans.map((item) => (
                  <td
                    key={item.input.id}
                    className="py-2.5 px-3 text-center font-bold font-mono-num border-l border-slate-200 dark:border-slate-800"
                  >
                    {item.calc.tenorMonths} งวด ({item.calc.tenorYears} ปี)
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-bold text-slate-700 dark:text-slate-300">
                  อัตราดอกเบี้ยต่อปี
                </td>
                {calculatedPlans.map((item) => (
                  <td
                    key={item.input.id}
                    className="py-2.5 px-3 text-center font-bold font-mono-num border-l border-slate-200 dark:border-slate-800 text-sky-700 dark:text-sky-400"
                  >
                    {item.calc.effectiveInterestRate.toFixed(2)}%
                  </td>
                ))}
              </tr>
              <tr className="bg-amber-50/70 dark:bg-amber-500/10">
                <td className="py-3 px-4 font-extrabold text-slate-950 dark:text-white">
                  ค่างวด / เดือน
                </td>
                {calculatedPlans.map((item) => (
                  <td
                    key={item.input.id}
                    className="py-3 px-3 text-center font-extrabold font-mono-num text-base sm:text-lg text-slate-950 dark:text-amber-300 border-l border-amber-200/80 dark:border-amber-400/20"
                  >
                    {formatTHB(item.calc.monthlyInstallment)} ฿
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-bold text-slate-700 dark:text-slate-300">
                  ส่วนต่างค่างวด (เทียบแบบ 1)
                </td>
                {calculatedPlans.map((item, idx) => (
                  <td
                    key={item.input.id}
                    className={`py-2.5 px-3 text-center font-bold font-mono-num border-l border-slate-200 dark:border-slate-800 ${
                      idx === 0
                        ? 'text-slate-500 dark:text-slate-400'
                        : item.monthlyDiffFromBase < 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : item.monthlyDiffFromBase > 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-600'
                    }`}
                  >
                    {idx === 0
                      ? 'แบบหลัก'
                      : `${formatSignedTHB(item.monthlyDiffFromBase)} / ด.`}
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-50/70 dark:bg-slate-900/40">
                <td className="py-2.5 px-4 font-bold text-slate-700 dark:text-slate-300">
                  ดอกเบี้ยรวมตลอดสัญญา
                </td>
                {calculatedPlans.map((item) => (
                  <td
                    key={item.input.id}
                    className="py-2.5 px-3 text-center font-semibold font-mono-num border-l border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                  >
                    {formatTHBDecimal(item.calc.totalInterest)} ฿
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        </div>
        </CollapsibleSection>

        {/* Quick 4x4 Matrix: Down 10% / 15% / 20% / 25% x Tenor 48 / 60 / 72 / 84 */}
        <CollapsibleSection
          title="ตารางเทียบค่างวดด่วน (ดาวน์ 10–25% × 48–84 งวด)"
          subtitle="แตะช่องที่ต้องการเพื่อนำแผนนั้นไปใช้ในใบเสนอราคาทันที"
          summary="16 แผนผ่อนมาตรฐาน"
          isOpen={showDownMatrix}
          onToggle={() => setShowDownMatrix((v) => !v)}
        >
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto bg-white dark:bg-slate-950">
            <table className="w-full min-w-[540px] border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-950 dark:bg-[#162652] text-white">
                  <th className="py-2.5 px-3 text-left font-bold">เงินดาวน์ / งวด</th>
                  {([48, 60, 72, 84] as TenorMonths[]).map((t) => (
                    <th
                      key={t}
                      className="py-2.5 px-3 text-center font-extrabold border-l border-slate-800"
                    >
                      {t} งวด
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {[10, 15, 20, 25].map((pct) => (
                  <tr key={pct} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="py-2.5 px-3 font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                      <div>ดาวน์ {pct}%</div>
                      <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatTHB(Math.round(comparisonBaseCalc.netCarPrice * (pct / 100)))} ฿
                      </div>
                    </td>
                    {([48, 60, 72, 84] as TenorMonths[]).map((months) => {
                      const cellCalc = calculateQuote(settings, {
                        ...state,
                        selectedTrimId: comparisonTrimId,
                        purchaseType: 'finance',
                        downMode: 'percent',
                        downPercentInput: pct,
                        downAmountInput: Math.round(
                          comparisonBaseCalc.netCarPrice * (pct / 100)
                        ),
                        tenorMonths: months,
                        customInterestRate: null,
                      });
                      const isCurrent =
                        state.downMode === 'percent' &&
                        state.downPercentInput === pct &&
                        state.tenorMonths === months;
                      return (
                        <td
                          key={months}
                          className="p-1.5 border-l border-slate-200 dark:border-slate-800 text-center"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onApplyPlanToQuote(
                                {
                                  id: `matrix-${pct}-${months}`,
                                  label: `ดาวน์ ${pct}% · ${months} งวด`,
                                  downMode: 'percent',
                                  downPercent: pct,
                                  downAmount: Math.round(
                                    comparisonBaseCalc.netCarPrice * (pct / 100)
                                  ),
                                  tenorMonths: months,
                                  customInterestRate: null,
                                },
                                comparisonTrimId
                              );
                            }}
                            className={`w-full min-h-[54px] px-2 py-1.5 rounded-xl border transition-all cursor-pointer ${
                              isCurrent
                                ? 'bg-amber-400/20 border-amber-400 text-slate-950 dark:text-amber-200'
                                : 'bg-slate-50 hover:bg-amber-50 dark:bg-slate-900 dark:hover:bg-slate-800 border-transparent hover:border-amber-300'
                            }`}
                          >
                            {cellCalc.isRateUnavailable ? (
                              <span className="text-[11px] text-slate-400">—</span>
                            ) : (
                              <>
                                <div className="font-extrabold font-mono-num text-xs sm:text-sm text-slate-950 dark:text-white">
                                  {formatTHB(cellCalc.monthlyInstallment)} ฿
                                </div>
                                <div className="text-[10px] font-mono-num text-sky-700 dark:text-sky-400">
                                  ดบ. {cellCalc.effectiveInterestRate.toFixed(2)}%
                                </div>
                              </>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CollapsibleSection>

        {/* Row 5: Primary LINE Share Card + Collapsible Customer Save & Message Editor */}
        <div className="space-y-4 pt-1">
          {/* Primary 1-Tap LINE Share Controls */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-950 dark:text-white">
                  ส่งผลเปรียบเทียบให้ลูกค้าผ่าน LINE ทันที
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  ส่งได้ทั้งข้อความ รูปภาพตาราง หรือส่งพร้อมกันทั้ง 2 รูปแบบ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImagePreview((v) => !v)}
                className="min-h-[40px] px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>
                  {showImagePreview ? 'ซ่อนตัวอย่างรูปตาราง' : 'ดูตัวอย่างรูปตาราง'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                disabled={isExportingImage}
                onClick={handleShareLineImageAndText}
                className="sm:col-span-2 lg:col-span-1 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-extrabold bg-[#06C755] hover:bg-[#05b24c] disabled:opacity-60 text-white rounded-xl inline-flex items-center justify-center gap-2 shadow-sm whitespace-nowrap cursor-pointer transition-colors"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>
                  {isExportingImage ? 'กำลังสร้างรูป...' : 'แชร์ LINE (รูป + ข้อความ)'}
                </span>
              </button>

              <button
                type="button"
                disabled={isExportingImage}
                onClick={handleShareLineImageOnly}
                className="min-h-[46px] px-3 py-2 text-xs font-bold btn-gold-copper rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>ส่งเป็นรูปภาพ</span>
              </button>

              <a
                href={getLineShareUrl(customLineMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] px-3 py-2 text-xs font-bold bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5 text-[#06C755] shrink-0" />
                <span>ส่งเป็นข้อความ</span>
              </a>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="min-h-[46px] px-2.5 py-2 text-xs font-bold bg-slate-950 hover:bg-slate-800 dark:bg-[#162652] text-amber-300 rounded-xl inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  {copiedMsg ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedMsg ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                </button>

                <button
                  type="button"
                  disabled={isExportingImage}
                  onClick={handleDownloadComparisonImage}
                  className="min-h-[46px] px-2.5 py-2 text-xs font-bold bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>โหลดรูป</span>
                </button>
              </div>
            </div>
          </div>

          {/* Collapsible Customer Save, History & Editable LINE Text */}
          <CollapsibleSection
            variant="subtle"
            title="บันทึกข้อมูลลูกค้า ประวัติ & แก้ไขข้อความ LINE"
            summary={`${
              customerNameInput.trim()
                ? `ลูกค้า: คุณ${customerNameInput.trim()}`
                : 'ยังไม่ระบุชื่อลูกค้า'
            } · บันทึกแล้ว ${savedComparisons.length} รายการ`}
            icon={<BookmarkCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
            isOpen={showCustomerAndEditor}
            onToggle={setShowCustomerAndEditor}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Customer Info & Save History */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    บันทึกข้อมูลเปรียบเทียบรายลูกค้า
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowHistory((v) => !v)}
                    className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>
                      ประวัติที่บันทึกไว้ ({savedComparisons.length})
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={customerNameInput}
                    placeholder="ชื่อลูกค้า (เช่น คุณสมชาย)"
                    onChange={(e) => {
                      setCustomerNameInput(e.target.value);
                      setIsMessageEdited(false);
                    }}
                    className="min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <input
                    type="tel"
                    value={customerPhoneInput}
                    placeholder="เบอร์โทรลูกค้า (ถ้ามี)"
                    onChange={(e) => setCustomerPhoneInput(e.target.value)}
                    className="min-h-[42px] px-3 py-2 text-xs sm:text-sm font-mono-num bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={comparisonNote}
                    placeholder="หมายเหตุเพิ่มเติม (เช่น เงื่อนไขดอกเบี้ยพิเศษ)"
                    onChange={(e) => {
                      setComparisonNote(e.target.value);
                      setIsMessageEdited(false);
                    }}
                    className="flex-1 min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <button
                    type="button"
                    onClick={handleSaveComparison}
                    className="min-h-[42px] px-4 py-2 text-xs font-extrabold btn-gold-copper rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>บันทึกการเปรียบเทียบ</span>
                  </button>
                </div>

                {showHistory && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 max-h-60 overflow-y-auto">
                    {savedComparisons.length === 0 ? (
                      <div className="text-xs text-slate-500 dark:text-slate-400 py-2 text-center">
                        ยังไม่มีประวัติการเปรียบเทียบที่บันทึกไว้
                      </div>
                    ) : (
                      savedComparisons.map((rec) => (
                        <div
                          key={rec.id}
                          className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {rec.customerName}
                              {rec.customerPhone ? ` · ${rec.customerPhone}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {rec.modelDisplayName} · {rec.plans.length} แผน ·{' '}
                              {formatSavedTime(rec.savedAt)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleLoadSavedComparison(rec)}
                              className="min-h-[36px] px-2.5 py-1 text-[11px] font-bold bg-slate-950 dark:bg-[#162652] text-amber-300 rounded-lg cursor-pointer"
                            >
                              เปิดดู / แก้ไข
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedComparison(rec.id)}
                              aria-label="ลบประวัติ"
                              className="min-w-[36px] min-h-[36px] rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Right: Editable LINE Text Box */}
              <div className="lg:col-span-6 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-[#06C755]" />
                    <span>ข้อความเปรียบเทียบค่างวดสำหรับส่ง LINE</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'neutral', label: 'ไม่ใส่คำลงท้าย' },
                        { id: 'ka', label: 'ค่ะ' },
                        { id: 'krub', label: 'ครับ' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPoliteEnding(opt.id);
                          setIsMessageEdited(false);
                        }}
                        className={`min-h-[32px] px-2.5 py-0.5 text-[11px] font-bold rounded-lg border cursor-pointer ${
                          politeEnding === opt.id
                            ? 'btn-gold-copper border-amber-400'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={6}
                  value={customLineMessage}
                  onChange={(e) => {
                    setCustomLineMessage(e.target.value);
                    setIsMessageEdited(true);
                  }}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400 leading-relaxed"
                />
              </div>
            </div>
          </CollapsibleSection>
        </div>

        {/* Optional Visible Preview of the Export Card */}
        {showImagePreview && (
          <div className="pt-2 overflow-x-auto">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
              ตัวอย่างรูปภาพตารางเปรียบเทียบที่จะส่งให้ลูกค้าทาง LINE:
            </div>
            <ComparisonExportCard
              settings={settings}
              state={state}
              plans={calculatedPlans}
              priceBasis={priceBasis}
              customerName={customerNameInput}
              note={comparisonNote}
            />
          </div>
        )}
      </div>
    </div>
  );
};
