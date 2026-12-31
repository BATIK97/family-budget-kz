import { useMemo, useState } from 'react';
import { Download, ExternalLink, FileText, ReceiptText, Search } from 'lucide-react';
import {
  ALL_CATEGORIES,
  CATEGORY_MAP,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
} from '../constants/categories';
import { CategoryId, FamilyMember, MemberFilter, Transaction, TransactionType } from '../types';
import { exportTransactionsToCsv } from '../utils/exportCsv';
import { formatDateRu, formatMonthTitle, formatTenge, summarizeTransactions } from '../utils/format';
import { hapticLight, openExternalUrl } from '../utils/pwa';
import { CategoryIcon } from './CategoryIcon';

interface HistoryTabProps {
  transactions: Transaction[];
  members: FamilyMember[];
  familyName: string;
  onSelectTransaction: (tx: Transaction) => void;
}

export function HistoryTab({
  transactions,
  members,
  familyName,
  onSelectTransaction,
}: HistoryTabProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
  const [catFilter, setCatFilter] = useState<CategoryId | 'all'>('all');

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const visibleCategories = useMemo(() => {
    if (typeFilter === 'expense') return EXPENSE_CATEGORIES;
    if (typeFilter === 'income') return INCOME_CATEGORIES;
    return ALL_CATEGORIES;
  }, [typeFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (memberFilter !== 'all' && t.memberId !== memberFilter) return false;
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      if (!q) return true;
      const haystack = [
        t.title,
        t.vendor,
        t.comment,
        CATEGORY_MAP[t.category]?.label,
        memberMap.get(t.memberId)?.name,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [transactions, typeFilter, memberFilter, catFilter, search, memberMap]);

  const summary = useMemo(() => summarizeTransactions(filtered), [filtered]);

  const grouped = useMemo(() => {
    const groups: { ym: string; income: number; expense: number; items: Transaction[] }[] = [];
    const map = new Map<string, { ym: string; income: number; expense: number; items: Transaction[] }>();
    for (const t of filtered) {
      const ym = t.date?.slice(0, 7) || 'Без даты';
      let g = map.get(ym);
      if (!g) {
        g = { ym, income: 0, expense: 0, items: [] };
        map.set(ym, g);
        groups.push(g);
      }
      if (t.type === 'income') g.income += t.amount;
      else g.expense += t.amount;
      g.items.push(t);
    }
    return groups;
  }, [filtered]);

  return (
    <div className="space-y-3.5">
      {/* Поиск и CSV */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по названию, магазину, заметке…"
            className="w-full app-input rounded-2xl pl-9 pr-3 py-2.5 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={() => exportTransactionsToCsv(filtered, members, familyName)}
          disabled={filtered.length === 0}
          className="h-10.5 px-3 rounded-2xl app-card flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] active:scale-95 transition disabled:opacity-40 shrink-0"
          title="Выгрузить в CSV (Excel)"
        >
          <Download className="w-4 h-4" />
          <span>CSV</span>
        </button>
      </div>

      {/* Тип операции + Участник */}
      <div className="flex items-center justify-between gap-2">
        <div className="app-well p-0.5 rounded-full flex items-center text-[11px]">
          {(
            [
              { id: 'all', label: 'Все' },
              { id: 'expense', label: 'Расходы' },
              { id: 'income', label: 'Доходы' },
            ] as { id: 'all' | TransactionType; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                hapticLight();
                setTypeFilter(item.id);
                setCatFilter('all');
              }}
              className={`px-2.5 py-1.5 rounded-full font-semibold transition ${
                typeFilter === item.id ? 'app-segment-active' : 'text-[var(--text-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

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
              className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1 transition shrink-0 ${
                memberFilter === m.id
                  ? 'app-segment-active'
                  : 'app-card text-[var(--text-secondary)]'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.color }} />
              <span className="max-w-[65px] truncate">{m.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Фильтр по категориям */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => {
            hapticLight();
            setCatFilter('all');
          }}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition ${
            catFilter === 'all'
              ? 'app-segment-active'
              : 'app-card text-[var(--text-secondary)]'
          }`}
        >
          Все категории ({filtered.length})
        </button>
        {visibleCategories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              hapticLight();
              setCatFilter(c.id);
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition flex items-center gap-1.5 ${
              catFilter === c.id
                ? 'app-segment-active'
                : 'app-card text-[var(--text-secondary)]'
            }`}
          >
            <CategoryIcon category={c.id} className="w-3.5 h-3.5" />
            {c.shortLabel}
          </button>
        ))}
      </div>

      {/* Итоговая полоска по текущему фильтру */}
      <div className="app-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums">
        <span className="text-[var(--income)] font-semibold">+{formatTenge(summary.income)}</span>
        <span className="text-[var(--expense)] font-semibold">−{formatTenge(summary.expense)}</span>
        <span className="font-bold text-[var(--text-primary)]">
          = {formatTenge(summary.balance, true)}
        </span>
      </div>

      {/* Лента операций */}
      {grouped.length === 0 ? (
        <div className="app-card rounded-2xl p-8 text-center">
          <ReceiptText className="w-10 h-10 text-[var(--text-muted)] mx-auto mb-2" />
          <p className="text-sm font-medium">Операций не найдено</p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Нажмите «+» внизу экрана, чтобы записать расход или доход
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((g) => (
            <div key={g.ym} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  {g.ym.includes('-') ? formatMonthTitle(g.ym) : g.ym}
                </h3>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                  {formatTenge(g.income - g.expense, true)}
                </span>
              </div>

              <div className="app-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
                {g.items.map((t) => {
                  const cat = CATEGORY_MAP[t.category] || CATEGORY_MAP.other_exp;
                  const mem = memberMap.get(t.memberId);
                  return (
                    <div
                      key={t.id}
                      onClick={() => onSelectTransaction(t)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(ev) => ev.key === 'Enter' && onSelectTransaction(t)}
                      className="p-3.5 flex items-start justify-between gap-3 active:bg-[var(--bg-elevated)] transition cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-full app-well ${cat.textClass} flex items-center justify-center shrink-0 mt-0.5`}
                        >
                          <CategoryIcon category={t.category} className="w-4.5 h-4.5" />
                        </div>

                        <div className="min-w-0">
                          <div className="text-sm font-semibold leading-snug break-words">
                            {t.title || cat.label}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
                            <span>{formatDateRu(t.date)}</span>
                            {mem && (
                              <span className="inline-flex items-center gap-1">
                                <span>•</span>
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: mem.color }}
                                />
                                <span>{mem.name}</span>
                              </span>
                            )}
                            {t.vendor && <span>• {t.vendor}</span>}
                          </div>

                          {t.comment && (
                            <p className="text-[11px] text-[var(--text-secondary)] mt-1 line-clamp-2">
                              {t.comment}
                            </p>
                          )}

                          {(t.receiptUrl || t.receiptFileUrl || (t.receiptItemsCount && t.receiptItemsCount > 0)) && (
                            <div className="flex flex-wrap items-center gap-2.5 mt-1.5">
                              {t.receiptItemsCount && t.receiptItemsCount > 0 ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full app-pill-accent tabular-nums">
                                  <ReceiptText className="w-3 h-3" />
                                  {t.receiptItemsCount} поз.
                                </span>
                              ) : null}
                              {t.receiptFileUrl && (
                                <button
                                  type="button"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    openExternalUrl(t.receiptFileUrl!);
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 hover:underline"
                                >
                                  <FileText className="w-3 h-3" />
                                  Файл чека
                                </button>
                              )}
                              {t.receiptUrl && (
                                <button
                                  type="button"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    openExternalUrl(t.receiptUrl);
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  Чек ОФД
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div
                          className={`text-sm font-bold ${
                            t.type === 'income'
                              ? 'text-[var(--income)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {t.type === 'income' ? '+' : '−'}
                          {formatTenge(t.amount)}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                          {cat.shortLabel}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
