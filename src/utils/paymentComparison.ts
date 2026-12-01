import {
  CalculatedComparisonPlan,
  ComparisonPriceBasis,
  DealerSettings,
  PaymentComparisonPlanInput,
  QuoteState,
  TenorMonths,
} from '../types/dealer';
import { calculateQuote, formatTHB, formatTHBDecimal } from './finance';

export const COMPARISON_TENOR_CHOICES: {
  months: TenorMonths;
  years: number;
  label: string;
}[] = [
  { months: 48, years: 4, label: '48 งวด (4 ปี)' },
  { months: 60, years: 5, label: '60 งวด (5 ปี)' },
  { months: 72, years: 6, label: '72 งวด (6 ปี)' },
  { months: 84, years: 7, label: '84 งวด (7 ปี)' },
];

export const PLAN_LABELS = ['แบบ 1', 'แบบ 2', 'แบบ 3', 'แบบ 4'] as const;

export function createDefaultComparisonPlans(
  state: QuoteState,
  netCarPrice: number
): PaymentComparisonPlanInput[] {
  const downMode = state.downMode === 'amount' ? 'amount' : 'percent';
  const downPercent = Math.min(95, Math.max(0, state.downPercentInput || 25));
  const downAmount =
    downMode === 'amount'
      ? Math.max(0, state.downAmountInput || Math.round(netCarPrice * 0.25))
      : Math.round(netCarPrice * (downPercent / 100));

  const primaryTenor: TenorMonths =
    state.tenorMonths === 36 ? 60 : state.tenorMonths;
  const secondaryTenor: TenorMonths = primaryTenor === 84 ? 60 : 84;

  return [
    {
      id: 'plan-a',
      label: 'แบบ 1',
      downMode,
      downPercent,
      downAmount,
      tenorMonths: primaryTenor,
      customInterestRate: state.customInterestRate,
    },
    {
      id: 'plan-b',
      label: 'แบบ 2',
      downMode,
      downPercent,
      downAmount,
      tenorMonths: secondaryTenor,
      customInterestRate: state.customInterestRate,
    },
  ];
}

export function calculateComparisonPlans(
  settings: DealerSettings,
  baseState: QuoteState,
  plans: PaymentComparisonPlanInput[],
  overrideTrimId?: string
): CalculatedComparisonPlan[] {
  const effectiveTrimId = overrideTrimId || baseState.selectedTrimId;

  const rawResults = plans.map((plan) => {
    const planState: QuoteState = {
      ...baseState,
      selectedTrimId: effectiveTrimId,
      purchaseType: 'finance',
      downMode: plan.downMode,
      downPercentInput: plan.downPercent,
      downAmountInput: plan.downAmount,
      tenorMonths: plan.tenorMonths,
      customInterestRate: plan.customInterestRate,
    };
    const calc = calculateQuote(settings, planState);
    return {
      input: plan,
      calc,
    };
  });

  const baseMonthly = rawResults[0]?.calc.monthlyInstallment ?? 0;
  const baseInterest = rawResults[0]?.calc.totalInterest ?? 0;

  return rawResults.map((item, idx) => ({
    input: {
      ...item.input,
      label: PLAN_LABELS[idx] || `แบบ ${idx + 1}`,
    },
    calc: item.calc,
    monthlyDiffFromBase:
      idx === 0 ? 0 : item.calc.monthlyInstallment - baseMonthly,
    totalInterestDiffFromBase:
      idx === 0
        ? 0
        : Number((item.calc.totalInterest - baseInterest).toFixed(2)),
  }));
}

export function formatSignedTHB(diff: number): string {
  if (diff === 0) return 'แบบหลัก';
  const sign = diff > 0 ? '+' : '-';
  return `${sign}${formatTHB(Math.abs(diff))} ฿`;
}

export function buildPaymentComparisonLineText(params: {
  settings: DealerSettings;
  state: QuoteState;
  plans: CalculatedComparisonPlan[];
  priceBasis: ComparisonPriceBasis;
  customerName?: string;
  note?: string;
  politeEnding?: 'neutral' | 'ka' | 'krub';
}): string {
  const {
    settings,
    state,
    plans,
    priceBasis,
    customerName = state.customerName,
    note = '',
    politeEnding = 'neutral',
  } = params;

  if (plans.length === 0) return '';

  const firstCalc = plans[0].calc;
  const suffix =
    politeEnding === 'ka' ? 'ค่ะ' : politeEnding === 'krub' ? 'ครับ' : '';
  const basisLabel =
    priceBasis === 'actual'
      ? 'ยอดเสนอจริงตามเงื่อนไขไฟแนนซ์'
      : 'ยอดประมาณการเบื้องต้น';

  const lines: string[] = [
    `เปรียบเทียบค่างวดรถ ${firstCalc.trim.modelName} รุ่น ${firstCalc.trim.trimName}`,
    customerName.trim() ? `เรียน คุณ${customerName.trim()}` : '',
    `ราคารถสุทธิ: ${formatTHB(firstCalc.netCarPrice)} บาท`,
    `สถานะตัวเลข: ${basisLabel}`,
    '',
  ];

  plans.forEach((plan, index) => {
    const c = plan.calc;
    const pctText = Number.isInteger(Number(c.downPercentActual.toFixed(1)))
      ? `${Math.round(c.downPercentActual)}%`
      : `${c.downPercentActual.toFixed(1)}%`;

    lines.push(`[${plan.input.label}] ผ่อน ${c.tenorMonths} งวด (${c.tenorYears} ปี)`);
    lines.push(`• เงินดาวน์ (${pctText}): ${formatTHB(c.downPaymentGross)} บาท`);
    lines.push(`• ยอดจัดไฟแนนซ์: ${formatTHB(c.financeAmount)} บาท`);
    lines.push(
      `• ดอกเบี้ย: ${c.effectiveInterestRate.toFixed(2)}% ต่อปี${
        c.isRateUnavailable ? ' (โปรดระบุอัตราดอกเบี้ย)' : ''
      }`
    );
    lines.push(`• ค่างวด/เดือน: ${formatTHB(c.monthlyInstallment)} บาท`);
    if (index > 0) {
      const diff = plan.monthlyDiffFromBase;
      const diffText =
        diff === 0
          ? 'เท่ากับแบบ 1'
          : diff < 0
          ? `ประหยัดลง ${formatTHB(Math.abs(diff))} บาท/เดือน (เทียบแบบ 1)`
          : `เพิ่มขึ้น ${formatTHB(diff)} บาท/เดือน (เทียบแบบ 1)`;
      lines.push(`• ส่วนต่างค่างวด: ${diffText}`);
    }
    lines.push(`• ดอกเบี้ยรวม: ${formatTHBDecimal(c.totalInterest)} บาท`);
    lines.push('');
  });

  if (note.trim()) {
    lines.push(`หมายเหตุ: ${note.trim()}`);
    lines.push('');
  }

  lines.push(
    `หากสนใจแผนไหนหรือต้องการปรับยอดเงินดาวน์เพิ่มเติม แจ้งได้เลย${suffix ? ` ${suffix}` : ''}`
  );

  if (!state.anonymousMode) {
    lines.push('');
    lines.push(
      `${settings.showroom.showroomName || 'JIN MOTOR'}${
        settings.showroom.salesName ? ` (${settings.showroom.salesName})` : ''
      }${settings.showroom.salesPhone ? ` โทร ${settings.showroom.salesPhone}` : ''}`
    );
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
