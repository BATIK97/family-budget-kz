export type TransactionType = 'expense' | 'income';

export type ExpenseCategoryId =
  | 'groceries'
  | 'cafe'
  | 'home'
  | 'transport'
  | 'health'
  | 'kids'
  | 'clothes'
  | 'loans'
  | 'telecom'
  | 'leisure'
  | 'gifts'
  | 'other_exp';

export type IncomeCategoryId =
  | 'salary'
  | 'bonus'
  | 'business'
  | 'cashback'
  | 'gift_inc'
  | 'other_inc';

export type CategoryId = ExpenseCategoryId | IncomeCategoryId;

export type MemberId = 'member1' | 'member2';
export type MemberRole = 'admin' | 'member';
export type DigestDay = 'FRIDAY' | 'SATURDAY' | 'SUNDAY' | 'MONDAY';

export interface FamilyMember {
  id: MemberId;
  name: string;
  role: MemberRole;
  phone: string; // normalized digits, e.g. 77001234567
  color: string;
  hasPin: boolean;
  accessToken?: string; // возвращается админу (для WhatsApp-приглашений) и себе
  callmebotKey: string;
  whatsappDigest: boolean;
  active: boolean;
}

export interface ReceiptItem {
  name: string;
  quantity: number;
  price: number;
  sum: number;
  barcode?: string;
}

export interface FetchedReceiptDetails {
  available: boolean;
  provider?: string;
  merchantName?: string;
  date?: string; // YYYY-MM-DD
  totalSum?: number;
  items: ReceiptItem[];
  reason?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  category: CategoryId;
  amount: number; // KZT
  memberId: MemberId;
  title: string;
  vendor: string;
  comment: string;
  receiptUrl: string;
  receiptFileUrl?: string;
  receiptItemsCount?: number;
  createdBy: MemberId;
  createdAt: string;
}

export interface AppSettings {
  familyName: string;
  currency: string;
  currencySymbol: string;
  timezone: string;
  digestEnabled: boolean;
  digestDay: DigestDay;
  digestHour: number; // 0..23 (UTC+5)
  webAppUrl: string;
}

export interface AppState {
  currentMemberId: MemberId;
  members: FamilyMember[];
  transactions: Transaction[];
  settings: AppSettings;
  serverTime?: string;
}

export type TabId = 'dashboard' | 'history' | 'analytics' | 'family';
export type PeriodFilter = 'month' | 'year' | 'all';
export type MemberFilter = 'all' | MemberId;
