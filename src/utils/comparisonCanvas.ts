import { DEFAULT_QUOTATION_DESIGN } from '../data/defaultCatalog';
import {
  CalculatedComparisonPlan,
  CalculatedQuote,
  ComparisonPriceBasis,
  DealerSettings,
  QuoteState,
} from '../types/dealer';
import { ExportImageFormat } from './exportQuote';
import { formatTHB, formatTHBDecimal } from './finance';
import { formatSignedTHB } from './paymentComparison';
import { QuotationCanvasResult } from './quotationCanvas';

export interface BuildPaymentComparisonCanvasParams {
  settings: DealerSettings;
  state: QuoteState;
  plans: CalculatedComparisonPlan[];
  priceBasis: ComparisonPriceBasis;
  customerName: string;
  note: string;
  format?: ExportImageFormat;
}

export interface BuildTwoQuoteComparisonCanvasParams {
  settings: DealerSettings;
  calcA: CalculatedQuote;
  calcB: CalculatedQuote;
  customerA?: string;
  customerB?: string;
  totalCostA: number;
  totalCostB: number;
  anonymousMode?: boolean;
  format?: ExportImageFormat;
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

async function ensureFontsReady(preferredFamily: string) {
  if (!document.fonts) return;
  try {
    await Promise.all([
      document.fonts.ready,
      document.fonts.load(`500 24px "${preferredFamily}"`),
      document.fonts.load(`700 28px "${preferredFamily}"`),
      document.fonts.load(`800 36px "${preferredFamily}"`),
    ]);
  } catch {
    await document.fonts.ready.catch(() => {});
  }
}

function drawFitCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  baselineY: number,
  maxWidth: number,
  baseFontSize: number,
  weight: string,
  fontStack: string,
  color: string
) {
  let fs = baseFontSize;
  while (fs > 15) {
    ctx.font = `${weight} ${fs}px ${fontStack}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    fs -= 1;
  }
  ctx.fillStyle = color;
  ctx.font = `${weight} ${fs}px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.fillText(text, centerX, baselineY);
  ctx.textAlign = 'left';
}

function drawFitRightText(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  baselineY: number,
  maxWidth: number,
  baseFontSize: number,
  weight: string,
  fontStack: string,
  color: string
) {
  let fs = baseFontSize;
  while (fs > 15) {
    ctx.font = `${weight} ${fs}px ${fontStack}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    fs -= 1;
  }
  ctx.fillStyle = color;
  ctx.font = `${weight} ${fs}px ${fontStack}`;
  ctx.textAlign = 'right';
  ctx.fillText(text, rightX, baselineY);
  ctx.textAlign = 'left';
}

export async function buildPaymentComparisonCanvasImage(
  params: BuildPaymentComparisonCanvasParams
): Promise<QuotationCanvasResult> {
  const {
    settings,
    state,
    plans,
    priceBasis,
    customerName,
    note,
    format = 'png',
  } = params;

  if (plans.length === 0) {
    throw new Error('ไม่มีแผนเปรียบเทียบค่างวด');
  }

  const design = {
    ...DEFAULT_QUOTATION_DESIGN,
    ...(settings.quotationDesign || {}),
  };
  const fontStack = `"${design.fontFamily}", "Noto Sans Thai", "Prompt", "Sarabun", "Kanit", "IBM Plex Sans Thai", "Leelawadee UI", "Thonburi", "Tahoma", system-ui, sans-serif`;
  await ensureFontsReady(design.fontFamily);

  const firstCalc = plans[0].calc;
  const isAnonymous = Boolean(state.anonymousMode);
  const lowestMonthly = Math.min(...plans.map((p) => p.calc.monthlyInstallment));

  const W = 1080;
  const outerPad = 36;
  const contentW = W - outerPad * 2;

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = W;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('ไม่สามารถสร้าง Canvas สำหรับตารางเปรียบเทียบได้');
  }

  // Header text wrap measurement
  const modelTitle = `${firstCalc.trim.modelName} รุ่น ${firstCalc.trim.trimName}`;
  mCtx.font = `800 34px ${fontStack}`;
  const modelLines = wrapText(mCtx, modelTitle, 640);

  const subText = `${
    customerName.trim() ? `จัดทำสำหรับ คุณ${customerName.trim()} · ` : ''
  }${
    priceBasis === 'actual'
      ? 'ยอดเสนอจริงตามเงื่อนไขไฟแนนซ์'
      : 'ยอดประมาณการเบื้องต้น'
  }`;
  mCtx.font = `500 21px ${fontStack}`;
  const subLines = wrapText(mCtx, subText, 640);

  const topBarH = 10;
  const headerH =
    34 +
    28 +
    modelLines.length * 42 +
    8 +
    subLines.length * 28 +
    30;

  // Table dimensions
  const planCount = plans.length;
  const labelColW = planCount >= 4 ? 268 : planCount === 3 ? 290 : 340;
  const planColW = (contentW - labelColW) / planCount;

  interface TableCell {
    primary: string;
    secondary?: string;
    color?: string;
    bold?: boolean;
  }
  interface ComparisonTableRow {
    label: string;
    highlight?: 'amber' | 'stripe' | 'plain';
    cells: TableCell[];
  }

  const rows: ComparisonTableRow[] = [
    {
      label: 'เงินดาวน์',
      highlight: 'stripe',
      cells: plans.map((p) => {
        const pct = Math.round(p.calc.downPercentActual * 10) / 10;
        return {
          primary: `${formatTHB(p.calc.downPaymentGross)} ฿`,
          secondary: `(${pct}%)`,
          bold: true,
        };
      }),
    },
    {
      label: 'ยอดจัดไฟแนนซ์',
      highlight: 'plain',
      cells: plans.map((p) => ({
        primary: `${formatTHB(p.calc.financeAmount)} ฿`,
      })),
    },
    {
      label: 'ระยะเวลาผ่อน',
      highlight: 'stripe',
      cells: plans.map((p) => ({
        primary: `${p.calc.tenorMonths} งวด`,
        secondary: `(${p.calc.tenorYears} ปี)`,
        bold: true,
      })),
    },
    {
      label: 'ดอกเบี้ย / ปี',
      highlight: 'plain',
      cells: plans.map((p) => ({
        primary: `${p.calc.effectiveInterestRate.toFixed(2)}%`,
        color: '#0369a1',
        bold: true,
      })),
    },
    {
      label: 'ค่างวด / เดือน',
      highlight: 'amber',
      cells: plans.map((p) => ({
        primary: `${formatTHB(p.calc.monthlyInstallment)} ฿`,
        secondary:
          p.calc.monthlyInstallment === lowestMonthly && plans.length > 1
            ? 'ต่ำสุด'
            : undefined,
        color: '#0f172a',
        bold: true,
      })),
    },
    {
      label: 'ส่วนต่าง / เดือน',
      highlight: 'plain',
      cells: plans.map((p, idx) => ({
        primary:
          idx === 0
            ? 'แบบหลัก'
            : `${formatSignedTHB(p.monthlyDiffFromBase)}`,
        secondary: idx === 0 ? undefined : 'บาท/เดือน',
        color:
          idx === 0
            ? '#64748b'
            : p.monthlyDiffFromBase < 0
            ? '#047857'
            : p.monthlyDiffFromBase > 0
            ? '#b45309'
            : '#334155',
        bold: true,
      })),
    },
    {
      label: 'ดอกเบี้ยรวมตลอดสัญญา',
      highlight: 'stripe',
      cells: plans.map((p) => ({
        primary: `${formatTHBDecimal(p.calc.totalInterest)} ฿`,
        color: '#334155',
      })),
    },
  ];

  const tHeadH = 92;
  const rowHeights = rows.map((r) => {
    mCtx.font = `700 22px ${fontStack}`;
    const labelLines = wrapText(mCtx, r.label, labelColW - 36);
    const hasSub = r.cells.some((c) => Boolean(c.secondary));
    const minH = r.highlight === 'amber' ? 104 : hasSub ? 90 : 72;
    return Math.max(minH, labelLines.length * 30 + 36);
  });
  const tableH = tHeadH + rowHeights.reduce((a, b) => a + b, 0);

  // Note + Footer measurement
  const noteHeading = `หมายเหตุ: ${
    priceBasis === 'actual'
      ? 'ตัวเลขคำนวณตามอัตราดอกเบี้ยและเงื่อนไขไฟแนนซ์จริง'
      : 'ตัวเลขเป็นการประมาณการเบื้องต้น สามารถปรับเปลี่ยนเงินดาวน์และงวดได้'
  }`;
  mCtx.font = `700 20px ${fontStack}`;
  const noteHeadLines = wrapText(mCtx, noteHeading, contentW - 36);
  let customNoteLines: string[] = [];
  if (note.trim()) {
    mCtx.font = `500 20px ${fontStack}`;
    customNoteLines = wrapText(mCtx, note.trim(), contentW - 36);
  }
  const noteBoxH =
    22 +
    noteHeadLines.length * 28 +
    (customNoteLines.length > 0 ? 8 + customNoteLines.length * 28 : 0) +
    22;

  const footerH = !isAnonymous ? 92 : 24;
  const totalH = topBarH + headerH + 32 + tableH + 24 + noteBoxH + 28 + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = Math.round(totalH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถวาดตารางเปรียบเทียบค่างวดได้');
  }
  ctx.textBaseline = 'alphabetic';

  // Card background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, canvas.height);

  // Gold-Copper top bar
  const gradBar = ctx.createLinearGradient(0, 0, W, 0);
  gradBar.addColorStop(0, '#b45309');
  gradBar.addColorStop(0.5, '#f59e0b');
  gradBar.addColorStop(1, '#d97706');
  ctx.fillStyle = gradBar;
  ctx.fillRect(0, 0, W, topBarH);

  // Dark Navy Header
  const gradHeader = ctx.createLinearGradient(0, topBarH, W, topBarH + headerH);
  gradHeader.addColorStop(0, '#070d1f');
  gradHeader.addColorStop(1, '#162652');
  ctx.fillStyle = gradHeader;
  ctx.fillRect(0, topBarH, W, headerH);

  let hy = topBarH + 46;
  ctx.fillStyle = '#fcd34d';
  ctx.font = `800 20px ${fontStack}`;
  ctx.fillText('ตารางเปรียบเทียบค่างวดรถยนต์ · PAYMENT COMPARISON', outerPad, hy);
  hy += 42;

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 34px ${fontStack}`;
  for (const ml of modelLines) {
    ctx.fillText(ml, outerPad, hy);
    hy += 42;
  }
  hy += 4;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 21px ${fontStack}`;
  for (const sl of subLines) {
    ctx.fillText(sl, outerPad, hy);
    hy += 28;
  }

  // Right price summary inside Header
  ctx.textAlign = 'right';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 19px ${fontStack}`;
  ctx.fillText('ราคารถสุทธิ', W - outerPad, topBarH + 54);
  drawFitRightText(
    ctx,
    `${formatTHB(firstCalc.netCarPrice)} บาท`,
    W - outerPad,
    topBarH + 98,
    330,
    34,
    '800',
    fontStack,
    '#fcd34d'
  );
  if (!isAnonymous) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `600 19px ${fontStack}`;
    ctx.fillText(
      `${settings.showroom.showroomName || 'JIN MOTOR'}${
        settings.showroom.salesName ? ` · ${settings.showroom.salesName}` : ''
      }`,
      W - outerPad,
      topBarH + 132
    );
  }
  ctx.textAlign = 'left';

  // Comparison Table Container
  const tableX = outerPad;
  const tableY = topBarH + headerH + 32;

  ctx.save();
  drawRoundedRectPath(ctx, tableX, tableY, contentW, tableH, 18);
  ctx.clip();

  // Table Head
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(tableX, tableY, contentW, tHeadH);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText('รายละเอียดเงื่อนไข', tableX + 22, tableY + 54);

  plans.forEach((p, idx) => {
    const colX = tableX + labelColW + idx * planColW;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(colX, tableY, 1.5, tHeadH);

    drawFitCenteredText(
      ctx,
      p.input.label,
      colX + planColW / 2,
      tableY + 42,
      planColW - 18,
      24,
      '800',
      fontStack,
      idx === 0 ? '#fcd34d' : '#ffffff'
    );
    drawFitCenteredText(
      ctx,
      `${p.calc.tenorMonths} งวด (${p.calc.tenorYears} ปี)`,
      colX + planColW / 2,
      tableY + 72,
      planColW - 18,
      19,
      '500',
      fontStack,
      '#cbd5e1'
    );
  });

  // Table Body Rows
  let ry = tableY + tHeadH;
  rows.forEach((row, rIdx) => {
    const rh = rowHeights[rIdx];
    ctx.fillStyle =
      row.highlight === 'amber'
        ? '#fffbeb'
        : row.highlight === 'stripe'
        ? '#f8fafc'
        : '#ffffff';
    ctx.fillRect(tableX, ry, contentW, rh);

    // Horizontal divider
    ctx.fillStyle = row.highlight === 'amber' ? '#fde68a' : '#e2e8f0';
    ctx.fillRect(tableX, ry, contentW, 1.5);

    // Left Label
    ctx.font = `${row.highlight === 'amber' ? '800' : '700'} 22px ${fontStack}`;
    const labelLines = wrapText(ctx, row.label, labelColW - 36);
    const totalLabelTextH = labelLines.length * 30;
    let ly = ry + Math.round((rh - totalLabelTextH) / 2) + 22;
    ctx.fillStyle = row.highlight === 'amber' ? '#0f172a' : '#334155';
    for (const ll of labelLines) {
      ctx.fillText(ll, tableX + 20, ly);
      ly += 30;
    }

    // Plan Columns
    row.cells.forEach((cell, cIdx) => {
      const colX = tableX + labelColW + cIdx * planColW;
      ctx.fillStyle = row.highlight === 'amber' ? '#fde68a' : '#e2e8f0';
      ctx.fillRect(colX, ry, 1.5, rh);

      const primaryFs =
        row.highlight === 'amber'
          ? planCount >= 4
            ? 24
            : 28
          : planCount >= 4
          ? 21
          : 23;
      const primaryColor = cell.color || '#0f172a';
      const weight = cell.bold ? '800' : '600';

      if (cell.secondary) {
        const topBase = ry + Math.round(rh / 2) - 2;
        drawFitCenteredText(
          ctx,
          cell.primary,
          colX + planColW / 2,
          topBase,
          planColW - 18,
          primaryFs,
          weight,
          fontStack,
          primaryColor
        );
        drawFitCenteredText(
          ctx,
          cell.secondary,
          colX + planColW / 2,
          topBase + 27,
          planColW - 18,
          18,
          '700',
          fontStack,
          row.highlight === 'amber' ? '#047857' : '#64748b'
        );
      } else {
        drawFitCenteredText(
          ctx,
          cell.primary,
          colX + planColW / 2,
          ry + Math.round(rh / 2) + 8,
          planColW - 18,
          primaryFs,
          weight,
          fontStack,
          primaryColor
        );
      }
    });

    ry += rh;
  });

  ctx.restore();

  // Table Outer Border
  drawRoundedRectPath(ctx, tableX, tableY, contentW, tableH, 18);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Note Box
  const noteY = tableY + tableH + 24;
  drawRoundedRectPath(ctx, outerPad, noteY, contentW, noteBoxH, 14);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  let ny = noteY + 38;
  ctx.fillStyle = '#1e293b';
  ctx.font = `700 20px ${fontStack}`;
  for (const nhl of noteHeadLines) {
    ctx.fillText(nhl, outerPad + 18, ny);
    ny += 28;
  }
  if (customNoteLines.length > 0) {
    ny += 6;
    ctx.fillStyle = '#475569';
    ctx.font = `500 20px ${fontStack}`;
    for (const cnl of customNoteLines) {
      ctx.fillText(cnl, outerPad + 18, ny);
      ny += 28;
    }
  }

  // Showroom Footer (if not anonymous)
  if (!isAnonymous) {
    const fy = canvas.height - footerH;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, fy, W, footerH);

    ctx.fillStyle = '#fcd34d';
    ctx.font = `800 23px ${fontStack}`;
    ctx.fillText(
      settings.showroom.salesName || settings.showroom.showroomName || 'JIN MOTOR',
      outerPad,
      fy + 42
    );
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 19px ${fontStack}`;
    ctx.fillText(
      settings.showroom.showroomName || 'JIN MOTOR',
      outerPad,
      fy + 72
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 21px ${fontStack}`;
    ctx.fillText(
      `โทร: ${settings.showroom.salesPhone || settings.showroom.phone || '-'}`,
      W - outerPad,
      fy + 42
    );
    if (settings.showroom.lineId) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `600 19px ${fontStack}`;
      ctx.fillText(`LINE: ${settings.showroom.lineId}`, W - outerPad, fy + 72);
    }
    ctx.textAlign = 'left';
  }

  const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpg' ? 'jpg' : 'png';
  const dataUrl = canvas.toDataURL(mimeType, 0.95);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('ไม่สามารถสร้างรูปภาพตารางเปรียบเทียบได้'));
      },
      mimeType,
      0.95
    );
  });

  const safeModel = `${firstCalc.trim.modelName}_${firstCalc.trim.trimName}`
    .replace(/\s+/g, '_')
    .replace(/[^\w\u0E00-\u0E7F-]/g, '');

  return {
    dataUrl,
    blob,
    filename: `เปรียบเทียบค่างวด_${safeModel}.${ext}`,
    mimeType,
    width: canvas.width,
    height: canvas.height,
    pageNumber: 1,
    totalPages: 1,
    pageLabel: 'ตารางเปรียบเทียบ',
  };
}

