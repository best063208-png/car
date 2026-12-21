export type BrandId = 'DEEPAL' | 'CHANGAN';

export type TenorMonths = 36 | 48 | 60 | 72 | 84;

export type DownPercentTier = 30 | 25 | 20 | 15 | 10 | 5;

export type RateTableType = 'standard' | 'lumin';

export type VatMode =
  | 'included_with_subsidy_vat'
  | 'included_no_subsidy_vat';

export type WizardStep = 1 | 2 | 3 | 4 | 5 | 'preview';

export type QuotationFontFamily =
  | 'Noto Sans Thai'
  | 'Prompt'
  | 'Sarabun'
  | 'Kanit'
  | 'IBM Plex Sans Thai';

export type LogoPosition = 'left' | 'center' | 'right';

export type QuotationDetailMode = 'compact' | 'standard' | 'full';

export type QuotationFontSizeMode = 'auto' | 'medium' | 'large' | 'xlarge';

export interface QuotationDesignConfig {
  presetId: string;
  primaryColor: string;
  headerBgColor: string;
  headerTextColor: string;
  backgroundColor: string;
  textColor: string;
  tableHeaderBgColor: string;
  tableHeaderTextColor: string;
  sectionTitleColor: string;
  fontFamily: QuotationFontFamily;
  fontSizePx: number;
  fontSizeMode?: QuotationFontSizeMode;
  detailMode?: QuotationDetailMode;
  autoSplitPages?: boolean;
  logoPosition: LogoPosition;
}

export interface SavedQuotationTheme {
  id: string;
  name: string;
  createdAt: string;
  design: QuotationDesignConfig;
}

export interface BenefitCategories {
  insuranceAndAct: string;
  homeCharger: string;
  vehicleWarranty: string;
  batteryWarranty: string;
  lifetimeBatteryWarranty: string;
  roadsideAssistance: string;
  extraItems: string[];
}

export type BenefitSelectionKey = Exclude<keyof BenefitCategories, 'extraItems'>;

export interface VehicleTrim {
  id: string;
  modelId: string;
  brand: BrandId;
  modelName: string;
  trimName: string;
  powertrain: 'BEV' | 'REEV';
  normalPrice: number;
  specialPrice: number;
  defaultVehicleDiscount: number;
  defaultDownSubsidy: number;
  rateTable: RateTableType;
  packageTitle: string;
  benefits: BenefitCategories;
  promoLabel?: string;
  promoStartDate?: string;
  promoEndDate?: string;
  active: boolean;
}

export type RateMatrix = Record<DownPercentTier, Record<TenorMonths, number | null>>;

export interface DeliveryExpenseDefaults {
  registrationFee: number;
  redPlateDeposit: number;
  bookingDeposit: number;
}

export interface ShowroomInfo {
  showroomName: string;
  branchName: string;
  address: string;
  phone: string;
  lineId: string;
  salesName: string;
  salesPhone: string;
  logoUrl: string;
}

export interface FreebieItem {
  id: string;
  label: string;
  defaultChecked: boolean;
}

export interface SpecialInterestDefaultConfig {
  enabled: boolean;
  label: string;
  customBaseRate: number | null;
  mode: 'discount_rate' | 'target_rate';
  discountRate: number;
  targetRate: number | null;
}

export interface SavedSpecialInterestPreset {
  id: string;
  label: string;
  customBaseRate: number | null;
  mode: 'discount_rate' | 'target_rate';
  discountRate: number;
  targetRate: number | null;
  createdAt: string;
}

export interface DealerSettings {
  showroom: ShowroomInfo;
  trims: VehicleTrim[];
  rateMatrices: {
    standard: RateMatrix;
    lumin: RateMatrix;
  };
  earlyPaymentDiscount: number; // default 0.10
  deliveryDefaults: DeliveryExpenseDefaults;
  freebiePresets: FreebieItem[];
  defaultAnonymousMode?: boolean;
  defaultSpecialInterestDiscount?: SpecialInterestDefaultConfig;
  savedSpecialInterestPresets?: SavedSpecialInterestPreset[];
  quotationDesign: QuotationDesignConfig;
  savedDesigns: SavedQuotationTheme[];
  staffMembers?: StaffMember[];
}

export type QuoteStatus =
  | 'new'
  | 'quoted'
  | 'follow_up'
  | 'pending_close'
  | 'closed_won'
  | 'lost';

export type ContactChannel =
  | 'line'
  | 'phone'
  | 'walk_in'
  | 'facebook'
  | 'referral'
  | 'other';

export type StaffRole = 'admin' | 'manager' | 'sales';

