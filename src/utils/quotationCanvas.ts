import { DEFAULT_QUOTATION_DESIGN } from '../data/defaultCatalog';
import {
  CalculatedQuote,
  DealerSettings,
  QuotationDesignConfig,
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
}

export interface QuotationCanvasResult {
  dataUrl: string;
  blob: Blob;
  filename: string;
  mimeType: string;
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
          // Single token wider than maxWidth: break cleanly by grapheme/char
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

export async function buildQuotationCanvasImage(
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

  const fontStack = `"${design.fontFamily}", "Noto Sans Thai", "Prompt", "Sarabun", "Kanit", "IBM Plex Sans Thai", "Leelawadee UI", "Thonburi", "Tahoma", system-ui, sans-serif`;

  if (document.fonts) {
    try {
      await Promise.all([
        document.fonts.ready,
        document.fonts.load(`400 28px "${design.fontFamily}"`),
        document.fonts.load(`600 28px "${design.fontFamily}"`),
        document.fonts.load(`700 32px "${design.fontFamily}"`),
        document.fonts.load(`800 44px "${design.fontFamily}"`),
      ]);
    } catch {
      await document.fonts.ready.catch(() => {});
    }
  }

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
    ? 'rgba(248,250,252,0.8)'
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

  // Fixed mobile-friendly & LINE-ready 1080px portrait canvas width
  const W = 1080;
  const outerPad = 40;
  const contentW = W - outerPad * 2;
  const cardPadX = 36;
  const cardInnerW = contentW - cardPadX * 2;

  // Scale relative to user's fontSizePx (default 14 -> scale 1.0)
  const rawBase = Math.min(18, Math.max(11, Number(design.fontSizePx) || 14));
  const scale = rawBase / 14;
  const fsLabel = Math.round(23 * scale);
  const fsBody = Math.round(26 * scale);
  const fsRowVal = Math.round(27 * scale);
  const fsSectionTitle = Math.round(29 * scale);
  const fsModel = Math.round(38 * scale);
  const fsShowroom = Math.round(34 * scale);
  const fsHeroNum = Math.round(52 * scale);

  // Prepare temporary measurement context
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = W;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('ไม่สามารถสร้าง Canvas สำหรับใบเสนอราคาได้');
  }

  // Build Data Sections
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
        {
          label: 'ยอดจัดไฟแนนซ์ / ดอกเบี้ย',
          value: 'ไม่มี (0 บาท)',
          muted: true,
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
        {
          label: 'ยอดจัดไฟแนนซ์',
          value: `${formatTHB(calc.financeAmount)} บาท`,
          bold: true,
          dividerAbove: true,
        },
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
    if (calc.downPaymentSubsidy > 0) {
      deliveryRows.push({
        label: 'ค่า VAT 7% (กรณีซับดาวน์)',
        value: calc.includeVat
          ? `${formatTHB(calc.subsidyVatAmount)} บาท`
          : 'ไม่เก็บ (0 บาท)',
      });
    }
  }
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
  if (calc.bookingDeposit > 0) {
    deliveryRows.push({
      label: 'หักเงินจอง',
      value: `-${formatTHB(calc.bookingDeposit)} บาท`,
      labelColor: positiveBodyColor,
      valueColor: positiveBodyColor,
      bold: true,
    });
  }

