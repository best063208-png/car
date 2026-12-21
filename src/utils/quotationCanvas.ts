import { DEFAULT_QUOTATION_DESIGN } from '../data/defaultCatalog';
import {
  CalculatedQuote,
  DealerSettings,
  QuotationDesignConfig,
  QuotationDetailMode,
  QuotationFontSizeMode,
  QuoteState,
} from '../types/dealer';
import { ExportImageFormat } from './exportQuote';
import { formatTHB, formatTHBDecimal } from './finance';

export interface BuildQuotationCanvasParams {
  settings: DealerSettings;
  state: QuoteState;
  calc: CalculatedQuote;
  format?: ExportImageFormat;
  designOverride?: QuotationDesignConfig;
  detailMode?: QuotationDetailMode;
  fontSizeMode?: QuotationFontSizeMode;
  autoSplitPages?: boolean;
}

export interface QuotationCanvasResult {
  dataUrl: string;
  blob: Blob;
  filename: string;
  mimeType: string;
  width: number;
  height: number;
  pageNumber: number;
  totalPages: number;
  pageLabel: string;
}

export function resolveEffectiveBaseFontPx(
  fontSizeMode: QuotationFontSizeMode | undefined,
  configuredPx: number | undefined,
  detailMode: QuotationDetailMode
): number {
  const safeConfigured = Math.min(18, Math.max(12, Number(configuredPx) || 15));
  switch (fontSizeMode) {
    case 'medium':
      return 14;
    case 'large':
      return 15.5;
    case 'xlarge':
      return 17;
    case 'auto': {
      // Auto mobile-first font scale: keeps Thai digits & labels effortless to read on LINE without zooming
      if (detailMode === 'compact') return 16;
      if (detailMode === 'full') return 15;
      return Math.max(15.5, safeConfigured);
    }
    default:
      return safeConfigured;
  }
}

function hexLuminance(hex: string): number {
  const clean = (hex || '').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 0.5;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function getReadableTextOn(bgHex: string): string {
  return hexLuminance(bgHex) > 0.45 ? '#0f172a' : '#ffffff';
}

function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function pickAccentOnSurface(
  accentHex: string,
  surfaceHex: string,
  fallbackTextHex: string
): string {
  if (getContrastRatio(accentHex, surfaceHex) >= 3) {
    return accentHex;
  }
  return hexLuminance(surfaceHex) < 0.35 ? '#fbbf24' : fallbackTextHex;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

async function ensureThaiFontsLoaded(fontFamily: string): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.ready,
      document.fonts.load(`400 28px "${fontFamily}"`),
      document.fonts.load(`500 28px "${fontFamily}"`),
      document.fonts.load(`600 28px "${fontFamily}"`),
      document.fonts.load(`700 32px "${fontFamily}"`),
      document.fonts.load(`800 44px "${fontFamily}"`),
      document.fonts.load('600 28px "Noto Sans Thai"'),
      document.fonts.load('800 44px "Noto Sans Thai"'),
      document.fonts.load('600 28px "Sarabun"'),
    ]);
  } catch {
    await document.fonts.ready.catch(() => {});
  }
}

async function loadLogoImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try {
    let resolvedSrc = src;
    let revokeAfter = false;
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      const response = await fetch(src);
      if (response.ok) {
        const blob = await response.blob();
        resolvedSrc = URL.createObjectURL(blob);
        revokeAfter = true;
      }
    }
    return await new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (revokeAfter) {
          window.setTimeout(() => URL.revokeObjectURL(resolvedSrc), 1000);
        }
        resolve(img);
      };
      img.onerror = () => {
        if (revokeAfter) {
          URL.revokeObjectURL(resolvedSrc);
        }
        resolve(null);
      };
      img.src = resolvedSrc;
    });
  } catch {
    return null;
  }
}

function segmentThaiWords(text: string): string[] {
  const IntlWithSegmenter = Intl as typeof Intl & {
    Segmenter?: new (
      locale: string,
      options: { granularity: 'word' | 'grapheme' | 'sentence' }
    ) => { segment: (input: string) => Iterable<{ segment: string }> };
  };
  if (typeof IntlWithSegmenter.Segmenter === 'function') {
    const segmenter = new IntlWithSegmenter.Segmenter('th', {
      granularity: 'word',
    });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  return text.split(/(\s+)/);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = (text || '').trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const tokens = segmentThaiWords(trimmed);
    let currentLine = '';

    for (const token of tokens) {
      const candidate = currentLine + token;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine.trim()) {
          lines.push(currentLine.trimEnd());
          currentLine = token.trimStart();
        } else {
          let chunk = '';
          for (const ch of Array.from(token)) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          currentLine = chunk;
        }
      }
    }

    if (currentLine.trim()) {
      lines.push(currentLine.trimEnd());
    }
  }

  return lines;
}

interface KeyValueRow {
  label: string;
  value: string;
  valueColor?: string;
  labelColor?: string;
  bold?: boolean;
  dividerAbove?: boolean;
  muted?: boolean;
}

interface BulletItem {
  marker: string;
  markerColor: string;
  text: string;
  bold?: boolean;
}

interface RenderCardBlock {
  id: string;
  label: string;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, y: number) => void;
}

async function canvasToResult(
  canvas: HTMLCanvasElement,
  format: ExportImageFormat,
  filename: string,
  pageNumber: number,
  totalPages: number,
  pageLabel: string
): Promise<QuotationCanvasResult> {
  const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const dataUrl = canvas.toDataURL(mimeType, 0.96);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('ไม่สามารถสร้างไฟล์รูปภาพใบเสนอราคาได้'));
      },
      mimeType,
      0.96
    );
  });

  return {
    dataUrl,
    blob,
    filename,
    mimeType,
    width: canvas.width,
    height: canvas.height,
    pageNumber,
    totalPages,
    pageLabel,
  };
}

