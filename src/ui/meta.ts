// Visual vocabulary for domain values: one icon + one colour per status / category.
import type { Colors } from '../lib/theme';
import type { AttendanceStatus, BillStatus, QuoteStatus, SiteStatus } from '../db/types';
import type { IconName } from './kit';

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'primary' | 'accent' | 'secondary';

export const BILL_STATUS_META: Record<BillStatus, { label: string; tone: Tone; icon: IconName }> = {
  unpaid: { label: 'Unpaid', tone: 'danger', icon: 'alert-circle' },
  partial: { label: 'Partial', tone: 'warning', icon: 'time' },
  paid: { label: 'Paid', tone: 'success', icon: 'checkmark-circle' },
};

export const QUOTE_STATUS_META: Record<QuoteStatus, { label: string; tone: Tone; icon: IconName }> = {
  draft: { label: 'Draft', tone: 'neutral', icon: 'create' },
  sent: { label: 'Sent', tone: 'accent', icon: 'paper-plane' },
  accepted: { label: 'Accepted', tone: 'success', icon: 'checkmark-circle' },
  rejected: { label: 'Rejected', tone: 'danger', icon: 'close-circle' },
  contract: { label: 'Contract', tone: 'secondary', icon: 'ribbon' },
  completed: { label: 'Completed', tone: 'success', icon: 'checkmark-done' },
  converted: { label: 'Billed', tone: 'primary', icon: 'receipt' },
};

export const SITE_STATUS_META: Record<SiteStatus, { label: string; tone: Tone; icon: IconName; color: (c: Colors) => string }> = {
  planned: { label: 'Planned', tone: 'neutral', icon: 'calendar', color: (c) => c.textFaint },
  active: { label: 'In progress', tone: 'accent', icon: 'hammer', color: (c) => c.accent },
  on_hold: { label: 'On hold', tone: 'warning', icon: 'pause-circle', color: (c) => c.warning },
  completed: { label: 'Completed', tone: 'success', icon: 'checkmark-circle', color: (c) => c.success },
};

export const ATTENDANCE_META: Record<AttendanceStatus, { label: string; short: string; tone: Tone; color: (c: Colors) => string }> = {
  present: { label: 'Present', short: 'P', tone: 'success', color: (c) => c.success },
  half: { label: 'Half day', short: 'H', tone: 'warning', color: (c) => c.warning },
  absent: { label: 'Absent', short: 'A', tone: 'danger', color: (c) => c.danger },
};

export const METHOD_LABEL: Record<string, string> = { cash: 'Cash', bank: 'Bank', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', card: 'Card', cheque: 'Cheque' };

export const CATEGORY_ICON: Record<string, IconName> = {
  Marble: 'diamond', Granite: 'cube', Tile: 'grid', Onyx: 'sparkles', Adhesive: 'color-fill', Installation: 'hammer', Polishing: 'sparkles', Cutting: 'cut', Transport: 'car',
};
