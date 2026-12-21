import { BrochureAsset, CalculatedQuote, DealerSettings, QuoteState } from '../types/dealer';
import { formatTHB } from '../utils/finance';

export const OFFICIAL_BROCHURES: BrochureAsset[] = [
  {
    id: 'brochure-deepal-s05',
    title: 'DEEPAL S05 (BEV MAX / MAX LONG RANGE)',
    modelTag: 'DEEPAL S05',
    imageUrl: '/assets/aistudio/Deepal_S05_07d24b52.jpg',
    matchedModelIds: ['deepal-s05-ev', 'deepal-s05-reev'],
    highlights:
      'รุ่น BEV MAX 899,000 บาท / BEV MAX LONG RANGE 999,000 บาท · ฟรี DEEPAL PREMIUM CARE มูลค่า 250,000 บาท + Lifetime Battery Warranty',
  },
  {
    id: 'brochure-deepal-new-s07',
    title: 'DEEPAL NEW S07',
    modelTag: 'DEEPAL NEW S07',
    imageUrl: '/assets/aistudio/Deepal_NewS07_ee08f943.jpg',
    matchedModelIds: ['deepal-new-s07'],
    highlights:
      'รุ่น NEW S07 1,159,000 บาท · ฟรี DEEPAL PREMIUM CARE มูลค่า 250,000 บาท + Lifetime Battery Warranty',
  },
  {
    id: 'brochure-nevo-q05',
    title: 'NEVO Q05 (MAX / ULTRA)',
    modelTag: 'NEVO Q05',
    imageUrl: '/assets/aistudio/Nevo_Q05_e2ffbe18.jpg',
    matchedModelIds: ['changan-nevo-q05'],
    highlights:
      'รุ่น MAX 619,900 บาท / รุ่น ULTRA 679,900 บาท · ตารางผ่อน-ดาวน์ 36–84 งวด พร้อมสีตัวถังครบ 5 สี',
  },
  {
    id: 'brochure-lumin-dc',
    title: 'LUMIN DC',
    modelTag: 'LUMIN DC',
    imageUrl: '/assets/aistudio/LUIMN_DC_e310b11d.jpg',
    matchedModelIds: ['changan-lumin'],
    highlights:
      'รุ่น LUMIN DC 399,000 บาท · รับสิทธิ์ LUMIN BUDDY CARE มูลค่า 40,000 บาท พร้อมสีภายใน 2 โทน',
  },
];

export type SalesTemplateId =
  | 'intro_promo'
  | 'finance_summary'
  | 'follow_up_test_drive'
  | 'quick_line';

export type SalesPoliteEnding = 'neutral' | 'ka' | 'krub';

export interface SalesMessageTemplate {
  id: SalesTemplateId;
  label: string;
  description: string;
}

export const SALES_MESSAGE_TEMPLATES: SalesMessageTemplate[] = [
  {
    id: 'intro_promo',
    label: 'แนะนำรถ + โปรโมชั่น',
    description: 'ข้อความสุภาพแนะนำรุ่นรถ ราคา โปรโมชั่น และสิทธิประโยชน์ครบถ้วน',
  },
  {
    id: 'finance_summary',
    label: 'สรุปค่างวด + ดอกเบี้ย',
    description: 'เน้นตัวเลขเงินดาวน์ ยอดจัด ดอกเบี้ย และยอดผ่อนต่อเดือนชัดเจน',
  },
  {
    id: 'follow_up_test_drive',
    label: 'ติดตามลูกค้า / นัดทดลองขับ',
    description: 'ข้อความติดตามผลพร้อมชวนนัดทดลองขับที่โชว์รูม',
  },
  {
    id: 'quick_line',
    label: 'ส่งด่วนกระชับทาง LINE',
    description: 'ข้อความสั้น อ่านจบใน 10 วินาที สรุปราคา เงินดาวน์ และค่างวด',
  },
];