export async function buildQuotationCanvasPages(
  params: BuildQuotationCanvasParams
): Promise<QuotationCanvasResult[]> {
  const {
    settings,
    state,
    calc,
    format = 'png',
    designOverride,
  } = params;

  const { showroom } = settings;
  const design: QuotationDesignConfig = {
    ...DEFAULT_QUOTATION_DESIGN,
    ...(settings.quotationDesign || {}),
    ...(designOverride || {}),
  };

  const detailMode: QuotationDetailMode =
    params.detailMode || design.detailMode || 'standard';
  const fontSizeMode: QuotationFontSizeMode =
    params.fontSizeMode || design.fontSizeMode || 'large';
  const autoSplitPages =
    params.autoSplitPages ?? design.autoSplitPages ?? true;

  const fontStack = `"${design.fontFamily}", "Noto Sans Thai", "Sarabun", "Prompt", "Kanit", "IBM Plex Sans Thai", "Leelawadee UI", "Thonburi", "Tahoma", system-ui, sans-serif`;

  await ensureThaiFontsLoaded(design.fontFamily);

  const isAnonymous = Boolean(state.anonymousMode);
  const selectedFreebies = settings.freebiePresets.filter((f) =>
    state.selectedFreebieIds.includes(f.id)
  );

  const logoImg =
    !isAnonymous && showroom.logoUrl
      ? await loadLogoImage(showroom.logoUrl)
      : null;

  // Color tokens derived cleanly from design config
  const isBodyDark = hexLuminance(design.backgroundColor) < 0.35;
  const isHeaderDark = hexLuminance(design.headerBgColor) < 0.4;
  const isHeroDark = hexLuminance(design.tableHeaderBgColor) < 0.45;

  const mutedBodyColor = isBodyDark ? 'rgba(241,245,249,0.78)' : '#475569';
  const mutedHeaderColor = isHeaderDark
    ? 'rgba(248,250,252,0.82)'
    : 'rgba(15,23,42,0.72)';
  const subtleDivider = isBodyDark
    ? 'rgba(255,255,255,0.14)'
    : 'rgba(15,23,42,0.10)';
  const cardSurface = isBodyDark
    ? 'rgba(255,255,255,0.05)'
    : 'rgba(248,250,252,0.92)';
  const cardBorder = isBodyDark
    ? 'rgba(255,255,255,0.14)'
    : 'rgba(203,213,225,0.85)';

  const badgeTextColor = getReadableTextOn(design.primaryColor);
  const heroAccentColor = pickAccentOnSurface(
    design.primaryColor,
    design.tableHeaderBgColor,
    design.tableHeaderTextColor
  );
  const heroPositiveColor = isHeroDark ? '#34d399' : '#047857';
  const bodyAccentColor = pickAccentOnSurface(
    design.primaryColor,
    design.backgroundColor,
    design.textColor
  );
  const positiveBodyColor = isBodyDark ? '#34d399' : '#047857';

  // Fixed high-res mobile portrait canvas width (1080px for LINE sharp viewing without zoom)
  const W = 1080;
  const outerPad = 40;
  const contentW = W - outerPad * 2;
  const cardPadX = 36;
  const cardInnerW = contentW - cardPadX * 2;

  const effectiveBase = resolveEffectiveBaseFontPx(
    fontSizeMode,
    design.fontSizePx,
    detailMode
  );
  const scale = effectiveBase / 14;
  const fsLabel = Math.round(23 * scale);
  const fsBody = Math.round(26 * scale);
  const fsRowVal = Math.round(27 * scale);
  const fsSectionTitle = Math.round(29 * scale);
  const fsModel = Math.round(38 * scale);
  const fsShowroom = Math.round(33 * scale);
  const fsHeroNum = Math.round(52 * scale);

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = W;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('ไม่สามารถสร้าง Canvas สำหรับใบเสนอราคาได้');
  }

  // Build Data Sections according to QuotationDetailMode
  const priceRows: KeyValueRow[] = [
    { label: 'ราคาปกติ', value: `${formatTHB(calc.normalPrice)} บาท` },
  ];
  if (calc.baseSpecialPrice !== calc.normalPrice) {
    priceRows.push({
      label: 'ราคาพิเศษแคมเปญ',
      value: `${formatTHB(calc.baseSpecialPrice)} บาท`,
    });
  }
  if (calc.vehicleDiscount > 0) {
    priceRows.push({
      label: 'ส่วนลดราคาตัวรถ',
      value: `-${formatTHB(calc.vehicleDiscount)} บาท`,
      valueColor: positiveBodyColor,
    });
  }
  if (detailMode === 'full') {
    priceRows.push({
      label: 'มูลค่ารถก่อน VAT 7%',
      value: `${formatTHBDecimal(calc.priceBeforeVat)} บาท`,
      muted: true,
    });
    priceRows.push({
      label: 'ภาษีมูลค่าเพิ่ม VAT 7% (รวมในราคารถ)',
      value: `${formatTHBDecimal(calc.carVatAmount)} บาท`,
      muted: true,
    });
  }
  priceRows.push({
    label: 'ราคารถสุทธิ',
    value: `${formatTHB(calc.netCarPrice)} บาท`,
    bold: true,
    dividerAbove: true,
  });

  const financeRows: KeyValueRow[] = calc.isCashPurchase
    ? [
        {
          label: 'รูปแบบการซื้อ',
          value: 'ซื้อเงินสด (ชำระเต็มจำนวน)',
          valueColor: positiveBodyColor,
          bold: true,
        },
        {
          label: 'ราคารถสุทธิ',
          value: `${formatTHB(calc.netCarPrice)} บาท`,
          bold: true,
        },
        ...(detailMode !== 'compact'
          ? [
              {
                label: 'ยอดจัดไฟแนนซ์ / ดอกเบี้ย',
                value: 'ไม่มี (0 บาท)',
                muted: true,
              },
            ]
          : []),
      ]
    : detailMode === 'compact'
    ? [
        {
          label: `เงินดาวน์ (${calc.downPercentActual.toFixed(1)}%)`,
          value: `${formatTHB(calc.netDownPayment)} บาท`,
          bold: true,
        },
        {
          label: 'ยอดจัดไฟแนนซ์',
          value: `${formatTHB(calc.financeAmount)} บาท`,
        },
        {
          label: `ผ่อน ${calc.tenorMonths} งวด (${calc.effectiveInterestRate.toFixed(2)}% ต่อปี)`,
          value: `${formatTHB(calc.monthlyInstallment)} บาท/ด.`,
          valueColor: bodyAccentColor,
          bold: true,
          dividerAbove: true,
        },
      ]
    : [
        {
          label: `เงินดาวน์ (${calc.downPercentActual.toFixed(1)}%)`,
          value: `${formatTHB(calc.downPaymentGross)} บาท`,
        },
        ...(calc.downPaymentSubsidy > 0
          ? [
              {
                label: 'หักส่วนลดเพิ่มเป็นเงินดาวน์',
                value: `-${formatTHB(calc.downPaymentSubsidy)} บาท`,
                valueColor: positiveBodyColor,
              },
            ]
          : []),
        {
          label: 'เงินดาวน์คงเหลือ',
          value: `${formatTHB(calc.netDownPayment)} บาท`,
          bold: true,
        },
        ...(calc.excessSubsidy > 0
          ? [
              {
                label: 'ซับดาวน์ส่วนเกิน (คืนลูกค้า)',
                value: `${formatTHB(calc.excessSubsidy)} บาท`,
                labelColor: positiveBodyColor,
                valueColor: positiveBodyColor,
                bold: true,
              },
            ]
          : []),
        {
          label: 'ยอดจัดไฟแนนซ์',
          value: `${formatTHB(calc.financeAmount)} บาท`,
          bold: true,
          dividerAbove: true,
        },
        ...(detailMode === 'full' && calc.tableRate !== null
          ? [
              {
                label: 'อัตราดอกเบี้ยตารางมาตรฐาน',
                value: `${calc.baseInterestRate.toFixed(2)}% ต่อปี`,
                muted: true,
              },
            ]
          : []),
        {
          label: 'อัตราดอกเบี้ยสุทธิ',
          value: `${calc.effectiveInterestRate.toFixed(2)}% ต่อปี`,
          muted: true,
        },
        ...(calc.specialDiscountActive
          ? [
              {
                label: calc.specialDiscountLabel,
                value: `${calc.baseInterestRate.toFixed(2)}% → ${calc.rateAfterSpecialDiscount.toFixed(2)}%`,
                labelColor: positiveBodyColor,
                valueColor: positiveBodyColor,
              },
            ]
          : []),
        ...(detailMode === 'full' && calc.earlyPaymentDiscountApplied > 0
          ? [
              {
                label: 'ส่วนลดดอกเบี้ยชำระงวดแรกวันรับรถ',
                value: `-${calc.earlyPaymentDiscountApplied.toFixed(2)}% ต่อปี`,
                labelColor: positiveBodyColor,
                valueColor: positiveBodyColor,
              },
            ]
          : []),
        {
          label: `ดอกเบี้ยทั้งหมด (${calc.tenorYears} ปี)`,
          value: `${formatTHBDecimal(calc.totalInterest)} บาท`,
          muted: true,
        },
        {
          label: 'ยอดชำระรวมตลอดสัญญา',
          value: `${formatTHBDecimal(calc.totalPayable)} บาท`,
          muted: true,
        },
      ];

  const deliveryRows: KeyValueRow[] = [];
  if (calc.isCashPurchase) {
    deliveryRows.push({
      label: 'ราคารถสุทธิ (ซื้อสด)',
      value: `${formatTHB(calc.netCarPrice)} บาท`,
    });
  } else {
    deliveryRows.push({
      label: 'เงินดาวน์คงเหลือ',
      value: `${formatTHB(calc.netDownPayment)} บาท`,
    });
    if (calc.excessSubsidy > 0) {
      deliveryRows.push({
        label: 'หักซับดาวน์ส่วนเกิน (คืนลูกค้า)',
        value: `-${formatTHB(calc.excessSubsidy)} บาท`,
        labelColor: positiveBodyColor,
        valueColor: positiveBodyColor,
        bold: true,
      });
    }
    if (calc.downPaymentSubsidy > 0 && detailMode !== 'compact') {
      deliveryRows.push({
        label: 'ค่า VAT 7% (กรณีซับดาวน์)',
        value: calc.includeVat
          ? `${formatTHB(calc.subsidyVatAmount)} บาท`
          : 'ไม่เก็บ (0 บาท)',
      });
    }
  }
  if (detailMode === 'compact') {
    const otherFees =
      calc.registrationFee +
      calc.redPlateDeposit +
      calc.firstInstallmentDueOnDelivery +
      calc.customDeliveryTotal +
      (!calc.isCashPurchase && calc.includeVat ? calc.subsidyVatAmount : 0);
    if (otherFees > 0) {
      deliveryRows.push({
        label: 'ค่าจดทะเบียน ป้ายแดง และอื่น ๆ',
        value: `${formatTHB(otherFees)} บาท`,
      });
    }
  } else {
    if (calc.registrationFee > 0) {
      deliveryRows.push({
        label: 'ค่าจดทะเบียน',
        value: `${formatTHB(calc.registrationFee)} บาท`,
      });
    }
    if (calc.redPlateDeposit > 0) {
      deliveryRows.push({
        label: 'ค่ามัดจำป้ายแดง (ได้คืนเมื่อรับป้ายขาว)',
        value: `${formatTHB(calc.redPlateDeposit)} บาท`,
      });
    }
    if (calc.firstInstallmentDueOnDelivery > 0) {
      deliveryRows.push({
        label: 'ค่างวดงวดแรก (วันรับรถ)',
        value: `${formatTHB(calc.firstInstallmentDueOnDelivery)} บาท`,
      });
    }
    calc.customDeliveryItemsParsed.forEach((item, idx) => {
      deliveryRows.push({
        label:
          item.category === 'accessory'
            ? `ค่าอุปกรณ์ตกแต่ง: ${item.label || `รายการที่ ${idx + 1}`}`
            : item.label || `ค่าใช้จ่ายอื่น ๆ ${idx + 1}`,
        value: `${formatTHB(item.amount)} บาท`,
      });
    });
  }
  if (calc.bookingDeposit > 0) {
    deliveryRows.push({
      label: 'หักเงินจอง',
      value: `-${formatTHB(calc.bookingDeposit)} บาท`,
      labelColor: positiveBodyColor,
      valueColor: positiveBodyColor,
      bold: true,
    });
  }

  const benefitSource =
    detailMode === 'compact'
      ? calc.enabledBenefitTexts.slice(0, 4)
      : calc.enabledBenefitTexts;
  const benefitBullets: BulletItem[] = benefitSource.map((txt) => ({
    marker: '•',
    markerColor: bodyAccentColor,
    text: txt,
  }));
  if (detailMode === 'compact' && calc.enabledBenefitTexts.length > 4) {
    benefitBullets.push({
      marker: '+',
      markerColor: positiveBodyColor,
      text: `และสิทธิประโยชน์เพิ่มเติมอีก ${calc.enabledBenefitTexts.length - 4} รายการ`,
      bold: true,
    });
  }

  const freebieBullets: BulletItem[] = [
    ...(detailMode === 'compact'
      ? selectedFreebies.slice(0, 4)
      : selectedFreebies
    ).map((f) => ({
      marker: '+',
      markerColor: positiveBodyColor,
      text: f.label,
    })),
    ...(detailMode === 'compact' && selectedFreebies.length > 4
      ? [
          {
            marker: '+',
            markerColor: positiveBodyColor,
            text: `และของแถมอื่น ๆ อีก ${selectedFreebies.length - 4} รายการ`,
            bold: true,
          },
        ]
      : []),
    ...(state.customFreebieNote.trim()
      ? [
          {
            marker: '+',
            markerColor: positiveBodyColor,
            text: state.customFreebieNote.trim(),
          },
        ]
      : []),
    ...(state.promotionNote.trim()
      ? [
          {
            marker: '★',
            markerColor: bodyAccentColor,
            text: `โปรโมชั่น: ${state.promotionNote.trim()}`,
            bold: true,
          },
        ]
      : []),
  ];

  // Measurement helpers
  const lineHBody = Math.round(fsBody * 1.44);
  const measureRowsHeight = (rows: KeyValueRow[]): number => {
    let h = 0;
    for (const row of rows) {
      if (row.dividerAbove) h += 16;
      mCtx.font = `${row.bold ? '800' : '600'} ${fsRowVal}px ${fontStack}`;
      const valW = mCtx.measureText(row.value).width;
      const maxLabelW = Math.max(240, cardInnerW - valW - 28);
      mCtx.font = `${row.bold ? '700' : '500'} ${fsBody}px ${fontStack}`;
      const labelLines = wrapText(mCtx, row.label, maxLabelW);
      h += Math.max(1, labelLines.length) * lineHBody + 18;
    }
    return h;
  };

  const measureBulletsHeight = (items: BulletItem[]): number => {
    let h = 0;
    const bFs = fsBody - 2;
    const lineH = Math.round(bFs * 1.46);
    for (const item of items) {
      mCtx.font = `${item.bold ? '600' : '400'} ${bFs}px ${fontStack}`;
      const lines = wrapText(mCtx, item.text, cardInnerW - 36);
      h += Math.max(1, lines.length) * lineH + 12;
    }
    return h;
  };

  // Measure Header
  let headerH = 148;
  let anonTitleLines: string[] = ['ใบเสนอราคารถยนต์'];
  let anonSubLines: string[] = ['รายละเอียดราคา เงื่อนไขการชำระเงิน และสิทธิประโยชน์'];
  let showroomLines: string[] = [];
  let branchLines: string[] = [];
  let addressLines: string[] = [];

  if (isAnonymous) {
    mCtx.font = `800 ${fsShowroom + 4}px ${fontStack}`;
    anonTitleLines = wrapText(mCtx, 'ใบเสนอราคารถยนต์', contentW);
    mCtx.font = `500 ${fsLabel}px ${fontStack}`;
    anonSubLines = wrapText(
      mCtx,
      'รายละเอียดราคา เงื่อนไขการชำระเงิน และสิทธิประโยชน์',
      contentW
    );
    headerH =
      36 +
      anonTitleLines.length * Math.round((fsShowroom + 4) * 1.28) +
      10 +
      anonSubLines.length * Math.round(fsLabel * 1.38) +
      32;
  } else if (design.logoPosition === 'center') {
    mCtx.font = `800 ${fsShowroom}px ${fontStack}`;
    showroomLines = wrapText(mCtx, showroom.showroomName || '', contentW - 40);
    if (showroom.branchName) {
      mCtx.font = `600 ${fsLabel}px ${fontStack}`;
      branchLines = wrapText(mCtx, showroom.branchName, contentW - 40);
    }
    if (showroom.address && detailMode !== 'compact') {
      mCtx.font = `400 ${fsLabel - 1}px ${fontStack}`;
      addressLines = wrapText(mCtx, showroom.address, contentW - 40);
    }
    let endOffset =
      28 +
      92 +
      42 +
      Math.max(1, showroomLines.length) * Math.round(fsShowroom * 1.24);
    if (branchLines.length > 0) endOffset += branchLines.length * Math.round(fsLabel * 1.35);
    if (addressLines.length > 0) endOffset += addressLines.length * Math.round(fsLabel * 1.3);
    headerH = endOffset + 66;
  } else {
    const isRight = design.logoPosition === 'right';
    const maxTextW = Math.max(360, contentW - 92 - (isRight ? 40 : 280));
    mCtx.font = `800 ${fsShowroom}px ${fontStack}`;
    showroomLines = wrapText(mCtx, showroom.showroomName || '', maxTextW);
    if (showroom.branchName) {
      mCtx.font = `600 ${fsLabel}px ${fontStack}`;
      branchLines = wrapText(mCtx, showroom.branchName, maxTextW);
    }
    if (showroom.address && detailMode !== 'compact') {
      mCtx.font = `400 ${fsLabel - 1}px ${fontStack}`;
      addressLines = wrapText(mCtx, showroom.address, maxTextW);
    }
    let endOffset =
      50 + Math.max(1, showroomLines.length) * Math.round(fsShowroom * 1.24);
    if (branchLines.length > 0) endOffset += branchLines.length * Math.round(fsLabel * 1.35);
    if (addressLines.length > 0) endOffset += addressLines.length * Math.round(fsLabel * 1.3);
    headerH = Math.max(152, endOffset + 26);
  }

  // Measure Vehicle & Customer Strip
  mCtx.font = `800 ${fsModel}px ${fontStack}`;
  const modelTitle = `${calc.trim.modelName} — ${calc.trim.trimName}`;
  const modelLines = wrapText(mCtx, modelTitle, contentW);
  const subParts = [
    calc.trim.brand,
    `ระบบขับเคลื่อน ${calc.trim.powertrain}`,
    `แพ็กเกจ ${calc.trim.packageTitle}`,
    ...(state.vehicleColor?.trim() ? [`สีรถ ${state.vehicleColor.trim()}`] : []),
  ];
  mCtx.font = `500 ${fsLabel}px ${fontStack}`;
  const subLines = wrapText(mCtx, subParts.join(' · '), contentW);

  const hasCustomerInfo = Boolean(
    state.customerName.trim() ||
      state.customerPhone.trim() ||
      state.bookingDetails?.trim()
  );
  let customerBoxH = 0;
  let custLines: string[] = [];
  if (hasCustomerInfo) {
    const custParts: string[] = [];
    if (state.customerName.trim()) custParts.push(`ลูกค้า: คุณ${state.customerName.trim()}`);
    if (state.customerPhone.trim()) custParts.push(`โทร: ${state.customerPhone.trim()}`);
    if (state.bookingDetails?.trim()) custParts.push(state.bookingDetails.trim());
    mCtx.font = `600 ${fsLabel + 1}px ${fontStack}`;
    custLines = wrapText(mCtx, custParts.join('   |   '), contentW - 44);
    customerBoxH = 22 + custLines.length * Math.round((fsLabel + 1) * 1.42) + 18;
  }

  const vehicleStripH =
    32 +
    Math.round(fsLabel * 1.25) +
    modelLines.length * Math.round(fsModel * 1.24) +
    10 +
    subLines.length * Math.round(fsLabel * 1.38) +
    (hasCustomerInfo ? 18 + customerBoxH : 0) +
    28;

  // Hero KPI Strip
  const heroSubText = calc.isCashPurchase
    ? 'ชำระเต็มจำนวน (ไม่มีดอกเบี้ย · ไม่จัดไฟแนนซ์)'
    : `ผ่อน ${calc.tenorMonths} งวด (${calc.tenorYears} ปี) · ดอกเบี้ย ${calc.effectiveInterestRate.toFixed(2)}% ต่อปี${
        calc.specialDiscountActive ? ` (${calc.specialDiscountLabel})` : ''
      }${state.payFirstInstallmentOnDelivery ? ' · ชำระงวดแรกวันรับรถ' : ''}`;
  mCtx.font = `600 ${fsLabel}px ${fontStack}`;
  const heroSubLines = wrapText(mCtx, heroSubText, contentW - 48);
  const kpiH = Math.round(166 * Math.max(1, scale * 0.94));
  const heroCardH = kpiH + 16 + heroSubLines.length * Math.round(fsLabel * 1.38) + 32;
  const heroStripH = 32 + heroCardH + 32;

  const sectionHeaderH = 68;
  const netDueBoxH = 82;

  // Common draw utilities for section headers & rows
  const drawSectionHeader = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    badgeNum: string,
    title: string
  ) => {
    const bSize = 36;
    drawRoundedRectPath(ctx, x, y, bSize, bSize, 9);
    ctx.fillStyle = design.primaryColor;
    ctx.fill();
    ctx.fillStyle = badgeTextColor;
    ctx.font = `800 ${fsLabel}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText(badgeNum, x + bSize / 2, y + 26);
    ctx.textAlign = 'left';

    ctx.fillStyle = design.sectionTitleColor;
    ctx.font = `800 ${fsSectionTitle}px ${fontStack}`;
    ctx.fillText(title, x + bSize + 14, y + 28);

    ctx.fillStyle = subtleDivider;
    ctx.fillRect(x, y + 50, cardInnerW, 2);
  };

  const drawKeyValueRows = (
    ctx: CanvasRenderingContext2D,
    x: number,
    startY: number,
    rows: KeyValueRow[]
  ): number => {
    let y = startY;
    for (const row of rows) {
      if (row.dividerAbove) {
        ctx.fillStyle = subtleDivider;
        ctx.fillRect(x, y - 4, cardInnerW, 2);
        y += 16;
      }

      ctx.font = `${row.bold ? '800' : '600'} ${fsRowVal}px ${fontStack}`;
      const valW = ctx.measureText(row.value).width;
      const maxLabelW = Math.max(240, cardInnerW - valW - 28);

      ctx.font = `${row.bold ? '700' : '500'} ${fsBody}px ${fontStack}`;
      const lines = wrapText(ctx, row.label, maxLabelW);

      const baselineY = y + fsBody;

      ctx.fillStyle =
        row.labelColor || (row.bold ? design.textColor : mutedBodyColor);
      ctx.font = `${row.bold ? '700' : '500'} ${fsBody}px ${fontStack}`;
      lines.forEach((line, idx) => {
        ctx.fillText(line, x, baselineY + idx * lineHBody);
      });

      ctx.fillStyle =
        row.valueColor || (row.muted ? mutedBodyColor : design.textColor);
      ctx.font = `${row.bold ? '800' : '600'} ${fsRowVal}px ${fontStack}`;
      ctx.textAlign = 'right';
      ctx.fillText(row.value, x + cardInnerW, baselineY);
      ctx.textAlign = 'left';

      y += Math.max(1, lines.length) * lineHBody + 18;
    }
    return y;
  };

  const drawBullets = (
    ctx: CanvasRenderingContext2D,
    items: BulletItem[],
    startX: number,
    startY: number
  ): number => {
    let by = startY;
    const bFs = fsBody - 2;
    const lineH = Math.round(bFs * 1.46);
    for (const item of items) {
      ctx.font = `${item.bold ? '600' : '400'} ${bFs}px ${fontStack}`;
      const lines = wrapText(ctx, item.text, cardInnerW - 36);

      ctx.fillStyle = item.markerColor;
      ctx.font = `800 ${bFs}px ${fontStack}`;
      ctx.fillText(item.marker, startX, by + bFs);

      ctx.fillStyle = design.textColor;
      ctx.font = `${item.bold ? '600' : '400'} ${bFs}px ${fontStack}`;
      lines.forEach((line, idx) => {
        ctx.fillText(line, startX + 32, by + bFs + idx * lineH);
      });

      by += Math.max(1, lines.length) * lineH + 12;
    }
    return by;
  };

  // Build Modular RenderCardBlocks
  const blocks: RenderCardBlock[] = [];

  // Block 1: Price & Discount
  const card1H = 26 + sectionHeaderH + measureRowsHeight(priceRows) + 16;
  blocks.push({
    id: 'price',
    label: 'สรุปราคารถและส่วนลด',
    height: card1H,
    draw: (ctx, y) => {
      drawRoundedRectPath(ctx, outerPad, y, contentW, card1H, 20);
      ctx.fillStyle = cardSurface;
      ctx.fill();
      ctx.strokeStyle = cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      drawSectionHeader(ctx, outerPad + cardPadX, y + 28, '1', 'สรุปราคารถและส่วนลด');
      drawKeyValueRows(ctx, outerPad + cardPadX, y + 28 + sectionHeaderH, priceRows);
    },
  });

  // Block 2: Finance & Installments
  const card2H = 26 + sectionHeaderH + measureRowsHeight(financeRows) + 16;
  blocks.push({
    id: 'finance',
    label: calc.isCashPurchase ? 'การชำระเงินสด' : 'รายละเอียดการผ่อนและยอดจัด',
    height: card2H,
    draw: (ctx, y) => {
      drawRoundedRectPath(ctx, outerPad, y, contentW, card2H, 20);
      ctx.fillStyle = cardSurface;
      ctx.fill();
      ctx.strokeStyle = cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      drawSectionHeader(
        ctx,
        outerPad + cardPadX,
        y + 28,
        '2',
        calc.isCashPurchase
          ? 'รูปแบบการชำระเงิน (ซื้อสด)'
          : detailMode === 'compact'
          ? 'รายละเอียดเงินดาวน์และค่างวด'
          : 'รายละเอียดการผ่อนและยอดจัด'
      );
      drawKeyValueRows(ctx, outerPad + cardPadX, y + 28 + sectionHeaderH, financeRows);
    },
  });

  // Block 3: Delivery Day Expenses
  const card3H =
    26 + sectionHeaderH + measureRowsHeight(deliveryRows) + 18 + netDueBoxH + 28;
  blocks.push({
    id: 'delivery',
    label: 'ยอดชำระวันรับรถ',
    height: card3H,
    draw: (ctx, y) => {
      drawRoundedRectPath(ctx, outerPad, y, contentW, card3H, 20);
      ctx.fillStyle = cardSurface;
      ctx.fill();
      ctx.strokeStyle = cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      drawSectionHeader(ctx, outerPad + cardPadX, y + 28, '3', 'ยอดชำระวันรับรถ');
      const afterRowsY = drawKeyValueRows(
        ctx,
        outerPad + cardPadX,
        y + 28 + sectionHeaderH,
        deliveryRows
      );

      const totalBoxY = afterRowsY + 6;
      drawRoundedRectPath(
        ctx,
        outerPad + cardPadX,
        totalBoxY,
        cardInnerW,
        netDueBoxH,
        16
      );
      ctx.fillStyle = `${design.primaryColor}1A`;
      ctx.fill();
      ctx.strokeStyle = design.primaryColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      const isRefund = calc.customerRefundAmount > 0;
      const netDueLabel = isRefund ? 'ยอดคืนเงินลูกค้าสุทธิ' : 'ยอดชำระวันรับรถสุทธิ';
      const netDueColor = isRefund ? positiveBodyColor : design.sectionTitleColor;
      ctx.fillStyle = netDueColor;
      ctx.font = `800 ${fsSectionTitle}px ${fontStack}`;
      const netLabelW = ctx.measureText(netDueLabel).width;
      ctx.fillText(netDueLabel, outerPad + cardPadX + 24, totalBoxY + 51);

      const netDueText = isRefund
        ? `${formatTHB(calc.customerRefundAmount)} บาท (คืนลูกค้า)`
        : `${formatTHB(calc.totalDeliveryCashDue)} บาท`;
      let netDueFs = fsSectionTitle + 8;
      const maxNetDueW = cardInnerW - 48 - netLabelW - 24;
      while (netDueFs > 20) {
        ctx.font = `800 ${netDueFs}px ${fontStack}`;
        if (ctx.measureText(netDueText).width <= maxNetDueW) break;
        netDueFs -= 2;
      }
      ctx.fillStyle = netDueColor;
      ctx.font = `800 ${netDueFs}px ${fontStack}`;
      ctx.textAlign = 'right';
      ctx.fillText(netDueText, outerPad + cardPadX + cardInnerW - 24, totalBoxY + 53);
      ctx.textAlign = 'left';
    },
  });

  // Block 4A: Package Benefits
  const hasBenefitsBlock = benefitBullets.length > 0;
  if (hasBenefitsBlock) {
    const card4AH = 28 + sectionHeaderH + measureBulletsHeight(benefitBullets) + 18;
    blocks.push({
      id: 'benefits',
      label: 'สิทธิประโยชน์ที่ได้รับ',
      height: card4AH,
      draw: (ctx, y) => {
        drawRoundedRectPath(ctx, outerPad, y, contentW, card4AH, 20);
        ctx.fillStyle = cardSurface;
        ctx.fill();
        ctx.strokeStyle = cardBorder;
        ctx.lineWidth = 2;
        ctx.stroke();

        drawSectionHeader(
          ctx,
          outerPad + cardPadX,
          y + 28,
          '4',
          `สิทธิประโยชน์ที่ได้รับ (${calc.trim.packageTitle})`
        );
        drawBullets(ctx, benefitBullets, outerPad + cardPadX, y + 28 + sectionHeaderH);
      },
    });
  }

  // Block 4B: Showroom Freebies, Promotion & Notes
  const hasFreebiesBlock = freebieBullets.length > 0;
  const noteTrimmed = state.quoteNote.trim();
  const financeNoteTrimmed =
    detailMode === 'full' ? (state.financeNote || '').trim() : '';
  let noteLines: string[] = [];
  let financeNoteLines: string[] = [];
  if (noteTrimmed) {
    mCtx.font = `500 ${fsLabel}px ${fontStack}`;
    noteLines = wrapText(mCtx, `หมายเหตุเพิ่มเติม: ${noteTrimmed}`, cardInnerW - 36);
  }
  if (financeNoteTrimmed) {
    mCtx.font = `500 ${fsLabel}px ${fontStack}`;
    financeNoteLines = wrapText(
      mCtx,
      `หมายเหตุไฟแนนซ์: ${financeNoteTrimmed}`,
      cardInnerW - 36
    );
  }

  if (hasFreebiesBlock || noteTrimmed || financeNoteTrimmed) {
    let card4BH = 28;
    if (hasFreebiesBlock) {
      card4BH += sectionHeaderH + measureBulletsHeight(freebieBullets) + 12;
    }
    if (noteTrimmed) {
      card4BH += 10 + noteLines.length * Math.round(fsLabel * 1.42) + 32;
    }
    if (financeNoteTrimmed) {
      card4BH += 10 + financeNoteLines.length * Math.round(fsLabel * 1.42) + 32;
    }
    card4BH += 18;

    blocks.push({
      id: 'freebies',
      label: 'ของแถม โปรโมชั่น และหมายเหตุ',
      height: card4BH,
      draw: (ctx, y) => {
        drawRoundedRectPath(ctx, outerPad, y, contentW, card4BH, 20);
        ctx.fillStyle = cardSurface;
        ctx.fill();
        ctx.strokeStyle = cardBorder;
        ctx.lineWidth = 2;
        ctx.stroke();

        let yb = y + 28;
        if (hasFreebiesBlock) {
          drawSectionHeader(
            ctx,
            outerPad + cardPadX,
            yb,
            hasBenefitsBlock ? '+' : '4',
            'ของแถมและโปรโมชั่นเพิ่มเติมจากโชว์รูม'
          );
          yb += sectionHeaderH;
          yb = drawBullets(ctx, freebieBullets, outerPad + cardPadX, yb);
          yb += 8;
        }
        if (noteTrimmed) {
          const boxH = noteLines.length * Math.round(fsLabel * 1.42) + 30;
          drawRoundedRectPath(ctx, outerPad + cardPadX, yb, cardInnerW, boxH, 12);
          ctx.fillStyle = isBodyDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.04)';
          ctx.fill();
          let ny = yb + 34;
          ctx.fillStyle = mutedBodyColor;
          ctx.font = `500 ${fsLabel}px ${fontStack}`;
          for (const nl of noteLines) {
            ctx.fillText(nl, outerPad + cardPadX + 16, ny);
            ny += Math.round(fsLabel * 1.42);
          }
          yb += boxH + 10;
        }
        if (financeNoteTrimmed) {
          const boxH = financeNoteLines.length * Math.round(fsLabel * 1.42) + 30;
          drawRoundedRectPath(ctx, outerPad + cardPadX, yb, cardInnerW, boxH, 12);
          ctx.fillStyle = isBodyDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.04)';
          ctx.fill();
          let ny = yb + 34;
          ctx.fillStyle = mutedBodyColor;
          ctx.font = `500 ${fsLabel}px ${fontStack}`;
          for (const nl of financeNoteLines) {
            ctx.fillText(nl, outerPad + cardPadX + 16, ny);
            ny += Math.round(fsLabel * 1.42);
          }
        }
      },
    });
  }

  // Paginate blocks onto crisp 1080px portrait pages
  const topBarH = 12;
  const sectionGap = 24;
  const footerH = !isAnonymous ? 116 : 56;
  const contHeaderH = 128;
  const MAX_MOBILE_PAGE_H = 1780;

  interface PlannedPage {
    isFirst: boolean;
    blocks: RenderCardBlock[];
    height: number;
  }

  const firstPageIntroH = topBarH + headerH + vehicleStripH + heroStripH + 28;
  const plannedPages: PlannedPage[] = [];

  if (!autoSplitPages) {
    const blocksH =
      blocks.reduce((sum, b) => sum + b.height, 0) +
      Math.max(0, blocks.length - 1) * sectionGap;
    plannedPages.push({
      isFirst: true,
      blocks,
      height: firstPageIntroH + blocksH + 32 + footerH,
    });
  } else {
    let currentBlocks: RenderCardBlock[] = [];
    let isFirst = true;
    let usedY = firstPageIntroH;

    for (const block of blocks) {
      const gap = currentBlocks.length > 0 ? sectionGap : 0;
      const projectedEnd = usedY + gap + block.height + 32 + footerH;

      // Always keep at least Price block on Page 1; split cleanly before overflowing mobile portrait budget
      if (currentBlocks.length > 0 && projectedEnd > MAX_MOBILE_PAGE_H) {
        plannedPages.push({
          isFirst,
          blocks: currentBlocks,
          height: usedY + 32 + footerH,
        });
        isFirst = false;
        currentBlocks = [block];
        usedY = topBarH + contHeaderH + 24 + block.height;
      } else {
        currentBlocks.push(block);
        usedY += gap + block.height;
      }
    }

    if (currentBlocks.length > 0) {
      plannedPages.push({
        isFirst,
        blocks: currentBlocks,
        height: usedY + 32 + footerH,
      });
    }
  }

  // Paint helper functions for Page 1 header/hero, Continuation header, and Footer
  const paintPageOneHeader = (ctx: CanvasRenderingContext2D): number => {
    let curY = topBarH;

    // 1. HEADER BANNER
    ctx.fillStyle = design.headerBgColor;
    ctx.fillRect(0, curY, W, headerH);

    const drawLogo = (lx: number, ly: number, size: number) => {
      drawRoundedRectPath(ctx, lx, ly, size, size, 18);
      ctx.save();
      ctx.clip();
      if (logoImg) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(lx, ly, size, size);
        const pad = 6;
        const ratio = Math.min(
          (size - pad * 2) / (logoImg.naturalWidth || 1),
          (size - pad * 2) / (logoImg.naturalHeight || 1)
        );
        const dw = (logoImg.naturalWidth || size) * ratio;
        const dh = (logoImg.naturalHeight || size) * ratio;
        ctx.drawImage(
          logoImg,
          lx + (size - dw) / 2,
          ly + (size - dh) / 2,
          dw,
          dh
        );
      } else {
        ctx.fillStyle = design.tableHeaderBgColor;
        ctx.fillRect(lx, ly, size, size);
        ctx.fillStyle = heroAccentColor;
        ctx.font = `800 28px ${fontStack}`;
        ctx.textAlign = 'center';
        ctx.fillText(
          (showroom.showroomName || 'CAR').slice(0, 3).toUpperCase(),
          lx + size / 2,
          ly + size / 2 + 10
        );
        ctx.textAlign = 'left';
      }
      ctx.restore();

      drawRoundedRectPath(ctx, lx, ly, size, size, 18);
      ctx.strokeStyle = isHeaderDark
        ? 'rgba(255,255,255,0.2)'
        : 'rgba(15,23,42,0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();
    };

    const drawHeaderPill = (
      px: number,
      py: number,
      align: 'left' | 'center' | 'right' = 'left'
    ) => {
      const label = 'ใบเสนอราคารถยนต์';
      ctx.font = `700 ${fsLabel}px ${fontStack}`;
      const pillW = ctx.measureText(label).width + 40;
      const pillH = 44;
      const drawX =
        align === 'right'
          ? px - pillW
          : align === 'center'
          ? px - pillW / 2
          : px;
      drawRoundedRectPath(ctx, drawX, py, pillW, pillH, 12);
      ctx.fillStyle = design.primaryColor;
      ctx.fill();
      ctx.fillStyle = badgeTextColor;
      ctx.textAlign = 'center';
      ctx.fillText(label, drawX + pillW / 2, py + 30);
      ctx.textAlign = 'left';
    };

    if (isAnonymous) {
      const isCenter = design.logoPosition === 'center';
      const isRight = design.logoPosition === 'right';
      const drawX = isCenter ? W / 2 : isRight ? W - outerPad : outerPad;
      ctx.textAlign = isCenter ? 'center' : isRight ? 'right' : 'left';
      let ay = curY + 36 + Math.round((fsShowroom + 4) * 0.92);
      ctx.fillStyle = design.headerTextColor;
      ctx.font = `800 ${fsShowroom + 4}px ${fontStack}`;
      for (const line of anonTitleLines) {
        ctx.fillText(line, drawX, ay);
        ay += Math.round((fsShowroom + 4) * 1.28);
      }
      ay += 4;
      ctx.fillStyle = mutedHeaderColor;
      ctx.font = `500 ${fsLabel}px ${fontStack}`;
      for (const line of anonSubLines) {
        ctx.fillText(line, drawX, ay);
        ay += Math.round(fsLabel * 1.38);
      }
      ctx.textAlign = 'left';
    } else if (design.logoPosition === 'center') {
      const logoSize = 92;
      drawLogo((W - logoSize) / 2, curY + 28, logoSize);
      let ty = curY + 28 + logoSize + 42;
      ctx.textAlign = 'center';
      ctx.fillStyle = design.headerTextColor;
      ctx.font = `800 ${fsShowroom}px ${fontStack}`;
      for (const l of showroomLines) {
        ctx.fillText(l, W / 2, ty);
        ty += Math.round(fsShowroom * 1.24);
      }
      if (branchLines.length > 0) {
        ctx.fillStyle = mutedHeaderColor;
        ctx.font = `600 ${fsLabel}px ${fontStack}`;
        for (const l of branchLines) {
          ctx.fillText(l, W / 2, ty);
          ty += Math.round(fsLabel * 1.35);
        }
      }
      if (addressLines.length > 0) {
        ctx.fillStyle = mutedHeaderColor;
        ctx.font = `400 ${fsLabel - 1}px ${fontStack}`;
        for (const l of addressLines) {
          ctx.fillText(l, W / 2, ty);
          ty += Math.round(fsLabel * 1.3);
        }
      }
      ctx.textAlign = 'left';
      drawHeaderPill(W / 2, ty - 4, 'center');
    } else {
      const logoSize = 92;
      const isRight = design.logoPosition === 'right';
      const logoX = isRight ? W - outerPad - logoSize : outerPad;
      const textX = isRight ? outerPad : outerPad + logoSize + 24;
      drawLogo(logoX, curY + Math.round((headerH - logoSize) / 2), logoSize);

      let ty = curY + 50;
      ctx.fillStyle = design.headerTextColor;
      ctx.font = `800 ${fsShowroom}px ${fontStack}`;
      for (const l of showroomLines) {
        ctx.fillText(l, textX, ty);
        ty += Math.round(fsShowroom * 1.24);
      }
      if (branchLines.length > 0) {
        ctx.fillStyle = mutedHeaderColor;
        ctx.font = `600 ${fsLabel}px ${fontStack}`;
        for (const l of branchLines) {
          ctx.fillText(l, textX, ty);
          ty += Math.round(fsLabel * 1.35);
        }
      }
      if (addressLines.length > 0) {
        ctx.fillStyle = mutedHeaderColor;
        ctx.font = `400 ${fsLabel - 1}px ${fontStack}`;
        for (const l of addressLines) {
          ctx.fillText(l, textX, ty);
          ty += Math.round(fsLabel * 1.3);
        }
      }
      if (!isRight) {
        drawHeaderPill(W - outerPad, curY + Math.round((headerH - 44) / 2), 'right');
      }
    }

    curY += headerH;
    ctx.fillStyle = subtleDivider;
    ctx.fillRect(0, curY - 2, W, 2);

    // 2. VEHICLE & CUSTOMER STRIP
    ctx.fillStyle = `${design.primaryColor}14`;
    ctx.fillRect(0, curY, W, vehicleStripH);

    let vY = curY + 38;
    ctx.fillStyle = mutedBodyColor;
    ctx.font = `600 ${fsLabel}px ${fontStack}`;
    ctx.fillText('รุ่นรถยนต์ที่นำเสนอ', outerPad, vY);
    vY += Math.round(fsModel * 1.16);

    ctx.fillStyle = design.sectionTitleColor;
    ctx.font = `800 ${fsModel}px ${fontStack}`;
    for (const line of modelLines) {
      ctx.fillText(line, outerPad, vY);
      vY += Math.round(fsModel * 1.24);
    }

    vY += 2;
    ctx.fillStyle = mutedBodyColor;
    ctx.font = `600 ${fsLabel}px ${fontStack}`;
    for (const line of subLines) {
      ctx.fillText(line, outerPad, vY);
      vY += Math.round(fsLabel * 1.38);
    }

    if (hasCustomerInfo) {
      vY += 8;
      drawRoundedRectPath(ctx, outerPad, vY, contentW, customerBoxH, 14);
      ctx.fillStyle = isBodyDark ? 'rgba(255,255,255,0.08)' : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      let cy = vY + 34;
      ctx.fillStyle = design.textColor;
      ctx.font = `600 ${fsLabel + 1}px ${fontStack}`;
      for (const cl of custLines) {
        ctx.fillText(cl, outerPad + 22, cy);
        cy += Math.round((fsLabel + 1) * 1.42);
      }
    }

    curY += vehicleStripH;
    ctx.fillStyle = subtleDivider;
    ctx.fillRect(0, curY - 2, W, 2);

    // 3. HERO KPI SUMMARY BANNER
    ctx.fillStyle = design.tableHeaderBgColor;
    ctx.fillRect(0, curY, W, heroStripH);

    const heroY = curY + 32;
    const kpiGap = 20;
    const kpiW = (contentW - kpiGap) / 2;
    const kpiBg = isHeroDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.05)';
    const kpiBorder = isHeroDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)';

    drawRoundedRectPath(ctx, outerPad, heroY, kpiW, kpiH, 18);
    ctx.fillStyle = kpiBg;
    ctx.fill();
    ctx.strokeStyle = kpiBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = isHeroDark ? 'rgba(248,250,252,0.78)' : 'rgba(15,23,42,0.7)';
    ctx.font = `600 ${fsLabel}px ${fontStack}`;
    ctx.fillText(
      calc.isCashPurchase ? 'รูปแบบการชำระเงิน' : 'ค่างวดรายเดือน',
      outerPad + 28,
      heroY + 48
    );

    const drawFittedKpiNumber = (
      xStart: number,
      baselineY: number,
      numText: string,
      unitText: string,
      numColor: string,
      maxTotalW: number
    ) => {
      let numFs = fsHeroNum;
      const unitFs = fsLabel + 2;
      ctx.font = `600 ${unitFs}px ${fontStack}`;
      const unitW = ctx.measureText(unitText).width;
      while (numFs > 28) {
        ctx.font = `800 ${numFs}px ${fontStack}`;
        if (ctx.measureText(numText).width + 4 + unitW <= maxTotalW) break;
        numFs -= 2;
      }
      ctx.fillStyle = numColor;
      ctx.font = `800 ${numFs}px ${fontStack}`;
      ctx.fillText(numText, xStart, baselineY);
      const numW = ctx.measureText(numText).width;
      ctx.fillStyle = isHeroDark ? 'rgba(248,250,252,0.82)' : 'rgba(15,23,42,0.75)';
      ctx.font = `600 ${unitFs}px ${fontStack}`;
      ctx.fillText(unitText, xStart + numW + 4, baselineY);
    };

    if (calc.isCashPurchase) {
      ctx.fillStyle = heroAccentColor;
      ctx.font = `800 ${fsHeroNum}px ${fontStack}`;
      ctx.fillText('ซื้อเงินสด', outerPad + 28, heroY + 114);
      ctx.fillStyle = isHeroDark ? 'rgba(248,250,252,0.78)' : 'rgba(15,23,42,0.7)';
      ctx.font = `500 ${fsLabel - 1}px ${fontStack}`;
      ctx.fillText(
        `ราคารถสุทธิ ${formatTHB(calc.netCarPrice)} บาท`,
        outerPad + 28,
        heroY + 148
      );
    } else {
      drawFittedKpiNumber(
        outerPad + 28,
        heroY + 116,
        formatTHB(calc.monthlyInstallment),
        ' บาท/เดือน',
        heroAccentColor,
        kpiW - 56
      );
    }

    const rightKpiX = outerPad + kpiW + kpiGap;
    drawRoundedRectPath(ctx, rightKpiX, heroY, kpiW, kpiH, 18);
    ctx.fillStyle = kpiBg;
    ctx.fill();
    ctx.strokeStyle = kpiBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = isHeroDark ? 'rgba(248,250,252,0.78)' : 'rgba(15,23,42,0.7)';
    ctx.font = `600 ${fsLabel}px ${fontStack}`;
    ctx.fillText(
      calc.customerRefundAmount > 0 ? 'ยอดคืนเงินลูกค้าสุทธิ' : 'ยอดชำระวันรับรถสุทธิ',
      rightKpiX + 28,
      heroY + 48
    );

    drawFittedKpiNumber(
      rightKpiX + 28,
      heroY + 116,
      formatTHB(
        calc.customerRefundAmount > 0
          ? calc.customerRefundAmount
          : calc.totalDeliveryCashDue
      ),
      calc.customerRefundAmount > 0 ? ' บาท (คืน)' : ' บาท',
      heroPositiveColor,
      kpiW - 56
    );

    const subBarY = heroY + kpiH + 16;
    const subBarH = heroSubLines.length * Math.round(fsLabel * 1.38) + 28;
    drawRoundedRectPath(ctx, outerPad, subBarY, contentW, subBarH, 14);
    ctx.fillStyle = isHeroDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.04)';
    ctx.fill();

    let subTextY = subBarY + 34;
    ctx.fillStyle = design.tableHeaderTextColor;
    ctx.font = `600 ${fsLabel}px ${fontStack}`;
    for (const sl of heroSubLines) {
      ctx.fillText(sl, outerPad + 24, subTextY);
      subTextY += Math.round(fsLabel * 1.38);
    }

    return curY + heroStripH + 28;
  };

  const paintContinuationHeader = (
    ctx: CanvasRenderingContext2D,
    pageNum: number,
    totalPages: number
  ): number => {
    const y = topBarH;
    ctx.fillStyle = design.tableHeaderBgColor;
    ctx.fillRect(0, y, W, contHeaderH);

    ctx.fillStyle = heroAccentColor;
    ctx.font = `700 ${fsLabel - 1}px ${fontStack}`;
    ctx.fillText(
      isAnonymous
        ? 'ใบเสนอราคารถยนต์ (รายละเอียดเพิ่มเติม)'
        : `${showroom.showroomName || 'ใบเสนอราคา'} · รายละเอียดเพิ่มเติม`,
      outerPad,
      y + 42
    );

    ctx.fillStyle = design.tableHeaderTextColor;
    ctx.font = `800 ${fsShowroom}px ${fontStack}`;
    const titleStr = `${calc.trim.modelName} — ${calc.trim.trimName}`;
    ctx.fillText(titleStr.slice(0, 42), outerPad, y + 90);

    // Page badge on right
    const badge = `หน้า ${pageNum} / ${totalPages}`;
    ctx.font = `800 ${fsLabel}px ${fontStack}`;
    const bw = ctx.measureText(badge).width + 34;
    drawRoundedRectPath(ctx, W - outerPad - bw, y + 36, bw, 46, 12);
    ctx.fillStyle = design.primaryColor;
    ctx.fill();
    ctx.fillStyle = badgeTextColor;
    ctx.textAlign = 'center';
    ctx.fillText(badge, W - outerPad - bw / 2, y + 67);
    ctx.textAlign = 'left';

    return y + contHeaderH + 24;
  };

  const paintFooter = (
    ctx: CanvasRenderingContext2D,
    canvasH: number,
    pageNum: number,
    totalPages: number
  ) => {
    const footY = canvasH - footerH;
    if (!isAnonymous) {
      ctx.fillStyle = design.tableHeaderBgColor;
      ctx.fillRect(0, footY, W, footerH);

      ctx.fillStyle = heroAccentColor;
      ctx.font = `800 ${fsBody}px ${fontStack}`;
      ctx.fillText(showroom.salesName, outerPad, footY + 48);

      ctx.fillStyle = design.tableHeaderTextColor;
      ctx.font = `500 ${fsLabel}px ${fontStack}`;
      const leftSub =
        totalPages > 1
          ? `${showroom.showroomName}  ·  หน้า ${pageNum} / ${totalPages}`
          : showroom.showroomName;
      ctx.fillText(leftSub, outerPad, footY + 84);

      ctx.textAlign = 'right';
      ctx.fillStyle = design.tableHeaderTextColor;
      ctx.font = `700 ${fsBody - 1}px ${fontStack}`;
      ctx.fillText(
        `โทร: ${showroom.salesPhone || showroom.phone}`,
        W - outerPad,
        footY + 48
      );
      ctx.fillStyle = isHeroDark ? 'rgba(248,250,252,0.82)' : 'rgba(15,23,42,0.75)';
      ctx.font = `600 ${fsLabel}px ${fontStack}`;
      ctx.fillText(`LINE: ${showroom.lineId}`, W - outerPad, footY + 84);
      ctx.textAlign = 'left';
    } else if (totalPages > 1) {
      ctx.fillStyle = mutedBodyColor;
      ctx.font = `600 ${fsLabel - 2}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.fillText(`หน้า ${pageNum} / ${totalPages}`, W / 2, canvasH - 22);
      ctx.textAlign = 'left';
    }
  };

  const ext = format === 'jpg' ? 'jpg' : 'png';
  const safeBase = `ใบเสนอราคา_${calc.trim.modelName}_${calc.trim.trimName}`
    .replace(/\s+/g, '_')
    .replace(/[^\w\u0E00-\u0E7F-]/g, '');

  const totalPages = plannedPages.length;
  const results: QuotationCanvasResult[] = [];

  for (let i = 0; i < totalPages; i++) {
    const plan = plannedPages[i];
    const pageNum = i + 1;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = Math.round(plan.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ไม่สามารถวาดใบเสนอราคาลงบน Canvas ได้');
    }
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = design.backgroundColor;
    ctx.fillRect(0, 0, W, canvas.height);

    ctx.fillStyle = design.primaryColor;
    ctx.fillRect(0, 0, W, topBarH);

    let y = plan.isFirst
      ? paintPageOneHeader(ctx)
      : paintContinuationHeader(ctx, pageNum, totalPages);

    for (let bIdx = 0; bIdx < plan.blocks.length; bIdx++) {
      const blk = plan.blocks[bIdx];
      blk.draw(ctx, y);
      y += blk.height + (bIdx < plan.blocks.length - 1 ? sectionGap : 0);
    }

    paintFooter(ctx, canvas.height, pageNum, totalPages);

    const filename =
      totalPages > 1 ? `${safeBase}_หน้า${pageNum}.${ext}` : `${safeBase}.${ext}`;
    const pageLabel = plan.blocks.map((b) => b.label).join(' · ');

    results.push(
      await canvasToResult(canvas, format, filename, pageNum, totalPages, pageLabel)
    );
  }

  return results;
}

