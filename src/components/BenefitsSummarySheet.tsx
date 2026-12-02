import React, { useState } from 'react';
import { DEFAULT_QUOTATION_DESIGN } from '../data/defaultCatalog';
import {
  CalculatedQuote,
  DealerSettings,
  QuotationDesignConfig,
  QuoteState,
} from '../types/dealer';
import { formatTHB } from '../utils/finance';

interface BenefitsSummarySheetProps {
  settings: DealerSettings;
  state: QuoteState;
  calc: CalculatedQuote;
  designOverride?: QuotationDesignConfig;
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
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function pickAccentOnSurface(
  accentHex: string,
  surfaceHex: string,
  fallbackTextHex: string
): string {
  if (getContrastRatio(accentHex, surfaceHex) >= 3) return accentHex;
  return hexLuminance(surfaceHex) < 0.35 ? '#fbbf24' : fallbackTextHex;
}

export const BenefitsSummarySheet: React.FC<BenefitsSummarySheetProps> = ({
  settings,
  state,
  calc,
  designOverride,
}) => {
  const [logoError, setLogoError] = useState(false);
  const { showroom } = settings;
  const design: QuotationDesignConfig = {
    ...DEFAULT_QUOTATION_DESIGN,
    ...(settings.quotationDesign || {}),
    ...(designOverride || {}),
  };

  const selectedFreebies = settings.freebiePresets.filter((f) =>
    state.selectedFreebieIds.includes(f.id)
  );
  const isAnonymous = Boolean(state.anonymousMode);

  const baseFs = Math.min(18, Math.max(11, Number(design.fontSizePx) || 14));
  const fsXs = Math.max(10, baseFs - 2);
  const fsSm = Math.max(11, baseFs - 1);
  const fsLg = baseFs + 3;
  const fsXl = baseFs + 6;
  const fsHero = baseFs + 11;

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
  const isBodyDark = hexLuminance(design.backgroundColor) < 0.35;
  const isHeroDark = hexLuminance(design.tableHeaderBgColor) < 0.45;
  const mutedBodyColor = isBodyDark ? 'rgba(241,245,249,0.75)' : '#475569';
  const subtleDividerColor = isBodyDark
    ? 'rgba(255,255,255,0.14)'
    : 'rgba(15,23,42,0.1)';
  const positiveColor = isBodyDark ? '#34d399' : '#047857';

  const logoElement = !isAnonymous ? (
    !logoError && showroom.logoUrl ? (
      <img
        src={showroom.logoUrl}
        alt={showroom.showroomName}
        referrerPolicy="no-referrer"
        onError={() => setLogoError(true)}
        className="h-14 w-14 object-contain rounded-xl border border-slate-200/80 bg-white p-1 shrink-0"
      />
    ) : (
      <div
        className="h-14 w-14 rounded-xl flex items-center justify-center font-extrabold text-sm tracking-tight shrink-0"
        style={{
          backgroundColor: design.tableHeaderBgColor,
          color: heroAccentColor,
        }}
      >
        {(showroom.showroomName || 'CAR').slice(0, 3).toUpperCase()}
      </div>
    )
  ) : null;

  return (
    <div
      style={{
        fontFamily: `'${design.fontFamily}', 'Noto Sans Thai', sans-serif`,
        fontSize: `${baseFs}px`,
        lineHeight: 1.55,
        backgroundColor: design.backgroundColor,
        color: design.textColor,
      }}
      className="print-only-sheet w-full max-w-[780px] mx-auto rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm dark:shadow-2xl"
    >
      {/* Top Primary Bar */}
      <div className="h-1.5" style={{ backgroundColor: design.primaryColor }} />

      {/* Header */}
      <div
        style={{
          backgroundColor: design.headerBgColor,
          color: design.headerTextColor,
          borderColor: subtleDividerColor,
        }}
        className="px-4 py-4 sm:px-7 sm:py-5 border-b"
      >
        {isAnonymous ? (
          <div
            className={
              design.logoPosition === 'center'
                ? 'text-center'
                : design.logoPosition === 'right'
                ? 'sm:text-right'
                : 'text-left'
            }
          >
            <h2 className="font-extrabold tracking-tight" style={{ fontSize: `${fsXl}px` }}>
              ข้อเสนอราคา &amp; ของแถมเบื้องต้น
            </h2>
            <p className="opacity-75 mt-0.5" style={{ fontSize: `${fsXs}px` }}>
              สรุปราคาตัวรถ ส่วนลด และสิทธิประโยชน์ที่ได้รับ
            </p>
          </div>
        ) : design.logoPosition === 'center' ? (
          <div className="flex flex-col items-center text-center gap-2.5">
            {logoElement}
            <div>
              <h2 className="font-extrabold tracking-tight" style={{ fontSize: `${fsXl}px` }}>
                {showroom.showroomName}
              </h2>
              {showroom.branchName && (
                <p className="font-medium opacity-85" style={{ fontSize: `${fsXs}px` }}>
                  {showroom.branchName}
                </p>
              )}
            </div>
            <span
              className="px-3 py-1 rounded-lg font-bold"
              style={{
                backgroundColor: design.primaryColor,
                color: badgeTextColor,
                fontSize: `${fsXs}px`,
              }}
            >
              สรุปราคา &amp; ของแถมเบื้องต้น
            </span>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              {design.logoPosition !== 'right' && logoElement}
              <div>
                <h2 className="font-extrabold tracking-tight" style={{ fontSize: `${fsXl}px` }}>
                  {showroom.showroomName}
                </h2>
                {showroom.branchName && (
                  <p className="font-medium opacity-85" style={{ fontSize: `${fsXs}px` }}>
                    {showroom.branchName}
                  </p>
                )}
                {showroom.address && (
                  <p className="opacity-70 mt-0.5" style={{ fontSize: `${fsXs}px` }}>
                    {showroom.address}
                  </p>
                )}
              </div>
            </div>
            {design.logoPosition === 'right' ? (
              logoElement
            ) : (
              <span
                className="self-start sm:self-center px-3 py-1.5 rounded-lg font-bold shrink-0"
                style={{
                  backgroundColor: design.primaryColor,
                  color: badgeTextColor,
                  fontSize: `${fsXs}px`,
                }}
              >
                สรุปราคา &amp; ของแถมเบื้องต้น
              </span>
            )}
          </div>
        )}
      </div>

      {/* Model Showcase + Prominent Net Car Price */}
      <div
        style={{
          backgroundColor: design.tableHeaderBgColor,
          color: design.tableHeaderTextColor,
          borderColor: subtleDividerColor,
        }}
        className="px-4 py-5 sm:px-7 sm:py-6 border-b space-y-4"
      >
        <div>
          <div
            className="font-bold"
            style={{ fontSize: `${fsXs}px`, color: heroAccentColor }}
          >
            รุ่นรถยนต์ที่นำเสนอ (ข้อเสนอเบื้องต้น)
          </div>
          <div
            className="font-extrabold mt-0.5"
            style={{ fontSize: `${fsHero - 2}px` }}
          >
            {calc.trim.modelName} — {calc.trim.trimName}
          </div>
          <div
            className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 opacity-85"
            style={{ fontSize: `${fsXs}px` }}
          >
            <span className="font-bold">{calc.trim.brand}</span>
            <span aria-hidden="true">·</span>
            <span>ระบบขับเคลื่อน {calc.trim.powertrain}</span>
            <span aria-hidden="true">·</span>
            <span>แพ็กเกจ {calc.trim.packageTitle}</span>
            {state.vehicleColor?.trim() && (
              <>
                <span aria-hidden="true">·</span>
                <span>สี {state.vehicleColor.trim()}</span>
              </>
            )}
          </div>
          {state.customerName.trim() && (
            <div
              className="mt-2 font-bold"
              style={{ fontSize: `${fsSm}px`, color: heroAccentColor }}
            >
              จัดทำสำหรับ คุณ{state.customerName.trim()}
            </div>
          )}
        </div>

        <div
          className="p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          style={{
            backgroundColor: isHeroDark
              ? 'rgba(255,255,255,0.08)'
              : 'rgba(15,23,42,0.04)',
            borderColor: isHeroDark
              ? 'rgba(255,255,255,0.16)'
              : 'rgba(15,23,42,0.14)',
          }}
        >
          <div>
            <div className="opacity-80 font-semibold" style={{ fontSize: `${fsXs}px` }}>
              ราคารถสุทธิหลังหักส่วนลด
            </div>
            {calc.vehicleDiscount > 0 ? (
              <div
                className="font-bold mt-0.5 tabular-nums"
                style={{
                  fontSize: `${fsSm}px`,
                  color: isHeroDark ? '#34d399' : '#047857',
                }}
              >
                รับส่วนลดทันที -{formatTHB(calc.vehicleDiscount)} บาท
              </div>
            ) : (
              <div className="opacity-70 mt-0.5" style={{ fontSize: `${fsXs}px` }}>
                เฉพาะราคาตัวรถและรายการของแถม (ยังไม่รวมเงื่อนไขผ่อนชำระ)
              </div>
            )}
          </div>
          <div
            className="font-extrabold tabular-nums sm:text-right"
            style={{ fontSize: `${fsHero}px`, color: heroAccentColor }}
          >
            {formatTHB(calc.netCarPrice)}{' '}
            <span className="font-semibold opacity-85" style={{ fontSize: `${fsSm}px` }}>
              บาท
            </span>
          </div>
        </div>
      </div>