export function getDefaultFollowUpInvite(
  politeEnding: SalesPoliteEnding = 'neutral'
): string {
  if (politeEnding === 'ka') {
    return 'หากต้องการเข้าชมรถคันจริงหรือนัดหมายทดลองขับ สามารถแจ้งวันและเวลาที่สะดวกได้เลยนะคะ ยินดีจัดเตรียมรถไว้ต้อนรับค่ะ';
  }
  if (politeEnding === 'krub') {
    return 'หากต้องการเข้าชมรถคันจริงหรือนัดหมายทดลองขับ สามารถแจ้งวันและเวลาที่สะดวกได้เลยนะครับ ยินดีจัดเตรียมรถไว้ต้อนรับครับ';
  }
  return 'หากต้องการเข้าชมรถคันจริงหรือนัดหมายทดลองขับ สามารถแจ้งวันและเวลาที่สะดวกได้เลย ยินดีจัดเตรียมรถไว้ต้อนรับ';
}

export function matchBrochureIdsForModel(modelId: string): string[] {
  const matched = OFFICIAL_BROCHURES.filter((b) =>
    b.matchedModelIds.includes(modelId)
  ).map((b) => b.id);
  return matched.length > 0 ? matched : [OFFICIAL_BROCHURES[0].id];
}

export function buildSalesBrochureMessage(params: {
  templateId: SalesTemplateId;
  settings: DealerSettings;
  state: QuoteState;
  calc: CalculatedQuote;
  politeEnding?: SalesPoliteEnding;
  customFollowUpInvite?: string;
  includeVehicleDiscount?: boolean;
}): string {
  const {
    templateId,
    settings,
    state,
    calc,
    politeEnding = 'neutral',
    customFollowUpInvite,
    includeVehicleDiscount = true,
  } = params;

  const endSuffix =
    politeEnding === 'ka' ? 'ค่ะ' : politeEnding === 'krub' ? 'ครับ' : '';
  const greetingSuffix =
    politeEnding === 'ka' ? 'ค่ะ' : politeEnding === 'krub' ? 'ครับ' : '';

  const customerLine = state.customerName.trim()
    ? `เรียน คุณ${state.customerName.trim()}`
    : `สวัสดี${greetingSuffix}`;
  const modelFull = `${calc.trim.modelName} รุ่น ${calc.trim.trimName}`;
  const isAnon = Boolean(state.anonymousMode);
  const showroomName = isAnon
    ? ''
    : settings.showroom.showroomName || 'JIN MOTOR';
  const salesSignOff = isAnon
    ? ''
    : `\n\nสอบถามข้อมูลเพิ่มเติมหรือนัดดูรถได้ที่ ${showroomName}${
        settings.showroom.salesName ? ` (${settings.showroom.salesName})` : ''
      }${settings.showroom.salesPhone ? ` โทร ${settings.showroom.salesPhone}` : ''}`;

  const selectedFreebies = settings.freebiePresets
    .filter((f) => state.selectedFreebieIds.includes(f.id))
    .map((f) => f.label);

  const promoHighlights: string[] = [];
  if (includeVehicleDiscount && calc.vehicleDiscount > 0) {
    promoHighlights.push(`ส่วนลดตัวรถ ${formatTHB(calc.vehicleDiscount)} บาท`);
  }
  if (calc.downPaymentSubsidy > 0) {
    promoHighlights.push(`ช่วยดาวน์ ${formatTHB(calc.downPaymentSubsidy)} บาท`);
  }
  if (calc.specialDiscountActive && calc.specialInterestDiscountApplied > 0) {
    promoHighlights.push(
      `${calc.specialDiscountLabel} (ดอกเบี้ยลดเหลือ ${calc.rateAfterSpecialDiscount.toFixed(
        2
      )}%)`
    );
  }
  if (selectedFreebies.length > 0) {
    promoHighlights.push(
      `ของแถม: ${selectedFreebies.slice(0, 3).join(', ')}${
        selectedFreebies.length > 3
          ? ` และอีก ${selectedFreebies.length - 3} รายการ`
          : ''
      }`
    );
  }
  if (state.promotionNote.trim()) {
    promoHighlights.push(state.promotionNote.trim());
  }

  const netPriceLabel = includeVehicleDiscount
    ? 'ราคาหลังหักส่วนลด'
    : 'ราคาสุทธิ';

  const deliverySummaryLine =
    calc.customerRefundAmount > 0
      ? `• ยอดคืนเงินลูกค้าสุทธิ: ${formatTHB(calc.customerRefundAmount)} บาท`
      : `• รวมจ่ายวันรับรถสุทธิ: ${formatTHB(calc.totalDeliveryCashDue)} บาท`;

  const priceBlock = calc.isCashPurchase
    ? `• ราคาสุทธิ (ซื้อเงินสด): ${formatTHB(calc.netCarPrice)} บาท\n• ยอดชำระวันรับรถสุทธิ: ${formatTHB(
        calc.totalDeliveryCashDue
      )} บาท`
    : `• ${netPriceLabel}: ${formatTHB(calc.netCarPrice)} บาท\n• เงินดาวน์ (${calc.downPercentActual.toFixed(
        0
      )}%): ${formatTHB(calc.downPaymentGross)} บาท${
        calc.excessSubsidy > 0
          ? `\n• ซับดาวน์ส่วนเกิน (คืนลูกค้า): ${formatTHB(calc.excessSubsidy)} บาท`
          : ''
      }\n• ยอดจัดไฟแนนซ์: ${formatTHB(
        calc.financeAmount
      )} บาท\n• อัตราดอกเบี้ย: ${calc.effectiveInterestRate.toFixed(
        2
      )}% / ปี\n• ผ่อนชำระ: ${calc.tenorMonths} งวด — งวดละ ${formatTHB(
        calc.monthlyInstallment
      )} บาท/เดือน\n${deliverySummaryLine}`;

  let body = '';
  if (templateId === 'intro_promo') {
    body = `${customerLine} ขอส่งรายละเอียดโบรชัวร์พร้อมใบเสนอราคาสำหรับรถ ${modelFull} ให้พิจารณา${endSuffix}\n\nรายละเอียดรุ่นและข้อเสนอ:\n${priceBlock}${
      promoHighlights.length > 0
        ? `\n\nโปรโมชั่นและสิทธิพิเศษ:\n${promoHighlights
            .map((p) => `- ${p}`)
            .join('\n')}`
        : ''
    }`;
  } else if (templateId === 'finance_summary') {
    body = `${customerLine} สรุปตารางผ่อนและเงื่อนไขไฟแนนซ์รุ่น ${modelFull} มาให้ชมเพิ่มเติม${endSuffix}\n\n${priceBlock}${
      calc.enabledBenefitTexts.length > 0
        ? `\n\nสิทธิประโยชน์แพ็กเกจ ${calc.trim.packageTitle}:\n${calc.enabledBenefitTexts
            .slice(0, 4)
            .map((b) => `✓ ${b}`)
            .join('\n')}`
        : ''
    }`;
  } else if (templateId === 'follow_up_test_drive') {
    const inviteLine =
      customFollowUpInvite !== undefined && customFollowUpInvite.trim() !== ''
        ? customFollowUpInvite.trim()
        : getDefaultFollowUpInvite(politeEnding);
    body = `${customerLine} นำโบรชัวร์และใบเสนอราคา ${modelFull} มาฝากไว้เพื่อเปรียบเทียบ${endSuffix}\n\n${priceBlock}${
      promoHighlights.length > 0
        ? `\n\nแคมเปญรอบนี้: ${promoHighlights.join(' / ')}`
        : ''
    }${inviteLine ? `\n\n${inviteLine}` : ''}`;
  } else {
    body = `${customerLine} ส่งโบรชัวร์และใบเสนอราคา ${modelFull} ให้พิจารณา${endSuffix}\nราคาสุทธิ ${formatTHB(
      calc.netCarPrice
    )} บาท${
      calc.isCashPurchase
        ? ' (ซื้อเงินสด)'
        : ` | ดาวน์ ${formatTHB(calc.downPaymentGross)} บาท | ผ่อน ${
            calc.tenorMonths
          } งวด งวดละ ${formatTHB(calc.monthlyInstallment)} บาท`
    }`;
  }

  return `${body}${salesSignOff}`.trim();
}