export async function buildQuotationCanvasImage(
  params: BuildQuotationCanvasParams
): Promise<QuotationCanvasResult> {
  const pages = await buildQuotationCanvasPages({
    ...params,
    autoSplitPages: false,
  });
  return pages[0];
}

export async function buildBenefitsSummaryCanvasImage(
  params: BuildQuotationCanvasParams
): Promise<QuotationCanvasResult> {
  const {
    settings,
    state,
    calc,
    format = 'png',
    designOverride,
  } = params;

  const { showroom } = settings;
  const design: QuotationDesignConfig = {
    ...DEFAULT_QUOTATION_DESIGN,
    ...(settings.quotationDesign || {}),
    ...(designOverride || {}),
  };

  const detailMode: QuotationDetailMode =
    params.detailMode || design.detailMode || 'standard';
  const fontSizeMode: QuotationFontSizeMode =
    params.fontSizeMode || design.fontSizeMode || 'large';

  const fontStack = `"${design.fontFamily}", "Noto Sans Thai", "Sarabun", "Prompt", "Kanit", "IBM Plex Sans Thai", "Leelawadee UI", "Thonburi", "Tahoma", system-ui, sans-serif`;

  await ensureThaiFontsLoaded(design.fontFamily);

  const isAnonymous = Boolean(state.anonymousMode);
  const selectedFreebies = settings.freebiePresets.filter((f) =>
    state.selectedFreebieIds.includes(f.id)
  );
  const logoImg =
    !isAnonymous && showroom.logoUrl
      ? await loadLogoImage(showroom.logoUrl)
      : null;

  const isBodyDark = hexLuminance(design.backgroundColor) < 0.35;
  const isHeaderDark = hexLuminance(design.headerBgColor) < 0.4;
  const isHeroDark = hexLuminance(design.tableHeaderBgColor) < 0.45;

  const mutedBodyColor = isBodyDark ? 'rgba(241,245,249,0.78)' : '#475569';
  const mutedHeaderColor = isHeaderDark
    ? 'rgba(248,250,252,0.82)'
    : 'rgba(15,23,42,0.72)';
  const subtleDivider = isBodyDark
    ? 'rgba(255,255,255,0.14)'
    : 'rgba(15,23,42,0.10)';
  const cardSurface = isBodyDark
    ? 'rgba(255,255,255,0.05)'
    : 'rgba(248,250,252,0.92)';
  const cardBorder = isBodyDark
    ? 'rgba(255,255,255,0.14)'
    : 'rgba(203,213,225,0.85)';

  const badgeTextColor = getReadableTextOn(design.primaryColor);
  const heroAccentColor = pickAccentOnSurface(
    design.primaryColor,
    design.tableHeaderBgColor,
    design.tableHeaderTextColor
  );
  const bodyAccentColor = pickAccentOnSurface(
    design.primaryColor,
    design.backgroundColor,
    design.textColor
  );
  const positiveBodyColor = isBodyDark ? '#34d399' : '#047857';

  const W = 1080;
  const outerPad = 40;
  const contentW = W - outerPad * 2;
  const cardPadX = 36;
  const cardInnerW = contentW - cardPadX * 2;

  const effectiveBase = resolveEffectiveBaseFontPx(
    fontSizeMode,
    design.fontSizePx,
    detailMode
  );
  const scale = effectiveBase / 14;
  const fsLabel = Math.round(23 * scale);
  const fsBody = Math.round(26 * scale);
  const fsRowVal = Math.round(27 * scale);
  const fsSectionTitle = Math.round(29 * scale);
  const fsModel = Math.round(40 * scale);
  const fsShowroom = Math.round(33 * scale);
  const fsHeroNum = Math.round(54 * scale);

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = W;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('ไม่สามารถสร้าง Canvas สำหรับใบเสนอราคาเบื้องต้นได้');
  }

  // Price rows (Section 1 ONLY)
  const priceRows: KeyValueRow[] = [
    { label: 'ราคาปกติ', value: `${formatTHB(calc.normalPrice)} บาท` },
  ];
  if (calc.baseSpecialPrice !== calc.normalPrice) {
    priceRows.push({
      label: 'ราคาพิเศษแคมเปญ',
      value: `${formatTHB(calc.baseSpecialPrice)} บาท`,
    });
  }
  if (calc.vehicleDiscount > 0) {
    priceRows.push({
      label: 'ส่วนลดราคาตัวรถ',
      value: `-${formatTHB(calc.vehicleDiscount)} บาท`,
      labelColor: positiveBodyColor,
      valueColor: positiveBodyColor,
      bold: true,
    });
  }
  priceRows.push({
    label: 'ราคารถสุทธิ',
    value: `${formatTHB(calc.netCarPrice)} บาท`,
    bold: true,
    dividerAbove: true,
  });

  // Benefits & Freebies bullets (Section 2 ONLY)
  const benefitBullets: BulletItem[] = calc.enabledBenefitTexts.map((txt) => ({
    marker: '✓',
    markerColor: bodyAccentColor,
    text: txt,
  }));

  const freebieBullets: BulletItem[] = [
    ...selectedFreebies.map((f) => ({
      marker: '+',
      markerColor: positiveBodyColor,
      text: f.label,
    })),
    ...(state.customFreebieNote.trim()
      ? [
          {
            marker: '+',
            markerColor: positiveBodyColor,
            text: state.customFreebieNote.trim(),
          },
        ]
      : []),
    ...(state.promotionNote.trim()
      ? [
          {
            marker: '★',
            markerColor: bodyAccentColor,
            text: `โปรโมชั่น: ${state.promotionNote.trim()}`,
            bold: true,
          },
        ]
      : []),
  ];

  const measureRowsHeight = (rows: KeyValueRow[]): number => {
    let h = 0;
    for (const row of rows) {
      if (row.dividerAbove) h += 16;
      mCtx.font = `${row.bold ? '800' : '600'} ${fsRowVal}px ${fontStack}`;
      const valW = mCtx.measureText(row.value).width;
      const maxLabelW = Math.max(240, cardInnerW - valW - 28);
      mCtx.font = `${row.bold ? '700' : '500'} ${fsBody}px ${fontStack}`;
      const labelLines = wrapText(mCtx, row.label, maxLabelW);
      h += Math.max(1, labelLines.length) * Math.round(fsBody * 1.42) + 18;
    }
    return h;
  };

  const measureBulletsHeight = (
    items: BulletItem[],
    innerW: number
  ): number => {
    let h = 0;
    const bFs = fsBody - 2;
    for (const item of items) {
      mCtx.font = `${item.bold ? '600' : '400'} ${bFs}px ${fontStack}`;
      const lines = wrapText(mCtx, item.text, innerW - 36);
      h += Math.max(1, lines.length) * Math.round(bFs * 1.44) + 14;
    }
    return h;
  };

  // Header Measurement
  let headerH = 148;
  let anonTitleLines: string[] = ['ข้อเสนอราคา & ของแถมเบื้องต้น'];
  let anonSubLines: string[] = ['สรุปราคาตัวรถ ส่วนลด และสิทธิประโยชน์ที่ได้รับ'];
  let showroomLines: string[] = [];
  let branchLines: string[] = [];
  let addressLines: string[] = [];

  if (isAnonymous) {
    mCtx.font = `800 ${fsShowroom + 4}px ${fontStack}`;
    anonTitleLines = wrapText(mCtx, 'ข้อเสนอราคา & ของแถมเบื้องต้น', contentW);
    mCtx.font = `500 ${fsLabel}px ${fontStack}`;
    anonSubLines = wrapText(
      mCtx,
      'สรุปราคาตัวรถ ส่วนลด และสิทธิประโยชน์ที่ได้รับ',
      contentW
    );
    headerH =
      36 +
      anonTitleLines.length * Math.round((fsShowroom + 4) * 1.28) +
      10 +
      anonSubLines.length * Math.round(fsLabel * 1.38) +
      30;
  } else if (design.logoPosition === 'center') {
    mCtx.font = `800 ${fsShowroom}px ${fontStack}`;
    showroomLines = wrapText(mCtx, showroom.showroomName || '', contentW - 40);
    if (showroom.branchName) {
      mCtx.font = `600 ${fsLabel}px ${fontStack}`;
      branchLines = wrapText(mCtx, showroom.branchName, contentW - 40);
    }
    if (showroom.address) {
      mCtx.font = `400 ${fsLabel - 1}px ${fontStack}`;
      addressLines = wrapText(mCtx, showroom.address, contentW - 40);
    }
    let endOffset =
      28 +
      92 +
      42 +
      Math.max(1, showroomLines.length) * Math.round(fsShowroom * 1.24);
    if (branchLines.length > 0) endOffset += branchLines.length * Math.round(fsLabel * 1.35);
    if (addressLines.length > 0) endOffset += addressLines.length * Math.round(fsLabel * 1.3);
    headerH = endOffset + 68;
  } else {
    const isRight = design.logoPosition === 'right';
    const maxTextW = Math.max(340, contentW - 92 - (isRight ? 40 : 320));
    mCtx.font = `800 ${fsShowroom}px ${fontStack}`;
    showroomLines = wrapText(mCtx, showroom.showroomName || '', maxTextW);
    if (showroom.branchName) {
      mCtx.font = `600 ${fsLabel}px ${fontStack}`;
      branchLines = wrapText(mCtx, showroom.branchName, maxTextW);
    }
    if (showroom.address) {
      mCtx.font = `400 ${fsLabel - 1}px ${fontStack}`;
      addressLines = wrapText(mCtx, showroom.address, maxTextW);
    }
    let endOffset =
      50 + Math.max(1, showroomLines.length) * Math.round(fsShowroom * 1.24);
    if (branchLines.length > 0) endOffset += branchLines.length * Math.round(fsLabel * 1.35);
    if (addressLines.length > 0) endOffset += addressLines.length * Math.round(fsLabel * 1.3);
    headerH = Math.max(152, endOffset + 26);
  }

  // Hero Model + Net Price Showcase Measurement
  const modelTitle = `${calc.trim.modelName} — ${calc.trim.trimName}`;
  mCtx.font = `800 ${fsModel}px ${fontStack}`;
  const modelLines = wrapText(mCtx, modelTitle, contentW - 60);

  const subParts = [
    calc.trim.brand,
    `ระบบขับเคลื่อน ${calc.trim.powertrain}`,
    `แพ็กเกจ ${calc.trim.packageTitle}`,
    ...(state.vehicleColor?.trim() ? [`สี ${state.vehicleColor.trim()}`] : []),
  ];
  mCtx.font = `500 ${fsLabel}px ${fontStack}`;
  const subLines = wrapText(mCtx, subParts.join(' · '), contentW - 60);

  const hasCustomerName = Boolean(state.customerName.trim());
  const netPriceHeroH = 132;
  const heroShowcaseH =
    36 +
    Math.round(fsLabel * 1.3) +
    modelLines.length * Math.round(fsModel * 1.24) +
    8 +
    subLines.length * Math.round(fsLabel * 1.38) +
    (hasCustomerName ? 46 : 0) +
    22 +
    netPriceHeroH +
    36;

  // Card 1: สรุปราคาตัวรถและส่วนลด
  const sectionHeaderH = 68;
  const card1H = 28 + sectionHeaderH + measureRowsHeight(priceRows) + 18;

  // Card 2: สิทธิประโยชน์ที่ได้รับ & รายการของแถม
  const hasBenefits = benefitBullets.length > 0;
  const hasFreebies = freebieBullets.length > 0;
  const noteTrimmed = state.quoteNote.trim();
  const freebieBoxPad = 26;
  const freebieBoxH = hasFreebies
    ? freebieBoxPad +
      Math.round(fsBody * 1.4) +
      12 +
      measureBulletsHeight(freebieBullets, cardInnerW - 44) +
      16
    : 0;

  let noteLines: string[] = [];
  let noteBoxH = 0;
  if (noteTrimmed) {
    mCtx.font = `500 ${fsLabel}px ${fontStack}`;
    noteLines = wrapText(mCtx, `หมายเหตุ: ${noteTrimmed}`, cardInnerW - 36);
    noteBoxH = noteLines.length * Math.round(fsLabel * 1.42) + 32;
  }

  let card2H = 28 + sectionHeaderH;
  if (hasBenefits) {
    card2H +=
      Math.round(fsLabel * 1.4) +
      10 +
      measureBulletsHeight(benefitBullets, cardInnerW) +
      16;
  }
  if (hasFreebies) {
    card2H += (hasBenefits ? 8 : 0) + freebieBoxH + 14;
  }
  if (!hasBenefits && !hasFreebies) {
    card2H += 64;
  }
  if (noteTrimmed) {
    card2H += 10 + noteBoxH;
  }
  card2H += 24;

  const footerH = !isAnonymous ? 116 : 36;
  const topBarH = 12;
  const sectionGap = 24;
  const totalH =
    topBarH +
    headerH +
    heroShowcaseH +
    28 +
    card1H +
    sectionGap +
    card2H +
    32 +
    footerH;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = Math.round(totalH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถวาดใบเสนอราคาเบื้องต้นได้');
  }
  ctx.textBaseline = 'alphabetic';

  // Background
  ctx.fillStyle = design.backgroundColor;
  ctx.fillRect(0, 0, W, canvas.height);

  // Top Bar
  ctx.fillStyle = design.primaryColor;
  ctx.fillRect(0, 0, W, topBarH);

  let curY = topBarH;

  // 1. Header Banner
  ctx.fillStyle = design.headerBgColor;
  ctx.fillRect(0, curY, W, headerH);

  const drawLogo = (lx: number, ly: number, size: number) => {
    drawRoundedRectPath(ctx, lx, ly, size, size, 18);
    ctx.save();
    ctx.clip();
    if (logoImg) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lx, ly, size, size);
      const pad = 6;
      const ratio = Math.min(
        (size - pad * 2) / (logoImg.naturalWidth || 1),
        (size - pad * 2) / (logoImg.naturalHeight || 1)
      );
      const dw = (logoImg.naturalWidth || size) * ratio;
      const dh = (logoImg.naturalHeight || size) * ratio;
      ctx.drawImage(
        logoImg,
        lx + (size - dw) / 2,
        ly + (size - dh) / 2,
        dw,
        dh
      );
    } else {
      ctx.fillStyle = design.tableHeaderBgColor;
      ctx.fillRect(lx, ly, size, size);
      ctx.fillStyle = heroAccentColor;
      ctx.font = `800 26px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.fillText(
        (showroom.showroomName || 'CAR').slice(0, 3).toUpperCase(),
        lx + size / 2,
        ly + size / 2 + 10
      );
      ctx.textAlign = 'left';
    }
    ctx.restore();

    drawRoundedRectPath(ctx, lx, ly, size, size, 18);
    ctx.strokeStyle = isHeaderDark
      ? 'rgba(255,255,255,0.2)'
      : 'rgba(15,23,42,0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  const drawHeaderPill = (
    px: number,
    py: number,
    align: 'left' | 'center' | 'right' = 'left'
  ) => {
    const label = 'สรุปราคา & ของแถมเบื้องต้น';
    ctx.font = `700 ${fsLabel - 1}px ${fontStack}`;
    const pillW = ctx.measureText(label).width + 36;
    const pillH = 42;
    const drawX =
      align === 'right'
        ? px - pillW
        : align === 'center'
        ? px - pillW / 2
        : px;
    drawRoundedRectPath(ctx, drawX, py, pillW, pillH, 12);
    ctx.fillStyle = design.primaryColor;
    ctx.fill();
    ctx.fillStyle = badgeTextColor;
    ctx.textAlign = 'center';
    ctx.fillText(label, drawX + pillW / 2, py + 29);
    ctx.textAlign = 'left';
  };

  if (isAnonymous) {
    const isCenter = design.logoPosition === 'center';
    const isRight = design.logoPosition === 'right';
    const drawX = isCenter ? W / 2 : isRight ? W - outerPad : outerPad;
    ctx.textAlign = isCenter ? 'center' : isRight ? 'right' : 'left';
    let ay = curY + 36 + Math.round((fsShowroom + 4) * 0.92);
    ctx.fillStyle = design.headerTextColor;
    ctx.font = `800 ${fsShowroom + 4}px ${fontStack}`;
    for (const line of anonTitleLines) {
      ctx.fillText(line, drawX, ay);
      ay += Math.round((fsShowroom + 4) * 1.28);
    }
    ay += 4;
    ctx.fillStyle = mutedHeaderColor;
    ctx.font = `500 ${fsLabel}px ${fontStack}`;
    for (const line of anonSubLines) {
      ctx.fillText(line, drawX, ay);
      ay += Math.round(fsLabel * 1.38);
    }
    ctx.textAlign = 'left';
  } else if (design.logoPosition === 'center') {
    const logoSize = 92;
    drawLogo((W - logoSize) / 2, curY + 28, logoSize);
    let ty = curY + 28 + logoSize + 42;
    ctx.textAlign = 'center';
    ctx.fillStyle = design.headerTextColor;
    ctx.font = `800 ${fsShowroom}px ${fontStack}`;
    for (const l of showroomLines) {
      ctx.fillText(l, W / 2, ty);
      ty += Math.round(fsShowroom * 1.24);
    }
    if (branchLines.length > 0) {
      ctx.fillStyle = mutedHeaderColor;
      ctx.font = `600 ${fsLabel}px ${fontStack}`;
      for (const l of branchLines) {
        ctx.fillText(l, W / 2, ty);
        ty += Math.round(fsLabel * 1.35);
      }
    }
    if (addressLines.length > 0) {
      ctx.fillStyle = mutedHeaderColor;
      ctx.font = `400 ${fsLabel - 1}px ${fontStack}`;
      for (const l of addressLines) {
        ctx.fillText(l, W / 2, ty);
        ty += Math.round(fsLabel * 1.3);
      }
    }
    ctx.textAlign = 'left';
    drawHeaderPill(W / 2, ty - 4, 'center');
  } else {
    const logoSize = 92;
    const isRight = design.logoPosition === 'right';
    const logoX = isRight ? W - outerPad - logoSize : outerPad;
    const textX = isRight ? outerPad : outerPad + logoSize + 24;
    drawLogo(logoX, curY + Math.round((headerH - logoSize) / 2), logoSize);

    let ty = curY + 50;
    ctx.fillStyle = design.headerTextColor;
    ctx.font = `800 ${fsShowroom}px ${fontStack}`;
    for (const l of showroomLines) {
      ctx.fillText(l, textX, ty);
      ty += Math.round(fsShowroom * 1.24);
    }
    if (branchLines.length > 0) {
      ctx.fillStyle = mutedHeaderColor;
      ctx.font = `600 ${fsLabel}px ${fontStack}`;
      for (const l of branchLines) {
        ctx.fillText(l, textX, ty);
        ty += Math.round(fsLabel * 1.35);
      }
    }
    if (addressLines.length > 0) {
      ctx.fillStyle = mutedHeaderColor;
      ctx.font = `400 ${fsLabel - 1}px ${fontStack}`;
      for (const l of addressLines) {
        ctx.fillText(l, textX, ty);
        ty += Math.round(fsLabel * 1.3);
      }
    }
    if (!isRight) {
      drawHeaderPill(W - outerPad, curY + Math.round((headerH - 42) / 2), 'right');
    }
  }

  curY += headerH;

  // 2. Hero Model + Net Car Price Showcase
  ctx.fillStyle = design.tableHeaderBgColor;
  ctx.fillRect(0, curY, W, heroShowcaseH);

  let hy = curY + 42;
  ctx.fillStyle = heroAccentColor;
  ctx.font = `700 ${fsLabel}px ${fontStack}`;
  ctx.fillText('รุ่นรถยนต์ที่นำเสนอ (ข้อเสนอเบื้องต้น)', outerPad, hy);
  hy += Math.round(fsModel * 1.12);

  ctx.fillStyle = design.tableHeaderTextColor;
  ctx.font = `800 ${fsModel}px ${fontStack}`;
  for (const ml of modelLines) {
    ctx.fillText(ml, outerPad, hy);
    hy += Math.round(fsModel * 1.24);
  }

  ctx.fillStyle = isHeroDark
    ? 'rgba(248,250,252,0.82)'
    : 'rgba(15,23,42,0.75)';
  ctx.font = `500 ${fsLabel}px ${fontStack}`;
  for (const sl of subLines) {
    ctx.fillText(sl, outerPad, hy);
    hy += Math.round(fsLabel * 1.38);
  }

  if (hasCustomerName) {
    hy += 8;
    ctx.fillStyle = heroAccentColor;
    ctx.font = `700 ${fsLabel + 1}px ${fontStack}`;
    ctx.fillText(`จัดทำสำหรับ คุณ${state.customerName.trim()}`, outerPad, hy);
    hy += 36;
  }

  const priceBoxY = curY + heroShowcaseH - netPriceHeroH - 34;
  drawRoundedRectPath(ctx, outerPad, priceBoxY, contentW, netPriceHeroH, 18);
  ctx.fillStyle = isHeroDark
    ? 'rgba(255,255,255,0.08)'
    : 'rgba(15,23,42,0.05)';
  ctx.fill();
  ctx.strokeStyle = isHeroDark
    ? 'rgba(255,255,255,0.18)'
    : 'rgba(15,23,42,0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = isHeroDark
    ? 'rgba(248,250,252,0.8)'
    : 'rgba(15,23,42,0.72)';
  ctx.font = `600 ${fsLabel}px ${fontStack}`;
  ctx.fillText('ราคารถสุทธิหลังหักส่วนลด', outerPad + 28, priceBoxY + 46);

  if (calc.vehicleDiscount > 0) {
    ctx.fillStyle = isHeroDark ? '#34d399' : '#047857';
    ctx.font = `700 ${fsLabel}px ${fontStack}`;
    ctx.fillText(
      `รับส่วนลดทันที -${formatTHB(calc.vehicleDiscount)} บาท`,
      outerPad + 28,
      priceBoxY + 92
    );
  } else {
    ctx.fillStyle = isHeroDark
      ? 'rgba(248,250,252,0.7)'
      : 'rgba(15,23,42,0.65)';
    ctx.font = `500 ${fsLabel - 1}px ${fontStack}`;
    ctx.fillText(
      'เฉพาะราคาตัวรถและรายการของแถม (ยังไม่รวมเงื่อนไขผ่อนชำระ)',
      outerPad + 28,
      priceBoxY + 92
    );
  }

  const heroNumText = `${formatTHB(calc.netCarPrice)} บาท`;
  let heroNumFs = fsHeroNum;
  while (heroNumFs > 30) {
    ctx.font = `800 ${heroNumFs}px ${fontStack}`;
    if (ctx.measureText(heroNumText).width <= contentW * 0.45) break;
    heroNumFs -= 2;
  }
  ctx.fillStyle = heroAccentColor;
  ctx.font = `800 ${heroNumFs}px ${fontStack}`;
  ctx.textAlign = 'right';
  ctx.fillText(heroNumText, W - outerPad - 28, priceBoxY + 84);
  ctx.textAlign = 'left';

  curY += heroShowcaseH + 28;

  // Section Header & Row Drawer
  const drawSectionHeader = (
    x: number,
    y: number,
    badgeNum: string,
    title: string
  ) => {
    const bSize = 38;
    drawRoundedRectPath(ctx, x, y, bSize, bSize, 10);
    ctx.fillStyle = design.primaryColor;
    ctx.fill();
    ctx.fillStyle = badgeTextColor;
    ctx.font = `800 ${fsLabel}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText(badgeNum, x + bSize / 2, y + 27);
    ctx.textAlign = 'left';

    ctx.fillStyle = design.sectionTitleColor;
    ctx.font = `800 ${fsSectionTitle}px ${fontStack}`;
    ctx.fillText(title, x + bSize + 14, y + 29);

    ctx.fillStyle = subtleDivider;
    ctx.fillRect(x, y + 52, cardInnerW, 2);
  };

  // Card 1: สรุปราคาตัวรถและส่วนลด
  drawRoundedRectPath(ctx, outerPad, curY, contentW, card1H, 20);
  ctx.fillStyle = cardSurface;
  ctx.fill();
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  drawSectionHeader(
    outerPad + cardPadX,
    curY + 28,
    '1',
    'สรุปราคาตัวรถและส่วนลด'
  );

  let rY = curY + 28 + sectionHeaderH;
  for (const row of priceRows) {
    if (row.dividerAbove) {
      ctx.fillStyle = subtleDivider;
      ctx.fillRect(outerPad + cardPadX, rY - 4, cardInnerW, 2);
      rY += 16;
    }
    ctx.font = `${row.bold ? '800' : '600'} ${fsRowVal}px ${fontStack}`;
    const valW = ctx.measureText(row.value).width;
    const maxLabelW = Math.max(240, cardInnerW - valW - 28);
    ctx.font = `${row.bold ? '700' : '500'} ${fsBody}px ${fontStack}`;
    const lines = wrapText(ctx, row.label, maxLabelW);
    const lineH = Math.round(fsBody * 1.42);
    const baselineY = rY + fsBody;

    ctx.fillStyle =
      row.labelColor || (row.bold ? design.textColor : mutedBodyColor);
    lines.forEach((line, idx) => {
      ctx.fillText(line, outerPad + cardPadX, baselineY + idx * lineH);
    });

    ctx.fillStyle = row.valueColor || design.textColor;
    ctx.font = `${row.bold ? '800' : '600'} ${fsRowVal}px ${fontStack}`;
    ctx.textAlign = 'right';
    ctx.fillText(row.value, outerPad + cardPadX + cardInnerW, baselineY);
    ctx.textAlign = 'left';

    rY += Math.max(1, lines.length) * lineH + 18;
  }

  curY += card1H + sectionGap;

  // Card 2: สิทธิประโยชน์ที่ได้รับ & รายการของแถม
  drawRoundedRectPath(ctx, outerPad, curY, contentW, card2H, 20);
  ctx.fillStyle = cardSurface;
  ctx.fill();
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  drawSectionHeader(
    outerPad + cardPadX,
    curY + 28,
    '2',
    'สิทธิประโยชน์ที่ได้รับ & รายการของแถม'
  );

  let y2 = curY + 28 + sectionHeaderH;
  const drawBulletsList = (
    items: BulletItem[],
    startX: number,
    innerW: number,
    startY: number
  ): number => {
    let by = startY;
    const bFs = fsBody - 2;
    const lineH = Math.round(bFs * 1.44);
    for (const item of items) {
      ctx.font = `${item.bold ? '600' : '400'} ${bFs}px ${fontStack}`;
      const lines = wrapText(ctx, item.text, innerW - 36);
      ctx.fillStyle = item.markerColor;
      ctx.font = `800 ${bFs}px ${fontStack}`;
      ctx.fillText(item.marker, startX, by + bFs);

      ctx.fillStyle = design.textColor;
      ctx.font = `${item.bold ? '600' : '400'} ${bFs}px ${fontStack}`;
      lines.forEach((line, idx) => {
        ctx.fillText(line, startX + 32, by + bFs + idx * lineH);
      });
      by += Math.max(1, lines.length) * lineH + 14;
    }
    return by;
  };

  if (hasBenefits) {
    ctx.fillStyle = bodyAccentColor;
    ctx.font = `800 ${fsLabel}px ${fontStack}`;
    ctx.fillText(
      `สิทธิประโยชน์ประจำรุ่น (${calc.trim.packageTitle})`,
      outerPad + cardPadX,
      y2 + fsLabel
    );
    y2 += Math.round(fsLabel * 1.4) + 10;
    y2 = drawBulletsList(benefitBullets, outerPad + cardPadX, cardInnerW, y2);
    y2 += 12;
  }

  if (hasFreebies) {
    if (hasBenefits) y2 += 6;
    const fbX = outerPad + cardPadX;
    drawRoundedRectPath(ctx, fbX, y2, cardInnerW, freebieBoxH, 16);
    ctx.fillStyle = isBodyDark
      ? 'rgba(16,185,129,0.10)'
      : 'rgba(16,185,129,0.07)';
    ctx.fill();
    ctx.strokeStyle = isBodyDark
      ? 'rgba(52,211,153,0.35)'
      : 'rgba(16,185,129,0.30)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    let fy = y2 + freebieBoxPad;
    ctx.fillStyle = positiveBodyColor;
    ctx.font = `800 ${fsBody}px ${fontStack}`;
    ctx.fillText('ของแถมและโปรโมชั่นเพิ่มเติมจากโชว์รูม', fbX + 22, fy + fsBody);
    fy += Math.round(fsBody * 1.4) + 12;

    drawBulletsList(freebieBullets, fbX + 22, cardInnerW - 44, fy);
    y2 += freebieBoxH + 14;
  }

  if (!hasBenefits && !hasFreebies) {
    ctx.fillStyle = mutedBodyColor;
    ctx.font = `500 ${fsBody}px ${fontStack}`;
    ctx.fillText('ยังไม่ได้เลือกรายการสิทธิประโยชน์หรือของแถม', outerPad + cardPadX, y2 + 34);
    y2 += 64;
  }

  if (noteTrimmed) {
    y2 += 8;
    drawRoundedRectPath(ctx, outerPad + cardPadX, y2, cardInnerW, noteBoxH, 12);
    ctx.fillStyle = isBodyDark
      ? 'rgba(255,255,255,0.06)'
      : 'rgba(15,23,42,0.04)';
    ctx.fill();
    let ny = y2 + 34;
    ctx.fillStyle = mutedBodyColor;
    ctx.font = `500 ${fsLabel}px ${fontStack}`;
    for (const nl of noteLines) {
      ctx.fillText(nl, outerPad + cardPadX + 16, ny);
      ny += Math.round(fsLabel * 1.42);
    }
  }

  // Advisor Footer
  if (!isAnonymous) {
    const footY = canvas.height - footerH;
    ctx.fillStyle = design.tableHeaderBgColor;
    ctx.fillRect(0, footY, W, footerH);

    ctx.fillStyle = heroAccentColor;
    ctx.font = `800 ${fsBody}px ${fontStack}`;
    ctx.fillText(showroom.salesName, outerPad, footY + 48);

    ctx.fillStyle = design.tableHeaderTextColor;
    ctx.font = `500 ${fsLabel}px ${fontStack}`;
    ctx.fillText(showroom.showroomName, outerPad, footY + 84);

    ctx.textAlign = 'right';
    ctx.fillStyle = design.tableHeaderTextColor;
    ctx.font = `700 ${fsBody - 1}px ${fontStack}`;
    ctx.fillText(
      `โทร: ${showroom.salesPhone || showroom.phone}`,
      W - outerPad,
      footY + 48
    );
    ctx.fillStyle = isHeroDark ? 'rgba(248,250,252,0.82)' : 'rgba(15,23,42,0.75)';
    ctx.font = `600 ${fsLabel}px ${fontStack}`;
    ctx.fillText(`LINE: ${showroom.lineId}`, W - outerPad, footY + 84);
    ctx.textAlign = 'left';
  }

  const ext = format === 'jpg' ? 'jpg' : 'png';
  const safeBase = `ข้อเสนอราคาและของแถม_${calc.trim.modelName}_${calc.trim.trimName}`
    .replace(/\s+/g, '_')
    .replace(/[^\w\u0E00-\u0E7F-]/g, '');

  return canvasToResult(
    canvas,
    format,
    `${safeBase}.${ext}`,
    1,
    1,
    'สรุปราคา & ของแถม'
  );
}
