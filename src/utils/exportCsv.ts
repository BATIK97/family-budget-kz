import { CATEGORY_MAP } from '../constants/categories';
import { FamilyMember, Transaction } from '../types';
import { getTodayISO } from './format';

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (/[";,\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Экспорт операций в CSV (разделитель `;` + UTF-8 BOM — корректно открывается в Excel на Windows/iOS)
 */
export function exportTransactionsToCsv(
  transactions: Transaction[],
  members: FamilyMember[],
  familyName = 'FamilyBudget'
) {
  const memberMap = new Map(members.map((m) => [m.id, m.name]));

  const headers = [
    'Дата',
    'Тип',
    'Участник',
    'Категория',
    'Сумма (₸)',
    'Название',
    'Магазин / Источник',
    'Комментарий',
    'Чек ОФД',
  ];

  const rows = transactions.map((t) => [
    t.date,
    t.type === 'income' ? 'Доход' : 'Расход',
    memberMap.get(t.memberId) || t.memberId,
    CATEGORY_MAP[t.category]?.label || t.category,
    t.type === 'income' ? t.amount : -t.amount,
    t.title,
    t.vendor,
    t.comment,
    t.receiptUrl,
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(';')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = familyName.replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_').slice(0, 24) || 'FamilyBudget';
  link.href = url;
  link.download = `Budget_${safeName}_${getTodayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
