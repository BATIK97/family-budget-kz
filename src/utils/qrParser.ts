import { ReceiptItem } from '../types';
import { formatDateRu, formatTenge } from './format';

export interface ParsedReceiptQR {
  amount: number | null;
  date: string | null; // YYYY-MM-DD
  time: string | null; // HH:MM
  fiscalId: string;
  receiptUrl: string;
  ofdHost: string;
}

function parseDateValue(rawDate: string): { date: string | null; time: string | null } {
  const s = (rawDate || '').trim();
  if (!s) return { date: null, time: null };

  // 1) YYYYMMDDTHHMMSS или YYYYMMDDHHMMSS или YYYYMMDD
  const compact = s.match(/^(\d{4})(\d{2})(\d{2})(?:[T\s_-]?(\d{2})(\d{2}))?/);
  if (compact) {
    const y = Number(compact[1]);
    const m = Number(compact[2]);
    const d = Number(compact[3]);
    if (y >= 2015 && y <= 2099 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const time = compact[4] && compact[5] ? `${compact[4]}:${compact[5]}` : null;
      return { date: `${compact[1]}-${compact[2]}-${compact[3]}`, time };
    }
  }

  // 2) YYYY-MM-DD[T HH:MM]
  const dashed = s.match(/^(\d{4})[-./](\d{2})[-./](\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
  if (dashed) {
    const time = dashed[4] && dashed[5] ? `${dashed[4]}:${dashed[5]}` : null;
    return { date: `${dashed[1]}-${dashed[2]}-${dashed[3]}`, time };
  }

  // 3) DD.MM.YYYY [HH:MM]
  const ruDot = s.match(/^(\d{2})[-./](\d{2})[-./](\d{4})(?:[T\s](\d{2}):(\d{2}))?/);
  if (ruDot) {
    const time = ruDot[4] && ruDot[5] ? `${ruDot[4]}:${ruDot[5]}` : null;
    return { date: `${ruDot[3]}-${ruDot[2]}-${ruDot[1]}`, time };
  }

  return { date: null, time: null };
}

/**
 * Парсит QR-код фискального чека Республики Казахстан (ОФД: oofd.kz, kofd.kz,
 * ofd1.kz, transtelecom.kz, wofd.kz, jusan, kaspi и др.) — с протоколом или без,
 * а также сырую строку параметров t=...&s=...
 */
export function parseKazakhstanReceiptQR(raw: string): ParsedReceiptQR | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  let queryString = '';
  let ofdHost = '';
  let receiptUrl = '';

  const looksLikeHostUrl =
    /^https?:\/\//i.test(trimmed) ||
    /^[a-z0-9.-]*(oofd|kofd|ofd1|wofd|transtelecom|ofd)\.[a-z]{2,}/i.test(trimmed);

  if (looksLikeHostUrl) {
    receiptUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const u = new URL(receiptUrl);
      ofdHost = u.hostname.replace(/^www\./, '');
      queryString = u.search.startsWith('?') ? u.search.slice(1) : u.search;
    } catch {
      const idx = receiptUrl.indexOf('?');
      if (idx !== -1) queryString = receiptUrl.slice(idx + 1);
    }
  } else if (trimmed.includes('=') && /[stfd]=/i.test(trimmed)) {
    queryString = trimmed.replace(/^\?/, '');
  } else {
    return null;
  }

  const params = new URLSearchParams(queryString);
  const rawSum =
    params.get('s') ||
    params.get('sum') ||
    params.get('S') ||
    params.get('total') ||
    '';
  const rawDate =
    params.get('t') ||
    params.get('T') ||
    params.get('dt') ||
    params.get('d') ||
    params.get('fnDate') ||
    params.get('date') ||
    '';
  const fiscalId = (params.get('i') || params.get('fp') || '').trim();

  let amount: number | null = null;
  if (rawSum) {
    const parsed = parseFloat(rawSum.replace(',', '.').replace(/[^\d.]/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) {
      amount = Math.round(parsed * 100) / 100;
    }
  }

  const { date, time } = parseDateValue(rawDate);

  if (amount === null && !date && !receiptUrl) {
    return null;
  }

  return {
    amount,
    date,
    time,
    fiscalId,
    receiptUrl,
    ofdHost,
  };
}

export function buildReceiptTextContent(params: {
  familyName: string;
  date: string;
  vendor: string;
  title: string;
  memberName: string;
  categoryLabel: string;
  totalAmount: number;
  receiptUrl: string;
  items: ReceiptItem[];
}): string {
  const lines = [
    '==========================================',
    `ЧЕК ПОКУПКИ — ${params.familyName || 'Семейный бюджет'}`,
    '==========================================',
    `Дата:       ${formatDateRu(params.date)} (${params.date})`,
    `Магазин:    ${params.vendor || params.title || 'Не указан'}`,
    `Участник:   ${params.memberName || '—'}`,
    `Категория:  ${params.categoryLabel || '—'}`,
    `Итого:      ${formatTenge(params.totalAmount)}`,
  ];

  if (params.receiptUrl) {
    lines.push(`Чек ОФД:    ${params.receiptUrl}`);
  }

  lines.push(
    '------------------------------------------',
    `ПЕРЕЧЕНЬ ПОКУПОК (${params.items.length} поз.):`,
    '------------------------------------------'
  );

  let itemsTotal = 0;
  params.items.forEach((item, idx) => {
    itemsTotal += item.sum || 0;
    const qtyStr = Number.isInteger(item.quantity)
      ? String(item.quantity)
      : String(item.quantity).replace('.', ',');
    lines.push(`${idx + 1}. ${item.name}`);
    lines.push(
      `   ${qtyStr} × ${formatTenge(item.price)} = ${formatTenge(item.sum)}${
        item.barcode ? `  [${item.barcode}]` : ''
      }`
    );
  });

  lines.push(
    '------------------------------------------',
    `ИТОГО ПО ПОЗИЦИЯМ: ${formatTenge(itemsTotal || params.totalAmount)}`,
    '=========================================='
  );

  return lines.join('\r\n');
}

export function downloadReceiptTextFile(params: {
  familyName: string;
  date: string;
  vendor: string;
  title: string;
  memberName: string;
  categoryLabel: string;
  totalAmount: number;
  receiptUrl: string;
  items: ReceiptItem[];
}) {
  const content = '\uFEFF' + buildReceiptTextContent(params);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeVendor = (params.vendor || params.title || 'check')
    .replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28) || 'check';
  const sumInt = Math.round(params.totalAmount || 0);
  link.href = url;
  link.download = `Check_${params.date || 'receipt'}_${safeVendor}_${sumInt}KZT.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
