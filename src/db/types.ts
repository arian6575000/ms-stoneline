// MS StoneLine domain types. Money is whole rupees (REAL in SQLite, rounded on write); quantities may be fractional (sq ft).

export const PRODUCT_TYPES = ['material', 'service'] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const UNITS = ['sqft', 'sqm', 'box', 'pcs', 'slab', 'rft', 'bag', 'job'] as const;
export type Unit = (typeof UNITS)[number];
export const UNIT_LABEL: Record<string, string> = { sqft: 'sq ft', sqm: 'sq m', box: 'box', pcs: 'pcs', slab: 'slab', rft: 'rft', bag: 'bag', job: 'job' };

export const MATERIAL_CATEGORIES = ['Marble', 'Granite', 'Tile', 'Onyx', 'Adhesive', 'Other'] as const;
export const SERVICE_CATEGORIES = ['Installation', 'Polishing', 'Cutting', 'Transport', 'Other'] as const;

export const SITE_STATUSES = ['planned', 'active', 'on_hold', 'completed'] as const;
export type SiteStatus = (typeof SITE_STATUSES)[number];
export const WORK_TYPES = ['Flooring', 'Kitchen top', 'Bathroom', 'Staircase', 'Wall cladding', 'Exterior', 'Other'] as const;
export const DEFAULT_STAGES = ['Measurement', 'Material delivery', 'Fitting', 'Polishing', 'Handover'] as const;

export const DOC_STATUS = ['unpaid', 'partial', 'paid'] as const;
export type BillStatus = (typeof DOC_STATUS)[number];

export const QUOTE_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'contract', 'completed', 'converted'] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export const PAY_METHODS = ['cash', 'bank', 'jazzcash', 'easypaisa', 'card', 'cheque'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

export const EXPENSE_CATEGORIES = ['Transport', 'Labour', 'Fuel', 'Rent', 'Utilities', 'Tools', 'Repair', 'Food', 'Other'] as const;

export const EMPLOYEE_PAY_TYPES = ['daily', 'monthly'] as const;
export type EmployeePayType = (typeof EMPLOYEE_PAY_TYPES)[number];
export const ATTENDANCE = ['present', 'half', 'absent'] as const;
export type AttendanceStatus = (typeof ATTENDANCE)[number];
export const EMP_PAY_KINDS = ['salary', 'advance', 'earning'] as const;
export type EmpPayKind = (typeof EMP_PAY_KINDS)[number];

export interface Customer { id: number; name: string; phone: string; city: string; address: string; notes: string; createdAt: number; updatedAt: number }
export interface CustomerWithBalance extends Customer { billed: number; paid: number; balance: number }

export interface Site {
  id: number; customerId: number | null; name: string; address: string; workType: string; areaSqft: number; status: SiteStatus;
  startDate: string; endDate: string; budget: number; notes: string; createdAt: number; updatedAt: number;
}
export interface SiteTask { id: number; siteId: number; title: string; done: boolean; doneAt: number | null; sort: number }

export interface Product {
  id: number; name: string; type: ProductType; category: string; unit: Unit; price: number; cost: number; stock: number; lowStock: number;
  barcode: string; size: string; notes: string; createdAt: number; updatedAt: number;
}

export interface Bill {
  id: number; number: string; customerId: number | null; siteId: number | null; date: number; dueDate: string; subtotal: number; discount: number;
  taxRate: number; tax: number; total: number; paid: number; status: BillStatus; notes: string; createdAt: number;
}
/** One measured area: length × width in feet. */
export interface CalcRow { label: string; l: number; w: number }
/** Measurement sheet behind a quantity (areas to cover, deductions, wastage %). Shown on bills and quotations. */
export interface CalcDetails { areas: CalcRow[]; deducts: CalcRow[]; waste: number }
export interface BillItem { id: number; billId: number; productId: number | null; name: string; unit: string; qty: number; price: number; cost: number; discount: number; total: number; calc: CalcDetails | null }
export interface Payment { id: number; billId: number | null; customerId: number | null; amount: number; method: PayMethod; date: number; note: string; createdAt: number }

export interface Quotation {
  id: number; number: string; customerId: number | null; siteId: number | null; date: number; validUntil: string; subtotal: number; discount: number;
  taxRate: number; tax: number; total: number; status: QuoteStatus; notes: string; terms: string; billId: number | null; createdAt: number;
}
export interface QuoteItem { id: number; quotationId: number; productId: number | null; name: string; unit: string; qty: number; price: number; cost: number; discount: number; total: number; calc: CalcDetails | null }

/** Editable line used by the bill / quotation editor and repo create functions. */
export interface LineInput { productId: number | null; name: string; unit: string; qty: number; price: number; cost: number; discount?: number; calc?: CalcDetails | null }

export interface Supplier { id: number; name: string; phone: string; city: string; address: string; notes: string; createdAt: number }
export interface SupplierWithBalance extends Supplier { purchased: number; paid: number; balance: number }
export interface Purchase { id: number; supplierId: number; date: number; total: number; paid: number; discount: number; tax: number; notes: string; createdAt: number }
export interface PurchaseItem { id: number; purchaseId: number; productId: number | null; name: string; qty: number; cost: number; total: number }
export interface SupplierPayment { id: number; supplierId: number; purchaseId: number | null; amount: number; method: PayMethod; date: number; note: string }

export interface Employee { id: number; name: string; phone: string; role: string; payType: EmployeePayType; rate: number; active: boolean; createdAt: number }
export interface EmployeeSummary extends Employee { earned: number; paid: number; balance: number }
export interface AttendanceRow { id: number; employeeId: number; date: string; status: AttendanceStatus; siteId: number | null }
export interface EmployeePayment { id: number; employeeId: number; kind: EmpPayKind; amount: number; date: number; note: string }

export interface Expense { id: number; category: string; amount: number; date: number; payee: string; note: string; siteId: number | null; createdAt: number }
export interface Attachment { id: number; siteId: number | null; customerId: number | null; kind: string; name: string; file: string; mime: string; size: number; createdAt: number }
export interface StockLog { id: number; productId: number; change: number; reason: string; ref: string; at: number }

export interface Settings {
  businessName: string; ownerName: string; phone: string; address: string; currency: string; countryCode: string;
  theme: 'light' | 'dark' | 'system'; haptics: boolean; notifyEnabled: boolean; reminderHour: number; onboarded: boolean; lastBackupAt: number;
  defaultTaxRate: number; defaultDueDays: number; wastagePct: number; invoiceFooter: string; billSeq: number; quoteSeq: number;
  website: string; contractTerms: string; receiptWidth: 58 | 80;
}

export const DEFAULT_SETTINGS: Settings = {
  businessName: 'My Stone Business', ownerName: '', phone: '', address: '', currency: 'Rs', countryCode: '92',
  theme: 'system', haptics: true, notifyEnabled: false, reminderHour: 9, onboarded: false, lastBackupAt: 0,
  defaultTaxRate: 0, defaultDueDays: 15, wastagePct: 10, invoiceFooter: 'Thank you for your business.', billSeq: 0, quoteSeq: 0,
  website: '', receiptWidth: 80,
  contractTerms: '1. Rates are as per this agreement; extra work is charged separately.\n2. Material is billed on measured area including agreed wastage.\n3. Advance payment is non-refundable once material is cut.\n4. Balance is due on completion of the work.',
};
