import { VehicleGalleryPhoto } from '../data/vehicleGallery';

export interface BuildCollageParams {
  modelName: string;
  photos: VehicleGalleryPhoto[];
  showroomName?: string;
  salesName?: string;
  salesPhone?: string;
  anonymousMode?: boolean;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) return;

  const targetRatio = dw / dh;
  const sourceRatio = sw / sh;

  let sx = 0;
  let sy = 0;
  let sWidth = sw;
  let sHeight = sh;

  if (sourceRatio > targetRatio) {
    sWidth = sh * targetRatio;
    sx = (sw - sWidth) / 2;
  } else {
    sHeight = sw / targetRatio;
    sy = (sh - sHeight) / 2;
  }

  ctx.drawImage(img, sx, sy, sWidth, sHeight, dx, dy, dw, dh);
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 0 && ctx.measureText(`${truncated}...`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}...`;
}

export async function buildVehicleGalleryCollageDataUrl(
  params: BuildCollageParams
): Promise<{ dataUrl: string; blob: Blob; filename: string }> {
  const {
    modelName,
    photos,
    showroomName = 'JIN MOTOR',
    salesName = '',
    salesPhone = '',
    anonymousMode = false,
  } = params;

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const loadedImages = await Promise.all(
    photos.map((p) => loadImageElement(p.imageUrl))
  );

  const count = photos.length;
  const cols = count <= 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4;
  const rows = Math.max(1, Math.ceil(count / cols));

  const canvasWidth = 1600;
  const paddingX = 48;
  const gap = 24;
  const headerHeight = 148;
  const footerHeight = 76;

  const gridWidth = canvasWidth - paddingX * 2;
  const cellWidth = (gridWidth - gap * (cols - 1)) / cols;
  const imgHeight = Math.round(cellWidth * 0.72);
  const labelHeight = 64;
  const cellHeight = imgHeight + labelHeight;

  const canvasHeight =
    headerHeight + paddingX * 0.6 + rows * cellHeight + (rows - 1) * gap + footerHeight;

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = Math.round(canvasHeight);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถสร้าง Canvas สำหรับรวมรูปภาพได้');
  }

  // Canvas background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Header Midnight Navy Banner
  const headerGrad = ctx.createLinearGradient(0, 0, canvasWidth, headerHeight);
  headerGrad.addColorStop(0, '#070D1F');
  headerGrad.addColorStop(1, '#162652');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, canvasWidth, headerHeight);

  // Gold/Copper top accent bar
  const goldGrad = ctx.createLinearGradient(0, 0, canvasWidth, 0);
  goldGrad.addColorStop(0, '#D97706');
  goldGrad.addColorStop(0.5, '#FCD34D');
  goldGrad.addColorStop(1, '#B45309');
  ctx.fillStyle = goldGrad;
  ctx.fillRect(0, 0, canvasWidth, 8);

  const fontFamily = '"Noto Sans Thai", "Inter", system-ui, sans-serif';

  // Header Subtitle
  ctx.fillStyle = '#FCD34D';
  ctx.font = `700 22px ${fontFamily}`;
  ctx.fillText('สีรถยนต์และภาพประกอบ (VEHICLE GALLERY)', paddingX, 50);

  // Header Main Model Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 38px ${fontFamily}`;
  ctx.fillText(truncateText(ctx, modelName, canvasWidth - paddingX * 2 - 260), paddingX, 98);

  // Header Color Summary
  const uniqueColors = Array.from(new Set(photos.map((p) => p.colorName)));
  const colorSummary =
    uniqueColors.length > 0
      ? `${uniqueColors.slice(0, 3).join(' · ')}${
          uniqueColors.length > 3 ? ` และอีก ${uniqueColors.length - 3} สี` : ''
        }`
      : '';
  ctx.fillStyle = '#CBD5E1';
  ctx.font = `500 20px ${fontFamily}`;
  ctx.fillText(
    truncateText(ctx, colorSummary, canvasWidth - paddingX * 2 - 260),
    paddingX,
    130
  );

  // Right-side photo count badge
  const badgeText = `รวม ${count} ภาพ`;
  ctx.font = `800 24px ${fontFamily}`;
  const badgeWidth = Math.max(170, ctx.measureText(badgeText).width + 48);
  const badgeX = canvasWidth - paddingX - badgeWidth;
  const badgeY = 46;
  drawRoundedRectPath(ctx, badgeX, badgeY, badgeWidth, 56, 14);
  ctx.fillStyle = goldGrad;
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, badgeX + badgeWidth / 2, badgeY + 37);
  ctx.textAlign = 'left';

  // Draw Grid Cards
  const gridStartY = headerHeight + 28;
  for (let i = 0; i < count; i++) {
    const photo = photos[i];
    const img = loadedImages[i];
    const colIdx = i % cols;
    const rowIdx = Math.floor(i / cols);

    const x = paddingX + colIdx * (cellWidth + gap);
    const y = gridStartY + rowIdx * (cellHeight + gap);

    // Card background + border
    drawRoundedRectPath(ctx, x, y, cellWidth, cellHeight, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    // Clip top image slot
    ctx.save();
    drawRoundedRectPath(ctx, x, y, cellWidth, imgHeight + 12, 16);
    ctx.clip();
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(x, y, cellWidth, imgHeight);

    if (img) {
      drawCoverImage(ctx, img, x, y, cellWidth, imgHeight);
    }
    ctx.restore();

    // Index number badge top-left
    drawRoundedRectPath(ctx, x + 12, y + 12, 38, 30, 8);
    ctx.fillStyle = 'rgba(7, 13, 31, 0.82)';
    ctx.fill();
    ctx.fillStyle = '#FCD34D';
    ctx.font = `800 17px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), x + 31, y + 33);
    ctx.textAlign = 'left';

    // Label area background (cover rounded clip bottom)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 2, y + imgHeight, cellWidth - 4, labelHeight - 14);

    // Color Name & Angle Label
    const scopeLabel = photo.scope === 'interior' ? 'ภายใน' : 'ภายนอก';
    ctx.fillStyle = '#B45309';
    ctx.font = `700 16px ${fontFamily}`;
    ctx.fillText(
      truncateText(ctx, `${scopeLabel} · ${photo.colorName}`, cellWidth - 28),
      x + 14,
      y + imgHeight + 25
    );

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 19px ${fontFamily}`;
    ctx.fillText(
      truncateText(ctx, photo.angleLabel, cellWidth - 28),
      x + 14,
      y + imgHeight + 51
    );
  }

  // Footer Bar
  const footerY = canvas.height - footerHeight + 12;
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(paddingX, footerY);
  ctx.lineTo(canvasWidth - paddingX, footerY);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = `600 18px ${fontFamily}`;
  ctx.fillText(
    'สนใจเข้าชมรถจริงหรือนัดทดลองขับ แจ้งวันและเวลาที่สะดวกได้เลย',
    paddingX,
    footerY + 38
  );

  if (!anonymousMode && showroomName) {
    const contactText = `${showroomName}${salesName ? ` (${salesName})` : ''}${
      salesPhone ? ` · โทร ${salesPhone}` : ''
    }`;
    ctx.fillStyle = '#0F172A';
    ctx.font = `800 18px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(
      truncateText(ctx, contactText, 640),
      canvasWidth - paddingX,
      footerY + 38
    );
    ctx.textAlign = 'left';
  }

  const dataUrl = canvas.toDataURL('image/png', 0.95);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('ไม่สามารถแปลงภาพเป็นไฟล์ PNG ได้'));
      },
      'image/png',
      0.95
    );
  });

  const safeModel = modelName
    .replace(/\s+/g, '_')
    .replace(/[^\w\u0E00-\u0E7F-]/g, '');
  const filename = `รวมภาพ_${safeModel}_${count}รูป.png`;

  return { dataUrl, blob, filename };
}
