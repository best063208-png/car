import {
  CalculatedQuote,
  DealerSettings,
  QuotationDesignConfig,
  QuotationDetailMode,
  QuotationFontSizeMode,
  QuoteState,
  SharedQuotationSnapshot,
} from '../types/dealer';

export interface CreateSharedQuoteResult {
  id: string;
  shareUrl: string;
  snapshot: SharedQuotationSnapshot;
}

export async function createSharedQuotationLink(params: {
  existingShareId?: string;
  settings: DealerSettings;
  state: QuoteState;
  calc: CalculatedQuote;
  variant: 'full' | 'summary';
  detailMode: QuotationDetailMode;
  fontSizeMode: QuotationFontSizeMode;
  design: QuotationDesignConfig;
}): Promise<CreateSharedQuoteResult> {
  const {
    existingShareId,
    settings,
    state,
    calc,
    variant,
    detailMode,
    fontSizeMode,
    design,
  } = params;

  const freebieLabels = settings.freebiePresets
    .filter((f) => state.selectedFreebieIds.includes(f.id))
    .map((f) => f.label);

  const payload = {
    id: existingShareId,
    variant,
    detailMode,
    fontSizeMode,
    showroom: settings.showroom,
    design,
    state,
    calc,
    freebieLabels,
  };

  const res = await fetch('/api/shared-quotes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'ไม่สามารถสร้างลิงก์ใบเสนอราคาออนไลน์ได้');
  }

  const data = (await res.json()) as {
    id: string;
    sharePath: string;
    item: SharedQuotationSnapshot;
  };

  const origin =
    typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = `${origin}/?quote=${encodeURIComponent(data.id)}`;

  return {
    id: data.id,
    shareUrl,
    snapshot: data.item,
  };
}

export async function fetchSharedQuotation(
  quoteId: string
): Promise<SharedQuotationSnapshot> {
  const res = await fetch(`/api/shared-quotes/${encodeURIComponent(quoteId)}`);
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'ไม่พบใบเสนอราคาออนไลน์ที่ระบุ');
  }
  const data = (await res.json()) as { item: SharedQuotationSnapshot };
  return data.item;
}
