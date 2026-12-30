import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  QrCode,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CATEGORY_MAP, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../constants/categories';
import {
  CategoryId,
  FamilyMember,
  MemberFilter,
  PeriodFilter,
  Transaction,
  TransactionType,
} from '../types';
import {
  filterTransactions,
  formatCompactTenge,
  formatDateRu,
  formatMonthTitle,
  formatShortMonth,
  formatTenge,
  getCurrentMonthYM,
  getLastNMonthsYMs,
  shiftMonthYM,
  summarizeTransactions,
} from '../utils/format';
import { hapticLight } from '../utils/pwa';
import { CategoryIcon } from './CategoryIcon';

interface DashboardTabProps {
  transactions: Transaction[];
  members: FamilyMember[];
  selectedMonthYM: string;
  onChangeMonthYM: (ym: string) => void;
  onQuickAdd: (type: TransactionType, category?: CategoryId, openQr?: boolean) => void;
  onSelectTransaction: (tx: Transaction) => void;
}

export function DashboardTab({
  transactions,
  members,
  selectedMonthYM,
  onChangeMonthYM,
  onQuickAdd,
  onSelectTransaction,
}: DashboardTabProps) {
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
  const [donutType, setDonutType] = useState<TransactionType>('expense');
  const [selectedCat, setSelectedCat] = useState<CategoryId | null>(null);

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const currentMonthYM = getCurrentMonthYM();

  const filtered = useMemo(
    () => filterTransactions(transactions, period, selectedMonthYM, memberFilter),
    [transactions, period, selectedMonthYM, memberFilter]
  );

  // Для блока «Вклад участников» берём операции за период по всей семье
  const periodAllMembers = useMemo(
    () => filterTransactions(transactions, period, selectedMonthYM, 'all'),
    [transactions, period, selectedMonthYM]
  );

  const summary = useMemo(() => summarizeTransactions(filtered), [filtered]);

  // Вклад каждого участника за выбранный период
  const memberStats = useMemo(() => {
    const map = new Map<string, { income: number; expense: number; count: number }>();
    for (const m of members) {
      map.set(m.id, { income: 0, expense: 0, count: 0 });
    }
    for (const t of periodAllMembers) {
      const row = map.get(t.memberId);
      if (!row) continue;
      if (t.type === 'income') row.income += t.amount;
      else row.expense += t.amount;
      row.count += 1;
    }
    const totalExp = periodAllMembers
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    return members.map((m) => {
      const st = map.get(m.id) || { income: 0, expense: 0, count: 0 };
      return {
        member: m,
        ...st,
        expenseShare: totalExp > 0 ? Math.round((st.expense / totalExp) * 100) : 0,
      };
    });
  }, [members, periodAllMembers]);

  // Разбивка по категориям для Donut
  const donutBreakdown = useMemo(() => {
    const sourceCats = donutType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const subset = filtered.filter((t) => t.type === donutType);
    const total = subset.reduce((s, t) => s + t.amount, 0);
    const map = new Map<CategoryId, number>();
    for (const t of subset) {
      map.set(t.category, (map.get(t.category) || 0) + t.amount);
    }
    const items = sourceCats
      .map((c) => ({
        ...c,
        amount: map.get(c.id) || 0,
        percent: total > 0 ? ((map.get(c.id) || 0) / total) * 100 : 0,
      }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    return { items, total };
  }, [filtered, donutType]);

  const donutSegments = useMemo(() => {
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return donutBreakdown.items.map((c) => {
      const length = (c.percent / 100) * circumference;
      const seg = {
        ...c,
        radius,
        circumference,
        dasharray: `${Math.max(0, length - 2)} ${circumference}`,
        dashoffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [donutBreakdown]);

  const activeCategoryMeta = selectedCat
    ? donutBreakdown.items.find((c) => c.id === selectedCat) || null
    : null;

  // Динамика Доход vs Расход за последние 6 месяцев
  const monthlyCashflow = useMemo(() => {
    const yms = getLastNMonthsYMs(selectedMonthYM, 6);
    const map = new Map<string, { income: number; expense: number }>();
    for (const ym of yms) map.set(ym, { income: 0, expense: 0 });
    for (const t of transactions) {
      if (memberFilter !== 'all' && t.memberId !== memberFilter) continue;
      const ym = t.date.slice(0, 7);
      const cell = map.get(ym);
      if (!cell) continue;
      if (t.type === 'income') cell.income += t.amount;
      else cell.expense += t.amount;
    }
    let maxVal = 1;
    for (const cell of map.values()) {
      maxVal = Math.max(maxVal, cell.income, cell.expense);
    }
    return yms.map((ym) => {
      const cell = map.get(ym) || { income: 0, expense: 0 };
      return {
        ym,
        label: formatShortMonth(ym),
        income: cell.income,
        expense: cell.expense,
        incPct: cell.income > 0 ? Math.max(8, Math.round((cell.income / maxVal) * 100)) : 0,
        expPct: cell.expense > 0 ? Math.max(8, Math.round((cell.expense / maxVal) * 100)) : 0,
        isSelected: ym === selectedMonthYM,
      };
    });
  }, [transactions, selectedMonthYM, memberFilter]);

  const recentTx = useMemo(() => filtered.slice(0, 5), [filtered]);

  return (
    <div className="space-y-4">
      {/* Переключатель периода */}
      <div className="space-y-2">
        <div className="app-well p-1 rounded-full grid grid-cols-3 gap-1">
          {(
            [
              { id: 'month', label: 'Месяц' },
              { id: 'year', label: 'Год' },
              { id: 'all', label: 'Всё время' },
            ] as { id: PeriodFilter; label: string }[]
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                hapticLight();
                setPeriod(p.id);
                setSelectedCat(null);
              }}
              className={`py-2 rounded-full text-xs font-semibold transition ${
                period === p.id
                  ? 'app-segment-active'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Листалка месяца + фильтр участника */}
        <div className="flex items-center justify-between gap-2">
          {period === 'month' ? (
            <div className="flex items-center gap-1 app-card rounded-full px-1.5 py-1">
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onChangeMonthYM(shiftMonthYM(selectedMonthYM, -1));
                }}
                className="w-7 h-7 rounded-full hover:bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] active:scale-90 transition"
                aria-label="Предыдущий месяц"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onChangeMonthYM(currentMonthYM);
                }}
                className="text-xs font-semibold px-1.5 whitespace-nowrap"
                title="Вернуться к текущему месяцу"
              >
                {formatMonthTitle(selectedMonthYM)}
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onChangeMonthYM(shiftMonthYM(selectedMonthYM, 1));
                }}
                className="w-7 h-7 rounded-full hover:bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] active:scale-90 transition"
                aria-label="Следующий месяц"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <span className="text-xs font-semibold text-[var(--text-secondary)] px-1">
              {period === 'year' ? `${selectedMonthYM.slice(0, 4)} год` : 'Вся история'}
            </span>
          )}

          {/* Быстрый фильтр по участнику */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setMemberFilter('all');
              }}
              className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold transition shrink-0 ${
                memberFilter === 'all'
                  ? 'app-segment-active'
                  : 'app-card text-[var(--text-secondary)]'
              }`}
            >
              Оба
            </button>
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  hapticLight();
                  setMemberFilter(m.id);
                }}
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition shrink-0 ${
                  memberFilter === m.id
                    ? 'app-segment-active'
                    : 'app-card text-[var(--text-secondary)]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: m.color }}
                />
                <span className="max-w-[70px] truncate">{m.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Главная карточка баланса */}
      <section className="rounded-3xl app-hero-card text-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[var(--hero-muted)] font-medium">
              {period === 'month'
                ? `Баланс · ${formatMonthTitle(selectedMonthYM)}`
                : period === 'year'
                  ? `Баланс за ${selectedMonthYM.slice(0, 4)} год`
                  : 'Баланс за всё время'}
            </p>
            <div className="text-3xl font-bold tracking-tight mt-1 tabular-nums">
              {formatTenge(summary.balance, true)}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span className="text-xs text-[var(--hero-subtle)] tabular-nums">
                {filtered.length}{' '}
                {filtered.length === 1
                  ? 'операция'
                  : filtered.length > 1 && filtered.length < 5
                    ? 'операции'
                    : 'операций'}
              </span>
              {summary.savingsPct !== null && (
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    summary.savingsPct >= 0
                      ? 'bg-emerald-400/20 text-emerald-200'
                      : 'bg-rose-400/25 text-rose-200'
                  }`}
                >
                  {summary.savingsPct >= 0
                    ? `Отложено ${summary.savingsPct}%`
                    : `Перерасход ${Math.abs(summary.savingsPct)}%`}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onQuickAdd('expense', 'groceries', true)}
            className="px-3 py-2 rounded-full bg-white/10 hover:bg-white/16 border border-white/12 backdrop-blur-sm text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition shrink-0 shadow-sm"
          >
            <QrCode className="w-4 h-4 text-[var(--hero-accent)]" />
            Чек QR
          </button>
        </div>

        {/* Доходы и Расходы */}
        <div className="grid grid-cols-2 gap-3 mt-4 pt-3.5 border-t border-[var(--hero-divider)]">
          <div>
            <div className="flex items-center gap-1 text-[11px] text-[var(--hero-muted)]">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-300" />
              Доходы
            </div>
            <div className="text-base font-bold mt-0.5 text-emerald-200 tabular-nums">
              +{formatTenge(summary.income)}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1 text-[11px] text-[var(--hero-muted)]">
              <TrendingDown className="w-3.5 h-3.5 text-rose-300" />
              Расходы
            </div>
            <div className="text-base font-bold mt-0.5 text-rose-200 tabular-nums">
              −{formatTenge(summary.expense)}
            </div>
          </div>
        </div>
      </section>

      {/* Быстрые кнопки */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => onQuickAdd('expense', 'groceries', false)}
          className="app-card rounded-2xl p-3 flex flex-col items-center gap-2 active:scale-96 transition"
        >
          <span className="w-10 h-10 rounded-full app-well text-rose-400 flex items-center justify-center">
            <ArrowDownLeft className="w-4.5 h-4.5" />
          </span>
          <span className="text-xs font-medium">+ Расход</span>
        </button>

        <button
          type="button"
          onClick={() => onQuickAdd('income', 'salary', false)}
          className="app-card rounded-2xl p-3 flex flex-col items-center gap-2 active:scale-96 transition"
        >
          <span className="w-10 h-10 rounded-full app-well text-emerald-400 flex items-center justify-center">
            <ArrowUpRight className="w-4.5 h-4.5" />
          </span>
          <span className="text-xs font-medium">+ Доход</span>
        </button>

        <button
          type="button"
          onClick={() => onQuickAdd('expense', 'groceries', true)}
          className="app-card rounded-2xl p-3 flex flex-col items-center gap-2 active:scale-96 transition"
        >
          <span className="w-10 h-10 rounded-full app-well text-[var(--accent)] flex items-center justify-center">
            <QrCode className="w-4.5 h-4.5" />
          </span>
          <span className="text-xs font-medium">Скан чека</span>
        </button>
      </div>

      {/* Вклад двух участников */}
      <div className="grid grid-cols-2 gap-2.5">
        {memberStats.map(({ member, income, expense, expenseShare }) => {
          const isSelected = memberFilter === member.id;
          return (
            <button
              key={member.id}
              type="button"
              onClick={() => {
                hapticLight();
                setMemberFilter(isSelected ? 'all' : member.id);
              }}
              className={`app-card rounded-2xl p-3.5 text-left transition active:scale-[0.98] ${
                isSelected ? 'ring-1 ring-[var(--accent-border)]' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: member.color }}
                  />
                  <span className="text-xs font-semibold truncate">{member.name}</span>
                </div>
                <span className="text-[10px] text-[var(--text-secondary)] tabular-nums shrink-0">
                  {expenseShare}% трат
                </span>
              </div>

              <div className="mt-2.5 space-y-1 tabular-nums">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Расход</span>
                  <span className="font-bold text-[var(--expense)]">
                    −{formatTenge(expense)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Доход</span>
                  <span className="font-semibold text-[var(--income)]">
                    +{formatTenge(income)}
                  </span>
                </div>
              </div>

              <div className="mt-2.5 h-1.5 rounded-full app-well overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${expenseShare}%`, backgroundColor: member.color }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Структура категорий (Donut chart) */}
      <section className="app-card rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold">Структура</h2>
          <div className="flex app-well p-0.5 rounded-full text-[11px]">
            <button
              type="button"
              onClick={() => {
                setDonutType('expense');
                setSelectedCat(null);
              }}
              className={`px-3 py-1 rounded-full font-medium transition ${
                donutType === 'expense' ? 'app-segment-active' : 'text-[var(--text-secondary)]'
              }`}
            >
              Расходы
            </button>
            <button
              type="button"
              onClick={() => {
                setDonutType('income');
                setSelectedCat(null);
              }}
              className={`px-3 py-1 rounded-full font-medium transition ${
                donutType === 'income' ? 'app-segment-active' : 'text-[var(--text-secondary)]'
              }`}
            >
              Доходы
            </button>
          </div>
        </div>

        {donutBreakdown.items.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] text-center py-6">
            За выбранный период {donutType === 'income' ? 'доходов' : 'расходов'} пока нет
          </p>
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative w-36 h-36 shrink-0">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r="54"
                  fill="none"
                  stroke="var(--bg-well)"
                  strokeWidth="16"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.id}
                    cx="70"
                    cy="70"
                    r={seg.radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={selectedCat === seg.id ? 20 : 16}
                    strokeDasharray={seg.dasharray}
                    strokeDashoffset={seg.dashoffset}
                    strokeLinecap="butt"
                    className="transition-all duration-200 cursor-pointer"
                    onClick={() => setSelectedCat(selectedCat === seg.id ? null : seg.id)}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                <span className="text-[10px] text-[var(--text-secondary)] truncate max-w-full">
                  {activeCategoryMeta ? activeCategoryMeta.shortLabel : 'Всего'}
                </span>
                <span className="text-xs font-bold tabular-nums mt-0.5">
                  {formatTenge(activeCategoryMeta ? activeCategoryMeta.amount : donutBreakdown.total)}
                </span>
                {activeCategoryMeta && (
                  <span className="text-[10px] text-[var(--accent)] font-semibold tabular-nums">
                    {Math.round(activeCategoryMeta.percent)}%
                  </span>
                )}
              </div>
            </div>

            <div className="w-full space-y-1.5">
              {donutBreakdown.items.slice(0, 6).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCat(selectedCat === c.id ? null : c.id)}
                  className={`w-full flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg transition ${
                    selectedCat === c.id ? 'bg-[var(--bg-elevated)]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: c.color }}
                    />
                    <span className="truncate">{c.shortLabel}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="font-semibold">{formatTenge(c.amount)}</span>
                    <span className="text-[11px] text-[var(--text-secondary)] w-8 text-right">
                      {Math.round(c.percent)}%
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Динамика Доход vs Расход за 6 месяцев */}
      <section className="app-card rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold">Динамика (6 месяцев)</h2>
          <div className="flex items-center gap-3 text-[10px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Доход
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-400" />
              Расход
            </span>
          </div>
        </div>

        <div className="flex items-end justify-between gap-2 h-36 pt-4">
          {monthlyCashflow.map((m) => (
            <button
              key={m.ym}
              type="button"
              onClick={() => {
                hapticLight();
                setPeriod('month');
                onChangeMonthYM(m.ym);
              }}
              className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group"
            >
              <span className="text-[9.5px] text-[var(--text-secondary)] tabular-nums">
                {m.expense > 0 ? formatCompactTenge(m.expense) : '0'}
              </span>
              <div className="w-full flex items-end justify-center gap-1 h-24">
                <div className="w-3 app-well rounded-t-md flex items-end h-full overflow-hidden">
                  <div
                    className="w-full rounded-t-md bg-emerald-400/85 transition-all duration-300"
                    style={{ height: `${m.incPct}%` }}
                  />
                </div>
                <div className="w-3 app-well rounded-t-md flex items-end h-full overflow-hidden">
                  <div
                    className="w-full rounded-t-md bg-rose-400/85 transition-all duration-300"
                    style={{ height: `${m.expPct}%` }}
                  />
                </div>
              </div>
              <span
                className={`text-[11px] font-medium transition ${
                  m.isSelected ? 'text-[var(--text-primary)] font-bold' : 'text-[var(--text-secondary)]'
                }`}
              >
                {m.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Последние операции */}
      {recentTx.length > 0 && (
        <section className="app-card rounded-2xl p-4">
          <h2 className="text-sm font-semibold mb-2">Последние операции</h2>
          <div className="divide-y divide-[var(--border-subtle)]">
            {recentTx.map((t) => {
              const cat = CATEGORY_MAP[t.category] || CATEGORY_MAP.other_exp;
              const mem = memberMap.get(t.memberId);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTransaction(t)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left active:opacity-75 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full app-well ${cat.textClass} flex items-center justify-center shrink-0`}
                    >
                      <CategoryIcon category={t.category} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{t.title || cat.label}</div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] truncate mt-0.5 tabular-nums">
                        <span>{formatDateRu(t.date)}</span>
                        {mem && (
                          <span className="inline-flex items-center gap-1">
                            <span>•</span>
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: mem.color }}
                            />
                            <span>{mem.name}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`text-xs font-bold shrink-0 tabular-nums ${
                      t.type === 'income' ? 'text-[var(--income)]' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {t.type === 'income' ? '+' : '−'}
                    {formatTenge(t.amount)}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
