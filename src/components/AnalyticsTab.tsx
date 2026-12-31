import { useMemo } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Send,
  Share2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CATEGORY_MAP } from '../constants/categories';
import { AppSettings, FamilyMember, MemberFilter, Transaction } from '../types';
import {
  buildWeeklyWhatsAppPreview,
  formatMonthTitle,
  formatTenge,
  getCurrentMonthYM,
  getDaysInMonth,
  getTodayISO,
  shiftMonthYM,
  summarizeTransactions,
} from '../utils/format';
import { buildWhatsAppUrl, hapticLight, hapticMedium, openExternalUrl } from '../utils/pwa';

interface AnalyticsTabProps {
  transactions: Transaction[];
  members: FamilyMember[];
  memberFilter: MemberFilter;
  onChangeMemberFilter: (next: MemberFilter) => void;
  settings: AppSettings;
  selectedMonthYM: string;
  demoMode: boolean;
  sendingDigest: boolean;
  onChangeMonthYM: (ym: string) => void;
  onSendTestDigest: () => Promise<void>;
}

export function AnalyticsTab({
  transactions,
  members,
  memberFilter,
  onChangeMemberFilter,
  settings,
  selectedMonthYM,
  demoMode,
  sendingDigest,
  onChangeMonthYM,
  onSendTestDigest,
}: AnalyticsTabProps) {
  const prevMonthYM = shiftMonthYM(selectedMonthYM, -1);
  const currentMonthYM = getCurrentMonthYM();
  const activeMember = memberFilter !== 'all' ? members.find((m) => m.id === memberFilter) || null : null;

  const allCurTx = useMemo(
    () => transactions.filter((t) => t.date.startsWith(selectedMonthYM)),
    [transactions, selectedMonthYM]
  );
  const curTx = useMemo(
    () =>
      memberFilter === 'all'
        ? allCurTx
        : allCurTx.filter((t) => t.memberId === memberFilter),
    [allCurTx, memberFilter]
  );
  const prevTx = useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.date.startsWith(prevMonthYM) &&
          (memberFilter === 'all' || t.memberId === memberFilter)
      ),
    [transactions, prevMonthYM, memberFilter]
  );

  const curSum = useMemo(() => summarizeTransactions(curTx), [curTx]);
  const prevSum = useMemo(() => summarizeTransactions(prevTx), [prevTx]);

  // Средний расход в день и прогноз до конца месяца
  const dailyMetrics = useMemo(() => {
    const totalDays = getDaysInMonth(selectedMonthYM);
    const today = getTodayISO();
    const isCurrentMonth = selectedMonthYM === currentMonthYM;
    const elapsedDays = isCurrentMonth
      ? Math.max(1, Number(today.slice(8, 10)) || 1)
      : totalDays;
    const avgPerDay = curSum.expense / elapsedDays;
    const projectedMonthExpense = isCurrentMonth ? avgPerDay * totalDays : curSum.expense;
    return { avgPerDay, projectedMonthExpense, isCurrentMonth, elapsedDays, totalDays };
  }, [selectedMonthYM, currentMonthYM, curSum.expense]);

  const expDeltaPct =
    prevSum.expense > 0
      ? Math.round(((curSum.expense - prevSum.expense) / prevSum.expense) * 100)
      : null;
  const incDeltaPct =
    prevSum.income > 0
      ? Math.round(((curSum.income - prevSum.income) / prevSum.income) * 100)
      : null;

  // Детализация по каждому участнику (за выбранный месяц по всей семье)
  const memberDetails = useMemo(() => {
    return members.map((m) => {
      const mTx = allCurTx.filter((t) => t.memberId === m.id);
      const sum = summarizeTransactions(mTx);
      const catMap = new Map<string, number>();
      let expCount = 0;
      for (const t of mTx) {
        if (t.type === 'expense') {
          expCount++;
          catMap.set(t.category, (catMap.get(t.category) || 0) + t.amount);
        }
      }
      const topEntry = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1])[0];
      const topCat = topEntry
        ? {
            label: CATEGORY_MAP[topEntry[0] as keyof typeof CATEGORY_MAP]?.label || topEntry[0],
            amount: topEntry[1],
          }
        : null;
      const avgCheck = expCount > 0 ? sum.expense / expCount : 0;
      return {
        member: m,
        ...sum,
        expCount,
        avgCheck,
        topCat,
      };
    });
  }, [members, allCurTx]);

  const weeklyDigestText = useMemo(
    () => buildWeeklyWhatsAppPreview(transactions, members, settings.familyName),
    [transactions, members, settings.familyName]
  );

  const hasCallMeBotRecipients = members.some(
    (m) => m.active && m.whatsappDigest && m.phone && m.callmebotKey
  );

  return (
    <div className="space-y-4">
      {/* Переключатель месяца */}
      <div className="flex items-center justify-between app-card rounded-2xl px-3 py-2">
        <button
          type="button"
          onClick={() => {
            hapticLight();
            onChangeMonthYM(shiftMonthYM(selectedMonthYM, -1));
          }}
          className="w-8 h-8 rounded-full app-well flex items-center justify-center text-[var(--text-secondary)] active:scale-90 transition"
          aria-label="Предыдущий месяц"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="text-center">
          <div className="text-sm font-bold">{formatMonthTitle(selectedMonthYM)}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {activeMember ? `Личный (${activeMember.name})` : 'Общий семейный'} · сравнение с{' '}
            {formatMonthTitle(prevMonthYM).toLowerCase()}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticLight();
            onChangeMonthYM(shiftMonthYM(selectedMonthYM, 1));
          }}
          className="w-8 h-8 rounded-full app-well flex items-center justify-center text-[var(--text-secondary)] active:scale-90 transition"
          aria-label="Следующий месяц"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Сравнение с прошлым месяцем */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="app-card rounded-2xl p-3.5 space-y-1.5 tabular-nums">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
            <TrendingUp className="w-3.5 h-3.5 text-[var(--income)]" />
            Доходы за месяц
          </div>
          <div className="text-base font-bold text-[var(--income)]">
            +{formatTenge(curSum.income)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {incDeltaPct !== null ? (
              <span className={incDeltaPct >= 0 ? 'text-[var(--income)]' : 'text-[var(--expense)]'}>
                {incDeltaPct >= 0 ? `+${incDeltaPct}%` : `${incDeltaPct}%`} к прошл. мес.
              </span>
            ) : (
              'Нет данных прошл. мес.'
            )}
          </div>
        </div>

        <div className="app-card rounded-2xl p-3.5 space-y-1.5 tabular-nums">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
            <TrendingDown className="w-3.5 h-3.5 text-[var(--expense)]" />
            Расходы за месяц
          </div>
          <div className="text-base font-bold text-[var(--expense)]">
            −{formatTenge(curSum.expense)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {expDeltaPct !== null ? (
              <span className={expDeltaPct <= 0 ? 'text-[var(--income)]' : 'text-[var(--expense)]'}>
                {expDeltaPct > 0 ? `+${expDeltaPct}%` : `${expDeltaPct}%`} к прошл. мес.
              </span>
            ) : (
              'Нет данных прошл. мес.'
            )}
          </div>
        </div>

        <div className="app-card rounded-2xl p-3.5 space-y-1 tabular-nums">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
            <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
            Средний расход / день
          </div>
          <div className="text-base font-bold">{formatTenge(dailyMetrics.avgPerDay)}</div>
          <div className="text-[10px] text-[var(--text-muted)]">
            за {dailyMetrics.elapsedDays} дн.
          </div>
        </div>

        <div className="app-card rounded-2xl p-3.5 space-y-1 tabular-nums">
          <div className="text-[11px] text-[var(--text-secondary)]">
            {dailyMetrics.isCurrentMonth ? 'Прогноз трат за месяц' : 'Чистый итог месяца'}
          </div>
          <div className="text-base font-bold">
            {dailyMetrics.isCurrentMonth
              ? formatTenge(dailyMetrics.projectedMonthExpense)
              : formatTenge(curSum.balance, true)}
          </div>
          <div className="text-[10px] text-[var(--text-muted)]">
            {dailyMetrics.isCurrentMonth
              ? `при текущем темпе (${dailyMetrics.totalDays} дн.)`
              : curSum.savingsPct !== null
                ? `отложено ${curSum.savingsPct}%`
                : '—'}
          </div>
        </div>
      </div>

      {/* Разрез по участникам */}
      <section className="app-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Итоги по участникам</h2>
          {activeMember && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                onChangeMemberFilter('all');
              }}
              className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
            >
              Показать общий
            </button>
          )}
        </div>
        <div className="space-y-3">
          {memberDetails.map((d) => {
            const isSelected = memberFilter === d.member.id;
            return (
              <button
                key={d.member.id}
                type="button"
                onClick={() => {
                  hapticLight();
                  onChangeMemberFilter(isSelected ? 'all' : d.member.id);
                }}
                className={`w-full text-left app-well rounded-2xl p-3.5 space-y-2 tabular-nums transition active:scale-[0.99] ${
                  isSelected ? 'ring-1 ring-[var(--accent-border)]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: d.member.color }}
                    />
                    <span className="text-sm font-bold truncate">{d.member.name}</span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Баланс: {formatTenge(d.balance, true)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div>
                    <div className="text-[10px] text-[var(--text-secondary)]">Доход</div>
                    <div className="font-semibold text-[var(--income)]">
                      +{formatTenge(d.income)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-secondary)]">Расход</div>
                    <div className="font-semibold text-[var(--expense)]">
                      −{formatTenge(d.expense)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-secondary)]">Ср. чек</div>
                    <div className="font-semibold">
                      {d.expCount > 0 ? formatTenge(d.avgCheck) : '—'}
                    </div>
                  </div>
                </div>

                {d.topCat && (
                  <div className="text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <span>Главная категория: {d.topCat.label}</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatTenge(d.topCat.amount)}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Еженедельная сводка в WhatsApp */}
      <section className="app-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4.5 h-4.5 text-[var(--whatsapp)]" />
            <h2 className="text-sm font-semibold">Сводка семьи в WhatsApp</h2>
          </div>
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              settings.digestEnabled && hasCallMeBotRecipients
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            {settings.digestEnabled && hasCallMeBotRecipients ? 'Авто вкл.' : 'Вручную / не настроен'}
          </span>
        </div>

        {/* Превью сообщения WhatsApp */}
        <pre className="app-well rounded-2xl p-3 text-[11.5px] leading-relaxed whitespace-pre-wrap font-sans text-[var(--text-secondary)] overflow-x-auto">
          {weeklyDigestText}
        </pre>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={demoMode || sendingDigest || !hasCallMeBotRecipients}
            onClick={() => {
              hapticMedium();
              onSendTestDigest();
            }}
            className="py-2.5 px-3 rounded-xl app-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.99] transition disabled:opacity-45"
          >
            <Send className="w-3.5 h-3.5" />
            {sendingDigest ? 'Отправляем…' : 'Отправить через CallMeBot'}
          </button>

          <button
            type="button"
            onClick={() => {
              hapticLight();
              openExternalUrl(buildWhatsAppUrl(weeklyDigestText));
            }}
            className="py-2.5 px-3 rounded-xl bg-[var(--whatsapp-soft)] border border-emerald-500/35 text-[var(--whatsapp)] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.99] transition"
          >
            <Share2 className="w-3.5 h-3.5" />
            Поделиться в WhatsApp
          </button>
        </div>

        {!hasCallMeBotRecipients && (
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            Для автоматической еженедельной рассылки добавьте свой <strong>CallMeBot API Key</strong> на вкладке «Семья». Кнопка «Поделиться в WhatsApp» работает сразу без настройки.
          </p>
        )}
      </section>
    </div>
  );
}
