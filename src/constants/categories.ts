import { CategoryId, DigestDay, ExpenseCategoryId, IncomeCategoryId, TransactionType } from '../types';

export interface CategoryMeta {
  id: CategoryId;
  type: TransactionType;
  label: string;
  shortLabel: string;
  color: string;
  textClass: string;
  emoji: string;
}

export const EXPENSE_CATEGORIES: CategoryMeta[] = [
  {
    id: 'groceries',
    type: 'expense',
    label: 'Продукты',
    shortLabel: 'Продукты',
    color: '#22c55e',
    textClass: 'text-emerald-400',
    emoji: '🛒',
  },
  {
    id: 'cafe',
    type: 'expense',
    label: 'Кафе / Доставка',
    shortLabel: 'Кафе',
    color: '#f97316',
    textClass: 'text-orange-400',
    emoji: '🍽',
  },
  {
    id: 'home',
    type: 'expense',
    label: 'Дом / Коммуналка',
    shortLabel: 'Дом / ЖКХ',
    color: '#3b82f6',
    textClass: 'text-blue-400',
    emoji: '🏠',
  },
  {
    id: 'transport',
    type: 'expense',
    label: 'Транспорт / Авто',
    shortLabel: 'Авто',
    color: '#f59e0b',
    textClass: 'text-amber-400',
    emoji: '🚗',
  },
  {
    id: 'health',
    type: 'expense',
    label: 'Здоровье / Аптека',
    shortLabel: 'Здоровье',
    color: '#ef4444',
    textClass: 'text-red-400',
    emoji: '💊',
  },
  {
    id: 'kids',
    type: 'expense',
    label: 'Дети / Учёба',
    shortLabel: 'Дети',
    color: '#ec4899',
    textClass: 'text-pink-400',
    emoji: '👶',
  },
  {
    id: 'clothes',
    type: 'expense',
    label: 'Одежда / Обувь',
    shortLabel: 'Одежда',
    color: '#a855f7',
    textClass: 'text-purple-400',
    emoji: '👕',
  },
  {
    id: 'loans',
    type: 'expense',
    label: 'Кредиты / Рассрочка',
    shortLabel: 'Кредиты',
    color: '#f43f5e',
    textClass: 'text-rose-400',
    emoji: '💳',
  },
  {
    id: 'telecom',
    type: 'expense',
    label: 'Связь / Подписки',
    shortLabel: 'Связь',
    color: '#06b6d4',
    textClass: 'text-cyan-400',
    emoji: '📱',
  },
  {
    id: 'leisure',
    type: 'expense',
    label: 'Отдых / Досуг',
    shortLabel: 'Отдых',
    color: '#8b5cf6',
    textClass: 'text-violet-400',
    emoji: '✨',
  },
  {
    id: 'gifts',
    type: 'expense',
    label: 'Подарки / Помощь',
    shortLabel: 'Подарки',
    color: '#eab308',
    textClass: 'text-yellow-400',
    emoji: '🎁',
  },
  {
    id: 'other_exp',
    type: 'expense',
    label: 'Прочее',
    shortLabel: 'Прочее',
    color: '#94a3b8',
    textClass: 'text-slate-400',
    emoji: '📦',
  },
];

export const INCOME_CATEGORIES: CategoryMeta[] = [
  {
    id: 'salary',
    type: 'income',
    label: 'Зарплата',
    shortLabel: 'Зарплата',
    color: '#10b981',
    textClass: 'text-emerald-400',
    emoji: '💼',
  },
  {
    id: 'bonus',
    type: 'income',
    label: 'Премия / Аванс',
    shortLabel: 'Премия',
    color: '#22c55e',
    textClass: 'text-green-400',
    emoji: '🏆',
  },
  {
    id: 'business',
    type: 'income',
    label: 'Бизнес / Подработка',
    shortLabel: 'Подработка',
    color: '#14b8a6',
    textClass: 'text-teal-400',
    emoji: '📈',
  },
  {
    id: 'cashback',
    type: 'income',
    label: 'Кэшбэк / Проценты',
    shortLabel: 'Кэшбэк',
    color: '#06b6d4',
    textClass: 'text-cyan-400',
    emoji: '💰',
  },
  {
    id: 'gift_inc',
    type: 'income',
    label: 'Подарок / Возврат',
    shortLabel: 'Возврат',
    color: '#84cc16',
    textClass: 'text-lime-400',
    emoji: '🎁',
  },
  {
    id: 'other_inc',
    type: 'income',
    label: 'Прочий доход',
    shortLabel: 'Прочее',
    color: '#38bdf8',
    textClass: 'text-sky-400',
    emoji: '💵',
  },
];

export const ALL_CATEGORIES: CategoryMeta[] = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = ALL_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryId, CategoryMeta>
);

export const DEFAULT_EXPENSE_CATEGORY: ExpenseCategoryId = 'groceries';
export const DEFAULT_INCOME_CATEGORY: IncomeCategoryId = 'salary';

export const MEMBER_COLOR_PRESETS = [
  '#38bdf8', // sky
  '#f472b6', // pink
  '#34d399', // emerald
  '#a78bfa', // violet
  '#fbbf24', // amber
  '#fb7185', // rose
];

export const DIGEST_DAY_OPTIONS: { value: DigestDay; label: string }[] = [
  { value: 'FRIDAY', label: 'Пятница' },
  { value: 'SATURDAY', label: 'Суббота' },
  { value: 'SUNDAY', label: 'Воскресенье' },
  { value: 'MONDAY', label: 'Понедельник' },
];