      {/* Section 1 & Section 2 Stacked Cleanly */}
      <div className="p-4 sm:p-7 space-y-6">
        {/* Section 1: สรุปราคาตัวรถและส่วนลด */}
        <section
          className="p-4 sm:p-5 rounded-xl border"
          style={{
            borderColor: subtleDividerColor,
            backgroundColor: isBodyDark
              ? 'rgba(255,255,255,0.03)'
              : 'rgba(248,250,252,0.85)',
          }}
        >
          <h3
            className="font-bold pb-2.5 border-b flex items-center gap-2"
            style={{
              fontSize: `${fsLg - 1}px`,
              color: design.sectionTitleColor,
              borderColor: subtleDividerColor,
            }}
          >
            <span
              className="w-6 h-6 rounded-md font-extrabold inline-flex items-center justify-center shrink-0"
              style={{
                backgroundColor: design.primaryColor,
                color: badgeTextColor,
                fontSize: `${fsXs}px`,
              }}
            >
              1
            </span>
            สรุปราคาตัวรถและส่วนลด
          </h3>

          <dl className="mt-3.5 space-y-2.5" style={{ fontSize: `${baseFs}px` }}>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="min-w-0 flex-1" style={{ color: mutedBodyColor }}>
                ราคาปกติ
              </dt>
              <dd className="shrink-0 whitespace-nowrap text-right tabular-nums font-medium">
                {formatTHB(calc.normalPrice)} บาท
              </dd>
            </div>
            {calc.baseSpecialPrice !== calc.normalPrice && (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="min-w-0 flex-1" style={{ color: mutedBodyColor }}>
                  ราคาพิเศษแคมเปญ
                </dt>
                <dd className="shrink-0 whitespace-nowrap text-right tabular-nums font-medium">
                  {formatTHB(calc.baseSpecialPrice)} บาท
                </dd>
              </div>
            )}
            {calc.vehicleDiscount > 0 && (
              <div className="flex items-baseline justify-between gap-3">
                <dt
                  className="min-w-0 flex-1 font-semibold"
                  style={{ color: positiveColor }}
                >
                  ส่วนลดราคาตัวรถ
                </dt>
                <dd
                  className="shrink-0 whitespace-nowrap text-right tabular-nums font-bold"
                  style={{ color: positiveColor }}
                >
                  -{formatTHB(calc.vehicleDiscount)} บาท
                </dd>
              </div>
            )}
            <div
              className="flex items-baseline justify-between gap-3 pt-2.5 border-t font-bold"
              style={{ borderColor: subtleDividerColor }}
            >
              <dt className="min-w-0 flex-1">ราคารถสุทธิ</dt>
              <dd className="shrink-0 whitespace-nowrap text-right tabular-nums font-extrabold">
                {formatTHB(calc.netCarPrice)} บาท
              </dd>
            </div>
          </dl>
        </section>

