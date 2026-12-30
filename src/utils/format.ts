import { CATEGORY_MAP } from '../constants/categories';
import { FamilyMember, MemberFilter, PeriodFilter, Transaction } from '../types';

export function formatTenge(amount: number, showSign = false): string {
  const rounded = Math.round(amount || 0);
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  const sign = rounded < 0 ? '−' : showSign && rounded > 0 ? '+' : '';
  return `${sign}${formatted}\u00A0₸`;
}

export function formatCompactTenge(amount: number): string {
  const abs = Math.abs(amount || 0);
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${val}М`;
  }
  if (abs >= 1000) {
    return `${Math.round(abs / 1000)}к`;
  }
  return String(Math.round(abs));
}

export function getTodayISO(): string {
  // Казахстан: единый часовой пояс UTC+5
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const kz = new Date(utcMs + 5 * 3600000);
  const y = kz.getFullYear();
  const m = String(kz.getMonth() + 1).padStart(2, '0');
  const d = String(kz.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthYM(): string {
  return getTodayISO().slice(0, 7);
}

export function shiftMonthYM(ym: string, deltaMonths: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr) || 2026;
  const m = Number(mStr) || 1;
  const d = new Date(y, m - 1 + deltaMonths, 1, 12, 0, 0);
  const ny = d.getFullYear();
  const nm = String(d.getMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

export function formatDateRu(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = [
    'янв',
    'фев',
    'мар',
    'апр',
    'май',
    'июн',
    'июл',
    'авг',
    'сен',
    'окт',
    'ноя',
    'дек',
  ];
  const mIdx = Number(parts[1]) - 1;
  return `${Number(parts[2])} ${months[mIdx] || parts[1]} ${parts[0]}`;
}

export function formatDateShort(isoDate: string): string {
  const parts = (isoDate || '').split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}`;
}

export function formatMonthTitle(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-');
  const months = [
    'Январь',
    'Февраль',
    'Март',
    'Апрель',
    'Май',
    'Июнь',
    'Июль',
    'Август',
    'Сентябрь',
    'Октябрь',
    'Ноябрь',
    'Декабрь',
  ];
  const mIdx = Number(m) - 1;
  return `${months[mIdx] || m} ${y}`;
}

export function formatShortMonth(yyyyMm: string): string {
  const [, m] = yyyyMm.split('-');
  const months = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
  return months[Number(m) - 1] || m;
}

export function filterTransactions(
  transactions: Transaction[],
  period: PeriodFilter,
  selectedMonthYM: string,
  memberFilter: MemberFilter
): Transaction[] {
  const today = getTodayISO();
  const yearPrefix = selectedMonthYM.slice(0, 4) || today.slice(0, 4);

  return transactions.filter((t) => {
    if (memberFilter !== 'all' && t.memberId !== memberFilter) return false;
    if (period === 'month') return t.date.startsWith(selectedMonthYM);
    if (period === 'year') return t.date.startsWith(yearPrefix);
    return true;
  });
}

export function summarizeTransactions(transactions: Transaction[]) {
  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (t.type === 'income') income += t.amount;
    else expense += t.amount;
  }
  const balance = income - expense;
  const savingsPct = income > 0 ? Math.round((balance / income) * 100) : null;
  return { income, expense, balance, savingsPct };
}

export function getLastNMonthsYMs(anchorYM: string, count: number): string[] {
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    out.push(shiftMonthYM(anchorYM, -i));
  }
  return out;
}

export function getDaysInMonth(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

export function buildWeeklyWhatsAppPreview(
  transactions: Transaction[],
  members: FamilyMember[],
  familyName: string
): string {
  const todayISO = getTodayISO();
  const [ty, tm, td] = todayISO.split('-').map(Number);
  const nowDate = new Date(ty, tm - 1, td, 12, 0, 0);
  const weekAgoDate = new Date(nowDate.getTime() - 6 * 86400000);
  const weekAgoISO = `${weekAgoDate.getFullYear()}-${String(weekAgoDate.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(weekAgoDate.getDate()).padStart(2, '0')}`;
  const monthPrefix = todayISO.slice(0, 7);

  let weekIncome = 0;
  let weekExpense = 0;
  let monthIncome = 0;
  let monthExpense = 0;
  const memberWeekExp: Record<string, number> = {};
  const memberWeekInc: Record<string, number> = {};
  const catWeekExp: Record<string, number> = {};

  for (const t of transactions) {
    if (t.date >= weekAgoISO && t.date <= todayISO) {
      if (t.type === 'income') {
        weekIncome += t.amount;
        memberWeekInc[t.memberId] = (memberWeekInc[t.memberId] || 0) + t.amount;
      } else {
        weekExpense += t.amount;
        memberWeekExp[t.memberId] = (memberWeekExp[t.memberId] || 0) + t.amount;
        catWeekExp[t.category] = (catWeekExp[t.category] || 0) + t.amount;
      }
    }
    if (t.date.startsWith(monthPrefix)) {
      if (t.type === 'income') monthIncome += t.amount;
      else monthExpense += t.amount;
    }
  }

  const weekBalance = weekIncome - weekExpense;
  const monthBalance = monthIncome - monthExpense;
  const savingsPct = monthIncome > 0 ? Math.round((monthBalance / monthIncome) * 100) : null;

  const fmtPlain = (n: number) =>
    Math.round(Math.abs(n))
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₸';

  const topCats = Object.entries(catWeekExp)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const lines = [
    `📊 *${familyName} — сводка за неделю*`,
    `Период: ${formatDateShort(weekAgoISO)} – ${formatDateShort(todayISO)}`,
    '',
    `💰 Доходы: *+${fmtPlain(weekIncome)}*`,
    `💸 Расходы: *−${fmtPlain(weekExpense)}*`,
    `⚖️ Баланс недели: *${weekBalance >= 0 ? '+' : '−'}${fmtPlain(weekBalance)}*`,
  ];

  if (members.length > 0) {
    lines.push('', '👥 *По участникам (неделя):*');
    for (const m of members) {
      const exp = memberWeekExp[m.id] || 0;
      const inc = memberWeekInc[m.id] || 0;
      lines.push(`• ${m.name}: расход ${fmtPlain(exp)}${inc > 0 ? `, доход +${fmtPlain(inc)}` : ''}`);
    }
  }

  if (topCats.length > 0) {
    lines.push('', '🔥 *Топ трат за неделю:*');
    topCats.forEach(([catId, amount], idx) => {
      const meta = CATEGORY_MAP[catId as keyof typeof CATEGORY_MAP];
      const label = meta ? `${meta.emoji} ${meta.label}` : catId;
      lines.push(`${idx + 1}. ${label} — ${fmtPlain(amount)}`);
    });
  }

  lines.push(
    '',
    '📅 *С начала месяца:*',
    `Доход +${fmtPlain(monthIncome)} | Расход −${fmtPlain(monthExpense)}\nИтого: *${
      monthBalance >= 0 ? '+' : '−'
    }${fmtPlain(monthBalance)}*${
      savingsPct !== null
        ? ` (${savingsPct >= 0 ? `отложено ${savingsPct}` : `дефицит ${Math.abs(savingsPct)}`}%)`
        : ''
    }`
  );

  return lines.join('\n');
}