  // Benefits & Freebies bullets
  const benefitBullets: BulletItem[] = calc.enabledBenefitTexts.map((txt) => ({
    marker: '•',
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

  // Helper to measure key-value rows with multi-line wrapping labels
  const measureRowsHeight = (rows: KeyValueRow[]): number => {
    let h = 0;
    for (const row of rows) {
      if (row.dividerAbove) h += 16;
      mCtx.font = `${row.bold ? '800' : '600'} ${fsRowVal}px ${fontStack}`;
      const valW = mCtx.measureText(row.value).width;
      const maxLabelW = Math.max(240, cardInnerW - valW - 28);
      mCtx.font = `${row.bold ? '700' : '500'} ${fsBody}px ${fontStack}`;
      const labelLines = wrapText(mCtx, row.label, maxLabelW);
      const lineCount = Math.max(1, labelLines.length);
      h += lineCount * Math.round(fsBody * 1.42) + 18;
    }
    return h;
  };

  const measureBulletsHeight = (items: BulletItem[]): number => {
    let h = 0;
    for (const item of items) {
      mCtx.font = `${item.bold ? '600' : '400'} ${fsBody - 2}px ${fontStack}`;
      const lines = wrapText(mCtx, item.text, cardInnerW - 34);
      h += Math.max(1, lines.length) * Math.round((fsBody - 2) * 1.44) + 12;
    }
    return h;
  };

  // Measure Header height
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
    if (showroom.address) {
      mCtx.font = `400 ${fsLabel - 1}px ${fontStack}`;
      addressLines = wrapText(mCtx, showroom.address, contentW - 40);
    }
    let endOffset =
      28 +
      96 +
      44 +
      Math.max(1, showroomLines.length) * Math.round(fsShowroom * 1.24);
    if (branchLines.length > 0) {
      endOffset += branchLines.length * Math.round(fsLabel * 1.35);
    }
    if (addressLines.length > 0) {
      endOffset += addressLines.length * Math.round(fsLabel * 1.3);
    }
    headerH = endOffset + 68;
  } else {
    const isRight = design.logoPosition === 'right';
    const maxTextW = Math.max(360, contentW - 96 - (isRight ? 40 : 280));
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
      52 + Math.max(1, showroomLines.length) * Math.round(fsShowroom * 1.24);
    if (branchLines.length > 0) {
      endOffset += branchLines.length * Math.round(fsLabel * 1.35);
    }
    if (addressLines.length > 0) {
      endOffset += addressLines.length * Math.round(fsLabel * 1.3);
    }
    headerH = Math.max(156, endOffset + 28);
  }

  // Measure Vehicle & Customer Strip height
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
  if (hasCustomerInfo) {
    const custParts: string[] = [];
    if (state.customerName.trim()) custParts.push(`ลูกค้า: คุณ${state.customerName.trim()}`);
    if (state.customerPhone.trim()) custParts.push(`โทร: ${state.customerPhone.trim()}`);
    if (state.bookingDetails?.trim()) custParts.push(state.bookingDetails.trim());
    mCtx.font = `600 ${fsLabel + 1}px ${fontStack}`;
    const custLines = wrapText(mCtx, custParts.join('   |   '), contentW - 44);
    customerBoxH = 22 + custLines.length * Math.round((fsLabel + 1) * 1.42) + 18;
  }

  const vehicleStripH =
    32 +
    Math.round(fsLabel * 1.25) +
    modelLines.length * Math.round(fsModel * 1.24) +
    10 +
    subLines.length * Math.round(fsLabel * 1.38) +
    (hasCustomerInfo ? 18 + customerBoxH : 0) +
    30;

  // Hero Strip height (2 big KPI cards on top + 1 clean full-width rate/tenor bar below)
  const heroSubText = calc.isCashPurchase
    ? 'ชำระเต็มจำนวน (ไม่มีดอกเบี้ย · ไม่จัดไฟแนนซ์)'
    : `ระยะเวลาผ่อน ${calc.tenorMonths} งวด (${calc.tenorYears} ปี) · ดอกเบี้ย ${calc.effectiveInterestRate.toFixed(2)}% ต่อปี${
        calc.specialDiscountActive ? ` (${calc.specialDiscountLabel})` : ''
      }${state.payFirstInstallmentOnDelivery ? ' · ชำระงวดแรกวันรับรถ' : ''}`;
  mCtx.font = `600 ${fsLabel}px ${fontStack}`;
  const heroSubLines = wrapText(mCtx, heroSubText, contentW - 48);
  const heroCardH = 166 + 16 + heroSubLines.length * Math.round(fsLabel * 1.38) + 34;
  const heroStripH = 36 + heroCardH + 36;

  // Section 1 card height
  const sectionHeaderH = 68;
  const card1H = 26 + sectionHeaderH + measureRowsHeight(priceRows) + 16;

  // Section 2 card height
  const card2H = 26 + sectionHeaderH + measureRowsHeight(financeRows) + 16;

  // Section 3 card height (+ highlighted net total strip at bottom)
  const netDueBoxH = 82;
  const card3H = 26 + sectionHeaderH + measureRowsHeight(deliveryRows) + 18 + netDueBoxH + 28;

  // Section 4 card height (Benefits, Freebies & Notes)
  const hasBenefitsBlock = benefitBullets.length > 0;
  const hasFreebiesBlock = freebieBullets.length > 0;
  const noteTrimmed = state.quoteNote.trim();
  const hasSection4 = hasBenefitsBlock || hasFreebiesBlock || Boolean(noteTrimmed);

  let card4H = 0;
  let noteLines: string[] = [];
  if (hasSection4) {
    card4H = 30;
    if (hasBenefitsBlock) {
      card4H += sectionHeaderH + measureBulletsHeight(benefitBullets) + 14;
    }
    if (hasFreebiesBlock) {
      card4H +=
        (hasBenefitsBlock ? 22 : 0) +
        Math.round(fsLabel * 1.45) +
        12 +
        measureBulletsHeight(freebieBullets) +
        10;
    }
    if (noteTrimmed) {
      mCtx.font = `500 ${fsLabel}px ${fontStack}`;
      noteLines = wrapText(mCtx, `หมายเหตุเพิ่มเติม: ${noteTrimmed}`, cardInnerW - 32);
      card4H += 16 + noteLines.length * Math.round(fsLabel * 1.42) + 28;
    }
    card4H += 22;
  }

  // Footer height
  const footerH = !isAnonymous ? 116 : 40;

  // Total Canvas Height
  const sectionGap = 24;
  const topBarH = 12;
  const totalH =
    topBarH +
    headerH +
    vehicleStripH +
    heroStripH +
    28 +
    card1H +
    sectionGap +
    card2H +
    sectionGap +
    card3H +
    (hasSection4 ? sectionGap + card4H : 0) +
    32 +
    footerH;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = Math.round(totalH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถวาดใบเสนอราคาลงบน Canvas ได้');
  }

  ctx.textBaseline = 'alphabetic';

  // Background fill
  ctx.fillStyle = design.backgroundColor;
  ctx.fillRect(0, 0, W, canvas.height);

  // Top primary accent bar
  ctx.fillStyle = design.primaryColor;
  ctx.fillRect(0, 0, W, topBarH);

  let curY = topBarH;

  // ==========================================
  // 1. HEADER BANNER
  // ==========================================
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
    const logoSize = 96;
    drawLogo((W - logoSize) / 2, curY + 28, logoSize);
    let ty = curY + 28 + logoSize + 44;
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
    const logoSize = 96;
    const isRight = design.logoPosition === 'right';
    const logoX = isRight ? W - outerPad - logoSize : outerPad;
    const textX = isRight ? outerPad : outerPad + logoSize + 24;

    drawLogo(logoX, curY + Math.round((headerH - logoSize) / 2), logoSize);

    let ty = curY + 52;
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

  // ==========================================
  // 2. VEHICLE & CUSTOMER STRIP
  // ==========================================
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
    const custParts: string[] = [];
    if (state.customerName.trim()) custParts.push(`ลูกค้า: คุณ${state.customerName.trim()}`);
    if (state.customerPhone.trim()) custParts.push(`โทร: ${state.customerPhone.trim()}`);
    if (state.bookingDetails?.trim()) custParts.push(state.bookingDetails.trim());
    mCtx.font = `600 ${fsLabel + 1}px ${fontStack}`;
    const custLines = wrapText(mCtx, custParts.join('   |   '), contentW - 44);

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

  // ==========================================
  // 3. HERO SUMMARY BANNER
  // ==========================================
  ctx.fillStyle = design.tableHeaderBgColor;
  ctx.fillRect(0, curY, W, heroStripH);

  const heroY = curY + 36;
  const kpiGap = 20;
  const kpiW = (contentW - kpiGap) / 2;
  const kpiH = 166;
  const kpiBg = isHeroDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.05)';
  const kpiBorder = isHeroDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)';