        {/* Section 2: สิทธิประโยชน์ที่ได้รับ & ของแถม */}
        <section
          className="p-4 sm:p-5 rounded-xl border space-y-4"
          style={{
            borderColor: subtleDividerColor,
            backgroundColor: isBodyDark
              ? 'rgba(255,255,255,0.03)'
              : 'rgba(248,250,252,0.85)',
          }}
        >
          <h3
            className="font-bold pb-2.5 border-b flex items-center gap-2"
            style={{
              fontSize: `${fsLg - 1}px`,
              color: design.sectionTitleColor,
              borderColor: subtleDividerColor,
            }}
          >
            <span
              className="w-6 h-6 rounded-md font-extrabold inline-flex items-center justify-center shrink-0"
              style={{
                backgroundColor: design.primaryColor,
                color: badgeTextColor,
                fontSize: `${fsXs}px`,
              }}
            >
              2
            </span>
            สิทธิประโยชน์ที่ได้รับ &amp; รายการของแถม
          </h3>

          {calc.enabledBenefitTexts.length > 0 && (
            <div className="space-y-2">
              <div
                className="font-bold"
                style={{ fontSize: `${fsSm}px`, color: bodyAccentColor }}
              >
                สิทธิประโยชน์ประจำรุ่น ({calc.trim.packageTitle})
              </div>
              <ul className="space-y-2" style={{ fontSize: `${fsSm}px` }}>
                {calc.enabledBenefitTexts.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span
                      className="font-extrabold shrink-0"
                      style={{ color: bodyAccentColor }}
                    >
                      ✓
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(selectedFreebies.length > 0 ||
            state.customFreebieNote.trim() ||
            state.promotionNote.trim()) && (
            <div
              className="p-3.5 sm:p-4 rounded-xl border space-y-2"
              style={{
                backgroundColor: isBodyDark
                  ? 'rgba(16,185,129,0.10)'
                  : 'rgba(16,185,129,0.07)',
                borderColor: isBodyDark
                  ? 'rgba(52,211,153,0.32)'
                  : 'rgba(16,185,129,0.28)',
              }}
            >
              <div
                className="font-extrabold"
                style={{ fontSize: `${fsSm}px`, color: positiveColor }}
              >
                ของแถมและโปรโมชั่นเพิ่มเติมจากโชว์รูม
              </div>
              <div className="space-y-1.5" style={{ fontSize: `${fsSm}px` }}>
                {selectedFreebies.map((freebie) => (
                  <div key={freebie.id} className="flex items-start gap-2">
                    <span className="font-extrabold shrink-0" style={{ color: positiveColor }}>
                      +
                    </span>
                    <span>{freebie.label}</span>
                  </div>
                ))}
                {state.customFreebieNote.trim() && (
                  <div className="flex items-start gap-2">
                    <span className="font-extrabold shrink-0" style={{ color: positiveColor }}>
                      +
                    </span>
                    <span>{state.customFreebieNote.trim()}</span>
                  </div>
                )}
                {state.promotionNote.trim() && (
                  <div className="flex items-start gap-2 font-semibold">
                    <span
                      className="font-extrabold shrink-0"
                      style={{ color: bodyAccentColor }}
                    >
                      ★
                    </span>
                    <span>โปรโมชั่น: {state.promotionNote.trim()}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {calc.enabledBenefitTexts.length === 0 &&
            selectedFreebies.length === 0 &&
            !state.customFreebieNote.trim() &&
            !state.promotionNote.trim() && (
              <p className="text-xs opacity-70">
                ยังไม่ได้เลือกรายการสิทธิประโยชน์หรือของแถม
              </p>
            )}

          {state.quoteNote.trim() && (
            <div
              className="p-3 rounded-lg"
              style={{
                backgroundColor: isBodyDark
                  ? 'rgba(255,255,255,0.05)'
                  : 'rgba(15,23,42,0.04)',
                fontSize: `${fsXs}px`,
                color: mutedBodyColor,
              }}
            >
              <span className="font-semibold" style={{ color: design.textColor }}>
                หมายเหตุเพิ่มเติม:{' '}
              </span>
              {state.quoteNote.trim()}
            </div>
          )}
        </section>
      </div>

      {/* Footer */}
      {!isAnonymous && (
        <div
          style={{
            backgroundColor: design.tableHeaderBgColor,
            color: design.tableHeaderTextColor,
            fontSize: `${fsXs}px`,
          }}
          className="px-4 py-3.5 sm:px-7 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <div>
            <span className="font-bold" style={{ color: heroAccentColor }}>
              {showroom.salesName}
            </span>
            <span className="mx-2 opacity-40">|</span>
            <span>{showroom.showroomName}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
            <span>โทร: {showroom.salesPhone || showroom.phone}</span>
            <span>LINE: {showroom.lineId}</span>
          </div>
        </div>
      )}
    </div>
  );
};