export async function buildTwoQuoteComparisonCanvasImage(
  params: BuildTwoQuoteComparisonCanvasParams
): Promise<QuotationCanvasResult> {
  const {
    settings,
    calcA,
    calcB,
    customerA = '',
    customerB = '',
    totalCostA,
    totalCostB,
    anonymousMode = false,
    format = 'png',
  } = params;

  const design = {
    ...DEFAULT_QUOTATION_DESIGN,
    ...(settings.quotationDesign || {}),
  };
  const fontStack = `"${design.fontFamily}", "Noto Sans Thai", "Prompt", "Sarabun", "Kanit", "IBM Plex Sans Thai", "Leelawadee UI", "Thonburi", "Tahoma", system-ui, sans-serif`;
  await ensureFontsReady(design.fontFamily);

  const W = 1080;
  const outerPad = 36;
  const contentW = W - outerPad * 2;
  const topBarH = 10;
  const headerH = 148;

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = W;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('ไม่สามารถสร้าง Canvas สำหรับเปรียบเทียบ 2 ใบได้');
  }

  const diffFmt = (a: number, b: number, unit = '฿', dec = false) => {
    const diff = Number((b - a).toFixed(2));
    if (Math.abs(diff) < 0.01) return { text: 'เท่ากัน', color: '#64748b' };
    const absTxt = dec ? formatTHBDecimal(Math.abs(diff)) : formatTHB(Math.abs(diff));
    return {
      text: `${diff > 0 ? `+${absTxt}` : `-${absTxt}`} ${unit}`,
      color: diff < 0 ? '#047857' : '#b45309',
    };
  };

  interface TwoRow {
    label: string;
    aVal: string;
    bVal: string;
    diffText: string;
    diffColor?: string;
    highlight?: 'amber' | 'emerald' | 'dark' | 'stripe' | 'plain';
  }

  const rows: TwoRow[] = [
    {
      label: 'รุ่นรถยนต์',
      aVal: `${calcA.trim.modelName} · ${calcA.trim.trimName}`,
      bVal: `${calcB.trim.modelName} · ${calcB.trim.trimName}`,
      diffText: calcA.trim.id === calcB.trim.id ? 'รุ่นเดียวกัน' : 'คนละรุ่น',
      diffColor: '#64748b',
      highlight: 'plain',
    },
    {
      label: 'รูปแบบการซื้อ',
      aVal: calcA.isCashPurchase ? 'ซื้อเงินสด' : `ผ่อน ${calcA.tenorMonths} งวด`,
      bVal: calcB.isCashPurchase ? 'ซื้อเงินสด' : `ผ่อน ${calcB.tenorMonths} งวด`,
      diffText:
        calcA.isCashPurchase === calcB.isCashPurchase
          ? calcA.isCashPurchase
            ? 'ซื้อสดทั้งคู่'
            : calcA.tenorMonths === calcB.tenorMonths
            ? 'งวดเท่ากัน'
            : `${calcB.tenorMonths - calcA.tenorMonths > 0 ? '+' : ''}${
                calcB.tenorMonths - calcA.tenorMonths
              } งวด`
          : 'สด vs ผ่อน',
      diffColor: '#64748b',
      highlight: 'stripe',
    },
    {
      label: 'ราคารถสุทธิ',
      aVal: `${formatTHB(calcA.netCarPrice)} ฿`,
      bVal: `${formatTHB(calcB.netCarPrice)} ฿`,
      diffText: diffFmt(calcA.netCarPrice, calcB.netCarPrice).text,
      diffColor: diffFmt(calcA.netCarPrice, calcB.netCarPrice).color,
      highlight: 'plain',
    },
    {
      label: 'เงินดาวน์คงเหลือ',
      aVal: calcA.isCashPurchase
        ? '— (ซื้อสด)'
        : `${formatTHB(calcA.netDownPayment)} ฿ (${calcA.downPercentActual.toFixed(1)}%)`,
      bVal: calcB.isCashPurchase
        ? '— (ซื้อสด)'
        : `${formatTHB(calcB.netDownPayment)} ฿ (${calcB.downPercentActual.toFixed(1)}%)`,
      diffText: diffFmt(calcA.netDownPayment, calcB.netDownPayment).text,
      diffColor: diffFmt(calcA.netDownPayment, calcB.netDownPayment).color,
      highlight: 'stripe',
    },
    {
      label: 'ยอดจัดไฟแนนซ์',
      aVal: `${formatTHB(calcA.financeAmount)} ฿`,
      bVal: `${formatTHB(calcB.financeAmount)} ฿`,
      diffText: diffFmt(calcA.financeAmount, calcB.financeAmount).text,
      diffColor: diffFmt(calcA.financeAmount, calcB.financeAmount).color,
      highlight: 'plain',
    },
    {
      label: 'อัตราดอกเบี้ยต่อปี',
      aVal: calcA.isCashPurchase ? '0.00%' : `${calcA.effectiveInterestRate.toFixed(2)}%`,
      bVal: calcB.isCashPurchase ? '0.00%' : `${calcB.effectiveInterestRate.toFixed(2)}%`,
      diffText:
        Math.abs(calcB.effectiveInterestRate - calcA.effectiveInterestRate) < 0.005
          ? 'เท่ากัน'
          : `${
              calcB.effectiveInterestRate - calcA.effectiveInterestRate > 0 ? '+' : ''
            }${(calcB.effectiveInterestRate - calcA.effectiveInterestRate).toFixed(2)}%`,
      diffColor:
        calcB.effectiveInterestRate < calcA.effectiveInterestRate
          ? '#047857'
          : calcB.effectiveInterestRate > calcA.effectiveInterestRate
          ? '#b45309'
          : '#64748b',
      highlight: 'stripe',
    },
    {
      label: 'ค่างวดรายเดือน',
      aVal: calcA.isCashPurchase ? '0 ฿' : `${formatTHB(calcA.monthlyInstallment)} ฿/ด.`,
      bVal: calcB.isCashPurchase ? '0 ฿' : `${formatTHB(calcB.monthlyInstallment)} ฿/ด.`,
      diffText: diffFmt(calcA.monthlyInstallment, calcB.monthlyInstallment, '฿/ด.').text,
      diffColor: diffFmt(calcA.monthlyInstallment, calcB.monthlyInstallment, '฿/ด.').color,
      highlight: 'amber',
    },
    {
      label: 'ดอกเบี้ยรวมตลอดสัญญา',
      aVal: `${formatTHBDecimal(calcA.totalInterest)} ฿`,
      bVal: `${formatTHBDecimal(calcB.totalInterest)} ฿`,
      diffText: diffFmt(calcA.totalInterest, calcB.totalInterest, '฿', true).text,
      diffColor: diffFmt(calcA.totalInterest, calcB.totalInterest, '฿', true).color,
      highlight: 'plain',
    },
    {
      label:
        calcA.customerRefundAmount > 0 || calcB.customerRefundAmount > 0
          ? 'วันรับรถ / คืนเงินลูกค้า'
          : 'ยอดชำระวันรับรถสุทธิ',
      aVal:
        calcA.customerRefundAmount > 0
          ? `คืน ${formatTHB(calcA.customerRefundAmount)} ฿`
          : `${formatTHB(calcA.totalDeliveryCashDue)} ฿`,
      bVal:
        calcB.customerRefundAmount > 0
          ? `คืน ${formatTHB(calcB.customerRefundAmount)} ฿`
          : `${formatTHB(calcB.totalDeliveryCashDue)} ฿`,
      diffText: diffFmt(calcA.rawDeliveryCashDue, calcB.rawDeliveryCashDue).text,
      diffColor: diffFmt(calcA.rawDeliveryCashDue, calcB.rawDeliveryCashDue).color,
      highlight: 'emerald',
    },
    {
      label: 'ต้นทุนรวมทั้งหมด',
      aVal: `${formatTHBDecimal(totalCostA)} ฿`,
      bVal: `${formatTHBDecimal(totalCostB)} ฿`,
      diffText: diffFmt(totalCostA, totalCostB, '฿', true).text,
      diffColor:
        totalCostB < totalCostA
          ? '#34d399'
          : totalCostB > totalCostA
          ? '#fcd34d'
          : '#cbd5e1',
      highlight: 'dark',
    },
  ];

  const kpiBlockH = 196;
  const colLabelW = 288;
  const colAW = 260;
  const colBW = 260;
  const colDiffW = contentW - colLabelW - colAW - colBW;
  const tHeadH = 74;
  const rowH = 76;
  const tableH = tHeadH + rows.length * rowH;
  const footerH = !anonymousMode ? 92 : 28;
  const totalH = topBarH + headerH + 28 + kpiBlockH + 24 + tableH + 28 + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = Math.round(totalH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถวาดรูปเปรียบเทียบ 2 ใบเสนอราคาได้');
  }
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, canvas.height);

  // Top Bar + Header
  ctx.fillStyle = design.primaryColor;
  ctx.fillRect(0, 0, W, topBarH);

  const gradH = ctx.createLinearGradient(0, topBarH, W, topBarH + headerH);
  gradH.addColorStop(0, '#070d1f');
  gradH.addColorStop(1, '#162652');
  ctx.fillStyle = gradH;
  ctx.fillRect(0, topBarH, W, headerH);

  ctx.fillStyle = '#fcd34d';
  ctx.font = `800 20px ${fontStack}`;
  ctx.fillText('ตารางเปรียบเทียบใบเสนอราคา 2 รูปแบบ (A vs B)', outerPad, topBarH + 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 32px ${fontStack}`;
  ctx.fillText(
    `${calcA.trim.modelName} เทียบกับ ${calcB.trim.modelName}`,
    outerPad,
    topBarH + 94
  );
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 20px ${fontStack}`;
  ctx.fillText(
    'เปรียบเทียบค่างวด ยอดชำระวันรับรถ และต้นทุนรวมตลอดสัญญา',
    outerPad,
    topBarH + 128
  );

  // Two Summary KPI Cards (A & B)
  const kpiY = topBarH + headerH + 28;
  const gap = 20;
  const cardW = (contentW - gap) / 2;

  [
    {
      x: outerPad,
      tag: 'ใบเสนอราคา A',
      tagBg: '#f59e0b',
      calc: calcA,
      cust: customerA,
      totalCost: totalCostA,
    },
    {
      x: outerPad + cardW + gap,
      tag: 'ใบเสนอราคา B',
      tagBg: '#38bdf8',
      calc: calcB,
      cust: customerB,
      totalCost: totalCostB,
    },
  ].forEach((cItem) => {
    drawRoundedRectPath(ctx, cItem.x, kpiY, cardW, kpiBlockH, 18);
    ctx.fillStyle = '#0c1733';
    ctx.fill();
    ctx.strokeStyle = cItem.tagBg;
    ctx.lineWidth = 2;
    ctx.stroke();

    drawRoundedRectPath(ctx, cItem.x + 22, kpiY + 20, 140, 32, 8);
    ctx.fillStyle = cItem.tagBg;
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 18px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText(cItem.tag, cItem.x + 22 + 70, kpiY + 42);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 24px ${fontStack}`;
    ctx.fillText(
      `${cItem.calc.trim.modelName} · ${cItem.calc.trim.trimName}`,
      cItem.x + 22,
      kpiY + 84
    );

    if (cItem.cust.trim()) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `500 18px ${fontStack}`;
      ctx.fillText(`ลูกค้า: คุณ${cItem.cust.trim()}`, cItem.x + 22, kpiY + 112);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 18px ${fontStack}`;
    ctx.fillText('ค่างวด/เดือน', cItem.x + 22, kpiY + 144);
    ctx.fillText(
      cItem.calc.customerRefundAmount > 0 ? 'คืนเงินลูกค้า' : 'วันรับรถสุทธิ',
      cItem.x + 250,
      kpiY + 144
    );

    ctx.fillStyle = cItem.tagBg;
    ctx.font = `800 26px ${fontStack}`;
    ctx.fillText(
      cItem.calc.isCashPurchase
        ? 'ซื้อเงินสด'
        : `${formatTHB(cItem.calc.monthlyInstallment)} ฿`,
      cItem.x + 22,
      kpiY + 178
    );

    ctx.fillStyle = '#34d399';
    ctx.font = `800 26px ${fontStack}`;
    ctx.fillText(
      cItem.calc.customerRefundAmount > 0
        ? `คืน ${formatTHB(cItem.calc.customerRefundAmount)} ฿`
        : `${formatTHB(cItem.calc.totalDeliveryCashDue)} ฿`,
      cItem.x + 250,
      kpiY + 178
    );
  });

  // Table
  const tableX = outerPad;
  const tableY = kpiY + kpiBlockH + 24;
  ctx.save();
  drawRoundedRectPath(ctx, tableX, tableY, contentW, tableH, 18);
  ctx.clip();

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(tableX, tableY, contentW, tHeadH);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 21px ${fontStack}`;
  ctx.fillText('รายการเปรียบเทียบ', tableX + 20, tableY + 45);

  drawFitCenteredText(
    ctx,
    'แบบ A',
    tableX + colLabelW + colAW / 2,
    tableY + 45,
    colAW - 16,
    22,
    '800',
    fontStack,
    '#fcd34d'
  );
  drawFitCenteredText(
    ctx,
    'แบบ B',
    tableX + colLabelW + colAW + colBW / 2,
    tableY + 45,
    colBW - 16,
    22,
    '800',
    fontStack,
    '#7dd3fc'
  );
  drawFitCenteredText(
    ctx,
    'ส่วนต่าง (B - A)',
    tableX + colLabelW + colAW + colBW + colDiffW / 2,
    tableY + 45,
    colDiffW - 14,
    20,
    '700',
    fontStack,
    '#e2e8f0'
  );

  let ry = tableY + tHeadH;
  rows.forEach((row) => {
    const bg =
      row.highlight === 'dark'
        ? '#0c1733'
        : row.highlight === 'amber'
        ? '#fffbeb'
        : row.highlight === 'emerald'
        ? '#ecfdf5'
        : row.highlight === 'stripe'
        ? '#f8fafc'
        : '#ffffff';
    ctx.fillStyle = bg;
    ctx.fillRect(tableX, ry, contentW, rowH);

    ctx.fillStyle = row.highlight === 'dark' ? '#1e293b' : '#e2e8f0';
    ctx.fillRect(tableX, ry, contentW, 1.5);

    ctx.fillStyle =
      row.highlight === 'dark'
        ? '#fcd34d'
        : row.highlight === 'emerald'
        ? '#065f46'
        : '#1e293b';
    ctx.font = `${
      row.highlight === 'amber' || row.highlight === 'emerald' || row.highlight === 'dark'
        ? '800'
        : '700'
    } 21px ${fontStack}`;
    ctx.fillText(row.label, tableX + 20, ry + 46);

    const aColor =
      row.highlight === 'dark'
        ? '#fcd34d'
        : row.highlight === 'emerald'
        ? '#047857'
        : '#0f172a';
    const bColor =
      row.highlight === 'dark'
        ? '#7dd3fc'
        : row.highlight === 'emerald'
        ? '#047857'
        : '#0f172a';

    drawFitCenteredText(
      ctx,
      row.aVal,
      tableX + colLabelW + colAW / 2,
      ry + 46,
      colAW - 18,
      21,
      row.highlight === 'amber' || row.highlight === 'dark' ? '800' : '600',
      fontStack,
      aColor
    );
    drawFitCenteredText(
      ctx,
      row.bVal,
      tableX + colLabelW + colAW + colBW / 2,
      ry + 46,
      colBW - 18,
      21,
      row.highlight === 'amber' || row.highlight === 'dark' ? '800' : '600',
      fontStack,
      bColor
    );
    drawFitCenteredText(
      ctx,
      row.diffText,
      tableX + colLabelW + colAW + colBW + colDiffW / 2,
      ry + 46,
      colDiffW - 14,
      19,
      '700',
      fontStack,
      row.diffColor || '#64748b'
    );

    ry += rowH;
  });
  ctx.restore();

  drawRoundedRectPath(ctx, tableX, tableY, contentW, tableH, 18);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (!anonymousMode) {
    const fy = canvas.height - footerH;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, fy, W, footerH);

    ctx.fillStyle = '#fcd34d';
    ctx.font = `800 22px ${fontStack}`;
    ctx.fillText(
      settings.showroom.salesName || settings.showroom.showroomName || 'JIN MOTOR',
      outerPad,
      fy + 42
    );
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 18px ${fontStack}`;
    ctx.fillText(settings.showroom.showroomName || 'JIN MOTOR', outerPad, fy + 70);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 20px ${fontStack}`;
    ctx.fillText(
      `โทร: ${settings.showroom.salesPhone || settings.showroom.phone || '-'}`,
      W - outerPad,
      fy + 42
    );
    if (settings.showroom.lineId) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `600 18px ${fontStack}`;
      ctx.fillText(`LINE: ${settings.showroom.lineId}`, W - outerPad, fy + 70);
    }
    ctx.textAlign = 'left';
  }

  const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpg' ? 'jpg' : 'png';
  const dataUrl = canvas.toDataURL(mimeType, 0.95);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('ไม่สามารถสร้างรูปเปรียบเทียบได้'));
      },
      mimeType,
      0.95
    );
  });

  const safeBase = `เปรียบเทียบ_${calcA.trim.modelName}_vs_${calcB.trim.modelName}`
    .replace(/\s+/g, '_')
    .replace(/[^\w\u0E00-\u0E7F-]/g, '');

  return {
    dataUrl,
    blob,
    filename: `${safeBase}.${ext}`,
    mimeType,
    width: canvas.width,
    height: canvas.height,
    pageNumber: 1,
    totalPages: 1,
    pageLabel: 'เปรียบเทียบ 2 รุ่น',
  };
}