  // Left KPI Box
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

  // Right KPI Box
  const rightKpiX = outerPad + kpiW + kpiGap;
  drawRoundedRectPath(ctx, rightKpiX, heroY, kpiW, kpiH, 18);
  ctx.fillStyle = kpiBg;
  ctx.fill();
  ctx.strokeStyle = kpiBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = isHeroDark ? 'rgba(248,250,252,0.78)' : 'rgba(15,23,42,0.7)';
  ctx.font = `600 ${fsLabel}px ${fontStack}`;
  ctx.fillText('ยอดชำระวันรับรถสุทธิ', rightKpiX + 28, heroY + 48);

  drawFittedKpiNumber(
    rightKpiX + 28,
    heroY + 116,
    formatTHB(calc.totalDeliveryCashDue),
    ' บาท',
    heroPositiveColor,
    kpiW - 56
  );

  // Full-width Tenor & Interest Sub-pill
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

  curY += heroStripH + 28;

  // ==========================================
  // 4. SECTION CARDS HELPER
  // ==========================================
  const drawSectionHeader = (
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

      const lineH = Math.round(fsBody * 1.42);
      const baselineY = y + fsBody;

      // Label lines (left)
      ctx.fillStyle =
        row.labelColor || (row.bold ? design.textColor : mutedBodyColor);
      ctx.font = `${row.bold ? '700' : '500'} ${fsBody}px ${fontStack}`;
      lines.forEach((line, idx) => {
        ctx.fillText(line, x, baselineY + idx * lineH);
      });

      // Value (right-aligned, never wraps)
      ctx.fillStyle =
        row.valueColor || (row.muted ? mutedBodyColor : design.textColor);
      ctx.font = `${row.bold ? '800' : '600'} ${fsRowVal}px ${fontStack}`;
      ctx.textAlign = 'right';
      ctx.fillText(row.value, x + cardInnerW, baselineY);
      ctx.textAlign = 'left';

      y += Math.max(1, lines.length) * lineH + 18;
    }
    return y;
  };

  // --- Card 1: สรุปราคารถและส่วนลด ---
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
    'สรุปราคารถและส่วนลด'
  );
  drawKeyValueRows(outerPad + cardPadX, curY + 28 + sectionHeaderH, priceRows);
  curY += card1H + sectionGap;

  // --- Card 2: รายละเอียดการผ่อนและยอดจัด ---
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
    calc.isCashPurchase
      ? 'รูปแบบการชำระเงิน (ซื้อสด)'
      : 'รายละเอียดการผ่อนและยอดจัด'
  );
  drawKeyValueRows(outerPad + cardPadX, curY + 28 + sectionHeaderH, financeRows);
  curY += card2H + sectionGap;

  // --- Card 3: ยอดชำระวันรับรถ ---
  drawRoundedRectPath(ctx, outerPad, curY, contentW, card3H, 20);
  ctx.fillStyle = cardSurface;
  ctx.fill();
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  drawSectionHeader(
    outerPad + cardPadX,
    curY + 28,
    '3',
    'ยอดชำระวันรับรถ'
  );
  const afterDeliveryRowsY = drawKeyValueRows(
    outerPad + cardPadX,
    curY + 28 + sectionHeaderH,
    deliveryRows
  );

  // Highlighted Total Delivery Cash Due Box
  const totalBoxY = afterDeliveryRowsY + 6;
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

  ctx.fillStyle = design.sectionTitleColor;
  ctx.font = `800 ${fsSectionTitle}px ${fontStack}`;
  const netLabelW = ctx.measureText('ยอดชำระวันรับรถสุทธิ').width;
  ctx.fillText('ยอดชำระวันรับรถสุทธิ', outerPad + cardPadX + 24, totalBoxY + 51);

  const netDueText = `${formatTHB(calc.totalDeliveryCashDue)} บาท`;
  let netDueFs = fsSectionTitle + 8;
  const maxNetDueW = cardInnerW - 48 - netLabelW - 24;
  while (netDueFs > 22) {
    ctx.font = `800 ${netDueFs}px ${fontStack}`;
    if (ctx.measureText(netDueText).width <= maxNetDueW) break;
    netDueFs -= 2;
  }
  ctx.fillStyle = design.sectionTitleColor;
  ctx.font = `800 ${netDueFs}px ${fontStack}`;
  ctx.textAlign = 'right';
  ctx.fillText(
    netDueText,
    outerPad + cardPadX + cardInnerW - 24,
    totalBoxY + 53
  );
  ctx.textAlign = 'left';

  curY += card3H + (hasSection4 ? sectionGap : 0);

  // --- Card 4: สิทธิประโยชน์ ของแถม โปรโมชั่น และหมายเหตุ ---
  if (hasSection4) {
    drawRoundedRectPath(ctx, outerPad, curY, contentW, card4H, 20);
    ctx.fillStyle = cardSurface;
    ctx.fill();
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    let y4 = curY + 30;
    const drawBullets = (items: BulletItem[]) => {
      for (const item of items) {
        const bFs = fsBody - 2;
        const lineH = Math.round(bFs * 1.44);
        ctx.font = `${item.bold ? '600' : '400'} ${bFs}px ${fontStack}`;
        const lines = wrapText(ctx, item.text, cardInnerW - 34);

        ctx.fillStyle = item.markerColor;
        ctx.font = `800 ${bFs}px ${fontStack}`;
        ctx.fillText(item.marker, outerPad + cardPadX, y4 + bFs);

        ctx.fillStyle = design.textColor;
        ctx.font = `${item.bold ? '600' : '400'} ${bFs}px ${fontStack}`;
        lines.forEach((line, idx) => {
          ctx.fillText(line, outerPad + cardPadX + 30, y4 + bFs + idx * lineH);
        });

        y4 += Math.max(1, lines.length) * lineH + 12;
      }
    };

    if (hasBenefitsBlock) {
      drawSectionHeader(
        outerPad + cardPadX,
        y4,
        '4',
        `สิทธิประโยชน์ที่ได้รับ (${calc.trim.packageTitle})`
      );
      y4 += sectionHeaderH;
      drawBullets(benefitBullets);
      y4 += 14;
    }

    if (hasFreebiesBlock) {
      if (hasBenefitsBlock) {
        ctx.fillStyle = subtleDivider;
        ctx.fillRect(outerPad + cardPadX, y4, cardInnerW, 2);
        y4 += 22;
      }
      ctx.fillStyle = design.sectionTitleColor;
      ctx.font = `800 ${fsBody}px ${fontStack}`;
      ctx.fillText(
        'ของแถมและโปรโมชั่นเพิ่มเติมจากโชว์รูม',
        outerPad + cardPadX,
        y4 + fsBody
      );
      y4 += Math.round(fsLabel * 1.45) + 12;
      drawBullets(freebieBullets);
      y4 += 10;
    }

    if (noteTrimmed) {
      y4 += 8;
      const noteBoxH = noteLines.length * Math.round(fsLabel * 1.42) + 28;
      drawRoundedRectPath(
        ctx,
        outerPad + cardPadX,
        y4,
        cardInnerW,
        noteBoxH,
        12
      );
      ctx.fillStyle = isBodyDark
        ? 'rgba(255,255,255,0.06)'
        : 'rgba(15,23,42,0.04)';
      ctx.fill();

      let ny = y4 + 34;
      ctx.fillStyle = mutedBodyColor;
      ctx.font = `500 ${fsLabel}px ${fontStack}`;
      for (const nl of noteLines) {
        ctx.fillText(nl, outerPad + cardPadX + 16, ny);
        ny += Math.round(fsLabel * 1.42);
      }
    }

    curY += card4H;
  }

  // ==========================================
  // 5. ADVISOR FOOTER
  // ==========================================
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

  const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpg' ? 'jpg' : 'png';
  const dataUrl = canvas.toDataURL(mimeType, 0.95);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('ไม่สามารถสร้างไฟล์รูปภาพใบเสนอราคาได้'));
      },
      mimeType,
      0.95
    );
  });

  const safeBase = `ใบเสนอราคา_${calc.trim.modelName}_${calc.trim.trimName}`
    .replace(/\s+/g, '_')
    .replace(/[^\w\u0E00-\u0E7F-]/g, '');

  return {
    dataUrl,
    blob,
    filename: `${safeBase}.${ext}`,
    mimeType,
  };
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

  const fontStack = `"${design.fontFamily}", "Noto Sans Thai", "Prompt", "Sarabun", "Kanit", "IBM Plex Sans Thai", "Leelawadee UI", "Thonburi", "Tahoma", system-ui, sans-serif`;

  if (document.fonts) {
    try {
      await Promise.all([
        document.fonts.ready,
        document.fonts.load(`400 28px "${design.fontFamily}"`),
        document.fonts.load(`600 28px "${design.fontFamily}"`),
        document.fonts.load(`700 32px "${design.fontFamily}"`),
        document.fonts.load(`800 44px "${design.fontFamily}"`),
      ]);
    } catch {
      await document.fonts.ready.catch(() => {});
    }
  }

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

  const rawBase = Math.min(18, Math.max(11, Number(design.fontSizePx) || 14));
  const scale = rawBase / 14;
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

  // Prominent Net Car Price Box inside Hero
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

  const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpg' ? 'jpg' : 'png';
  const dataUrl = canvas.toDataURL(mimeType, 0.95);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('ไม่สามารถสร้างรูปภาพข้อเสนอราคาและของแถมได้'));
      },
      mimeType,
      0.95
    );
  });

  const safeBase = `ข้อเสนอราคาและของแถม_${calc.trim.modelName}_${calc.trim.trimName}`
    .replace(/\s+/g, '_')
    .replace(/[^\w\u0E00-\u0E7F-]/g, '');

  return {
    dataUrl,
    blob,
    filename: `${safeBase}.${ext}`,
    mimeType,
  };
}
