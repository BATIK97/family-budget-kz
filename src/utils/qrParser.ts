export interface ParsedReceiptQR {
  amount: number | null;
  date: string | null; // YYYY-MM-DD
  receiptUrl: string;
  ofdHost: string;
}

/**
 * Парсит QR-код фискального чека Республики Казахстан (ОФД: oofd.kz, kofd.kz,
 * ofd1.kz, transtelecom.kz, jusan, kaspi и др.) или стандартную строку t=...&s=...
 */
export function parseKazakhstanReceiptQR(raw: string): ParsedReceiptQR | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  let queryString = '';
  let ofdHost = '';
  let receiptUrl = '';

  if (/^https?:\/\//i.test(trimmed)) {
    receiptUrl = trimmed;
    try {
      const u = new URL(trimmed);
      ofdHost = u.hostname.replace(/^www\./, '');
      queryString = u.search.startsWith('?') ? u.search.slice(1) : u.search;
    } catch {
      const idx = trimmed.indexOf('?');
      if (idx !== -1) queryString = trimmed.slice(idx + 1);
    }
  } else if (trimmed.includes('=') && (trimmed.includes('s=') || trimmed.includes('t='))) {
    queryString = trimmed;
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
    params.get('fnDate') ||
    params.get('date') ||
    '';

  let amount: number | null = null;
  if (rawSum) {
    const parsed = parseFloat(rawSum.replace(',', '.').replace(/[^\d.]/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) {
      amount = Math.round(parsed * 100) / 100;
    }
  }

  let date: string | null = null;
  if (rawDate) {
    // Форматы: 20261229T143025, 20261229143025, 2026-12-29T14:30:25
    const compact = rawDate.match(/^(\d{4})(\d{2})(\d{2})/);
    const dashed = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (compact) {
      date = `${compact[1]}-${compact[2]}-${compact[3]}`;
    } else if (dashed) {
      date = `${dashed[1]}-${dashed[2]}-${dashed[3]}`;
    }
  }

  if (amount === null && !receiptUrl) {
    return null;
  }

  return {
    amount,
    date,
    receiptUrl,
    ofdHost,
  };
}