export interface StaffMember {
  id: string;
  name: string;
  phone: string;
  lineId: string;
  role: StaffRole;
  active: boolean;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  contactChannel: ContactChannel;
  interestedTrimId?: string;
  interestedModel: string;
  status: QuoteStatus;
  nextFollowUpDate?: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomDeliveryItem {
  id: string;
  category?: 'accessory' | 'other';
  label: string;
  amount: string; // string so empty inputs stay truly blank
}

export interface QuoteState {
  selectedTrimId: string;
  purchaseType?: 'finance' | 'cash';
  vehicleDiscount: number;
  downPaymentSubsidy: number;
  vatMode?: VatMode;
  includeVat: boolean; // VAT 7% on down payment subsidy (กรณีซับดาวน์)
  downMode: 'percent' | 'amount';
  downPercentInput: number;
  downAmountInput: number;
  tenorMonths: TenorMonths;
  payFirstInstallmentOnDelivery: boolean;
  customInterestRate: number | null; // null = auto from table
  registrationFee: number;
  redPlateDeposit: number;
  bookingDeposit: number;
  customDeliveryItems: CustomDeliveryItem[];
  selectedFreebieIds: string[];
  customFreebieNote: string;
  promotionNote: string;
  benefitsOverride: BenefitCategories | null;
  selectedBenefitKeys?: BenefitSelectionKey[];
  disabledExtraBenefitIndices?: number[];
  customerName: string;
  customerPhone: string;
  bookingDetails: string;
  quoteNote: string;
  anonymousMode?: boolean;
  enableSpecialInterestDiscount?: boolean;
  specialInterestLabel?: string;
  specialInterestDiscountMode?: 'discount_rate' | 'target_rate';
  specialInterestDiscountRate?: number;
  specialInterestTargetRate?: number | null;
  customFirstInstallmentAmount?: number | null;
  vehicleColor?: string;
  financeNote?: string;
}

export type FileUploadStatus = 'idle' | 'uploading' | 'uploaded' | 'error';

export interface FinanceAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  file?: File;
  previewUrl: string;
  onlineUrl?: string;
  onlineFilename?: string;
  uploadStatus?: FileUploadStatus;
  uploadProgress?: number;
  uploadError?: string;
}

export interface QuoteSession {
  id: string;
  createdAt: string;
  updatedAt: string;
  currentStep: WizardStep;
  hasVisitedPreview: boolean;
  status?: QuoteStatus;
  contactChannel?: ContactChannel;
  nextFollowUpDate?: string;
  followUpNote?: string;
  customerId?: string;
  state: QuoteState;
}

export interface CalculatedQuote {
  trim: VehicleTrim;
  activeBenefits: BenefitCategories;
  enabledBenefitTexts: string[];
  isCashPurchase: boolean;
  normalPrice: number;
  baseSpecialPrice: number;
  vehicleDiscount: number;
  priceAfterDiscount: number;
  vatMode: VatMode;
  carVatAmount: number;
  priceBeforeVat: number;
  netCarPrice: number;
  downPaymentGross: number;
  downPercentActual: number;
  downPaymentSubsidy: number;
  netDownPayment: number;
  excessSubsidy: number;
  includeVat: boolean;
  subsidyVatAmount: number;
  financeAmount: number;
  tenorMonths: TenorMonths;
  tenorYears: number;
  tierMatched: DownPercentTier | null;
  tableRate: number | null;
  isRateUnavailable: boolean;
  baseInterestRate: number;
  specialDiscountActive: boolean;
  specialDiscountLabel: string;
  specialInterestDiscountApplied: number;
  rateAfterSpecialDiscount: number;
  earlyPaymentDiscountApplied: number;
  effectiveInterestRate: number;
  totalInterest: number;
  totalPayable: number;
  monthlyInstallment: number;
  firstInstallmentDueOnDelivery: number;
  registrationFee: number;
  redPlateDeposit: number;
  bookingDeposit: number;
  customDeliveryItemsParsed: {
    category: 'accessory' | 'other';
    label: string;
    amount: number;
  }[];
  customDeliveryTotal: number;
  rawDeliveryCashDue: number;
  totalDeliveryCashDue: number;
  customerRefundAmount: number;
}

export interface BrochureAsset {
  id: string;
  title: string;
  modelTag: string;
  imageUrl: string;
  highlights: string;
  matchedModelIds: string[];
  isCustom?: boolean;
  mimeType?: string;
  onlineFilename?: string;
  uploadStatus?: FileUploadStatus;
  uploadProgress?: number;
}

export type ComparisonPriceBasis = 'estimate' | 'actual';

export interface PaymentComparisonPlanInput {
  id: string;
  label: string;
  downMode: 'percent' | 'amount';
  downPercent: number;
  downAmount: number;
  tenorMonths: TenorMonths;
  customInterestRate: number | null;
}

export interface CalculatedComparisonPlan {
  input: PaymentComparisonPlanInput;
  calc: CalculatedQuote;
  monthlyDiffFromBase: number;
  totalInterestDiffFromBase: number;
}

export interface SavedPaymentComparison {
  id: string;
  savedAt: string;
  customerName: string;
  customerPhone: string;
  trimId: string;
  modelDisplayName: string;
  netCarPrice: number;
  priceBasis: ComparisonPriceBasis;
  note: string;
  plans: PaymentComparisonPlanInput[];
}

export interface SharedQuotationSnapshot {
  id: string;
  createdAt: string;
  updatedAt: string;
  variant: 'full' | 'summary';
  detailMode: QuotationDetailMode;
  fontSizeMode: QuotationFontSizeMode;
  showroom: ShowroomInfo;
  design: QuotationDesignConfig;
  state: QuoteState;
  calc: CalculatedQuote;
  freebieLabels: string[];
}
