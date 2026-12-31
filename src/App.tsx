import { useCallback, useEffect, useState } from 'react';
import { AnalyticsTab } from './components/AnalyticsTab';
import { AuthScreen } from './components/AuthScreen';
import { BottomNav } from './components/BottomNav';
import { DashboardTab } from './components/DashboardTab';
import { FamilyTab } from './components/FamilyTab';
import { Header } from './components/Header';
import { HistoryTab } from './components/HistoryTab';
import { PullToRefresh } from './components/PullToRefresh';
import { ScopeSwitcher } from './components/ScopeSwitcher';
import { TransactionModal } from './components/TransactionModal';
import {
  api,
  clearAuthSession,
  enableDemoMode,
  hasRealCredentials,
  isDemoModeActive,
  loadCachedState,
} from './services/api';
import { createDemoState } from './services/mockData';
import {
  AppSettings,
  AppState,
  CategoryId,
  FamilyMember,
  MemberFilter,
  MemberId,
  ReceiptItem,
  TabId,
  Transaction,
  TransactionType,
} from './types';
import { getCurrentMonthYM } from './utils/format';
import {
  isIosDevice,
  isStandalonePwa,
  loadSavedTheme,
  saveThemePreference,
} from './utils/pwa';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadSavedTheme());
  const [authenticated, setAuthenticated] = useState<boolean>(
    () => hasRealCredentials() || isDemoModeActive()
  );
  const [demoMode, setDemoMode] = useState<boolean>(() => isDemoModeActive());
  const [authError, setAuthError] = useState<string | null>(null);

  const [state, setState] = useState<AppState>(() => loadCachedState() || createDemoState());
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [budgetScope, setBudgetScope] = useState<MemberFilter>(() => {
    try {
      const saved = localStorage.getItem('family_budget_kz_scope_v1');
      if (saved === 'all' || saved === 'member1' || saved === 'member2') return saved;
    } catch {
      // ignore
    }
    return 'all';
  });
  const [selectedMonthYM, setSelectedMonthYM] = useState<string>(() => getCurrentMonthYM());

  const handleChangeScope = useCallback((next: MemberFilter) => {
    setBudgetScope(next);
    try {
      localStorage.setItem('family_budget_kz_scope_v1', next);
    } catch {
      // ignore
    }
  }, []);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendingDigest, setSendingDigest] = useState(false);
  const [toast, setToast] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  // Модалка операции
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [initialType, setInitialType] = useState<TransactionType>('expense');
  const [initialCategory, setInitialCategory] = useState<CategoryId | undefined>(undefined);
  const [autoScanQr, setAutoScanQr] = useState(false);

  // Подсказка установки PWA
  const [homeHintOpen, setHomeHintOpen] = useState(false);

  const showToast = useCallback((text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ text, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.type === 'err' ? 7500 : 3400);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const root = document.documentElement;
    const bg = theme === 'light' ? '#f2f4f8' : '#232730';
    if (theme === 'light') {
      root.classList.add('light');
    } else {
      root.classList.remove('light');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', bg);
  }, [theme]);

  const anyModalOpen = txModalOpen || homeHintOpen;

  // Блокируем фоновый скролл на iOS при открытой модалке
  useEffect(() => {
    if (!anyModalOpen) return;
    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.touchAction = 'none';

    return () => {
      html.style.overflow = '';
      body.style.overflow = '';
      body.style.position = '';
      body.style.top = '';
      body.style.left = '';
      body.style.right = '';
      body.style.width = '';
      body.style.touchAction = '';
      window.scrollTo(0, scrollY);
    };
  }, [anyModalOpen]);

  const syncFromServer = useCallback(
    async (silent = false) => {
      const demo = isDemoModeActive();
      setDemoMode(demo);

      if (!demo && !hasRealCredentials()) {
        setAuthenticated(false);
        return;
      }

      setSyncing(true);
      try {
        const next = await api.getState();
        setState(next);
        setAuthenticated(true);
        setAuthError(null);
        if (!silent && !demo) {
          showToast('Синхронизировано с Google Таблицей');
        }
      } catch (err) {
        const typed = err as Error & { code?: number };
        const msg = typed?.message || 'Ошибка загрузки данных';
        if (typed?.code === 403) {
          clearAuthSession();
          setAuthenticated(false);
          setAuthError(msg);
        } else {
          showToast(msg, 'err');
        }
      } finally {
        setSyncing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (authenticated) {
      syncFromServer(true);
    }
  }, [authenticated, syncFromServer]);

  const openAddTransaction = (
    type: TransactionType = 'expense',
    category?: CategoryId,
    scanQr = false
  ) => {
    setEditingTx(null);
    setInitialType(type);
    setInitialCategory(category);
    setAutoScanQr(scanQr);
    setTxModalOpen(true);
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setInitialType(tx.type);
    setInitialCategory(tx.category);
    setAutoScanQr(false);
    setTxModalOpen(true);
  };

  const handleSaveTransaction = async (
    data: Omit<Transaction, 'id' | 'createdBy' | 'createdAt'>,
    id?: string,
    receiptOptions?: { receiptItems?: ReceiptItem[]; saveReceiptFile?: boolean }
  ) => {
    setSaving(true);
    try {
      const next = id
        ? await api.updateTransaction(
            {
              ...data,
              id,
              createdBy: editingTx?.createdBy || state.currentMemberId,
              createdAt: editingTx?.createdAt || new Date().toISOString(),
            },
            receiptOptions
          )
        : await api.addTransaction(data, receiptOptions);
      setState(next);
      setTxModalOpen(false);
      showToast(
        id
          ? 'Операция обновлена'
          : data.type === 'income'
            ? 'Доход добавлен'
            : receiptOptions?.receiptItems?.length
              ? `Расход и чек (${receiptOptions.receiptItems.length} поз.) сохранены`
              : 'Расход добавлен'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось сохранить', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    setSaving(true);
    try {
      const next = await api.deleteTransaction(id);
      setState(next);
      setTxModalOpen(false);
      showToast('Операция удалена');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка удаления', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateMember = async (
    patch: Partial<
      Pick<FamilyMember, 'name' | 'phone' | 'color' | 'callmebotKey' | 'whatsappDigest'>
    > & {
      id: MemberId;
      newPin?: string;
    }
  ) => {
    setSaving(true);
    try {
      const next = await api.updateMember(patch);
      setState(next);
      showToast('Профиль участника обновлён');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка сохранения профиля', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleRotateToken = async (memberId: MemberId) => {
    setSaving(true);
    try {
      const next = await api.rotateMemberToken(memberId);
      setState(next);
      showToast('Создана новая ссылка доступа. Старая отключена.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка обновления ссылки', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    setSaving(true);
    try {
      const next = await api.saveSettings(patch);
      setState(next);
      showToast('Настройки сохранены');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка сохранения настроек', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestDigest = async () => {
    setSendingDigest(true);
    try {
      const res = await api.testWhatsAppDigest();
      showToast(`Сводка отправлена в WhatsApp (${res.sent} получ.)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось отправить сводку', 'err');
    } finally {
      setSendingDigest(false);
    }
  };

  const handleSwitchDemoMember = async (memberId: MemberId) => {
    const next = await api.switchDemoMember(memberId);
    setState(next);
    showToast('Профиль переключён (демо)');
  };

  const handleLogout = () => {
    clearAuthSession();
    setDemoMode(false);
    setAuthenticated(false);
    setAuthError(null);
  };

  if (!authenticated) {
    return (
      <AuthScreen
        initialError={authError}
        onAuthenticated={(nextState) => {
          setState(nextState);
          setDemoMode(false);
          setAuthenticated(true);
          setAuthError(null);
          showToast('Вход выполнен');
        }}
        onEnterDemo={async () => {
          enableDemoMode();
          setDemoMode(true);
          const demoState = await api.getState();
          setState(demoState);
          setAuthenticated(true);
        }}
      />
    );
  }

  const currentMember = state.members.find((m) => m.id === state.currentMemberId);
  const ios = isIosDevice();

  return (
    <div className="min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <Header
        familyName={state.settings.familyName}
        currentMember={currentMember}
        syncing={syncing}
        demoMode={demoMode}
        standalone={isStandalonePwa()}
        theme={theme}
        onRefresh={() => syncFromServer(false)}
        onToggleTheme={() =>
          setTheme((t) => {
            const next = t === 'dark' ? 'light' : 'dark';
            saveThemePreference(next);
            return next;
          })
        }
        onAddToHomeScreen={() => setHomeHintOpen(true)}
        onOpenProfile={() => setActiveTab('family')}
      />

      <main className="max-w-lg mx-auto px-4 pt-3.5 safe-pb">
        {activeTab !== 'family' && (
          <ScopeSwitcher
            members={state.members}
            value={budgetScope}
            onChange={handleChangeScope}
          />
        )}

        {activeTab === 'dashboard' && (
          <PullToRefresh
            enabled={!anyModalOpen}
            refreshing={syncing}
            onRefresh={() => syncFromServer(false)}
          >
            <DashboardTab
              transactions={state.transactions}
              members={state.members}
              currentMemberId={state.currentMemberId}
              memberFilter={budgetScope}
              onChangeMemberFilter={handleChangeScope}
              selectedMonthYM={selectedMonthYM}
              onChangeMonthYM={setSelectedMonthYM}
              onQuickAdd={(type, cat, qr) => openAddTransaction(type, cat, Boolean(qr))}
              onSelectTransaction={openEditTransaction}
            />
          </PullToRefresh>
        )}

        {activeTab === 'history' && (
          <HistoryTab
            transactions={state.transactions}
            members={state.members}
            memberFilter={budgetScope}
            familyName={state.settings.familyName}
            onSelectTransaction={openEditTransaction}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsTab
            transactions={state.transactions}
            members={state.members}
            memberFilter={budgetScope}
            onChangeMemberFilter={handleChangeScope}
            settings={state.settings}
            selectedMonthYM={selectedMonthYM}
            demoMode={demoMode}
            sendingDigest={sendingDigest}
            onChangeMonthYM={setSelectedMonthYM}
            onSendTestDigest={handleSendTestDigest}
          />
        )}

        {activeTab === 'family' && (
          <FamilyTab
            members={state.members}
            currentMemberId={state.currentMemberId}
            settings={state.settings}
            demoMode={demoMode}
            saving={saving}
            sendingDigest={sendingDigest}
            onUpdateMember={handleUpdateMember}
            onRotateToken={handleRotateToken}
            onSaveSettings={handleSaveSettings}
            onSendTestDigest={handleSendTestDigest}
            onSwitchDemoMember={handleSwitchDemoMember}
            onConnectionChanged={() => syncFromServer(false)}
            onAddToHomeScreen={() => setHomeHintOpen(true)}
            onLogout={handleLogout}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onAddTransaction={() => openAddTransaction('expense')}
      />

      <TransactionModal
        open={txModalOpen}
        editingTx={editingTx}
        initialType={initialType}
        initialCategory={initialCategory}
        autoScanQr={autoScanQr}
        currentMemberId={budgetScope !== 'all' ? budgetScope : state.currentMemberId}
        members={state.members}
        familyName={state.settings.familyName}
        saving={saving}
        onClose={() => setTxModalOpen(false)}
        onSave={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
      />

      {/* Подсказка по установке PWA на главный экран телефона */}
      {homeHintOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-4 overscroll-none touch-none"
          onClick={() => setHomeHintOpen(false)}
        >
          <div
            className="w-full max-w-sm app-card rounded-3xl p-5 space-y-3.5 sheet-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold">Установить как приложение на телефон</h3>
            {isStandalonePwa() ? (
              <p className="text-xs text-emerald-400 leading-relaxed">
                ✅ Приложение уже установлено и работает прямо с главного экрана!
              </p>
            ) : ios ? (
              <ol className="text-xs text-[var(--text-secondary)] space-y-2 list-decimal pl-4 leading-relaxed">
                <li>
                  Убедитесь, что открыли свою персональную ссылку из WhatsApp именно в{' '}
                  <strong className="text-[var(--text-primary)]">Safari</strong>.
                </li>
                <li>
                  Нажмите кнопку <strong className="text-[var(--text-primary)]">«Поделиться» (↑)</strong> внизу экрана Safari.
                </li>
                <li>
                  Выберите <strong className="text-[var(--text-primary)]">«На экран „Домой“»</strong> →{' '}
                  <strong className="text-[var(--text-primary)]">«Добавить»</strong>.
                </li>
              </ol>
            ) : (
              <ol className="text-xs text-[var(--text-secondary)] space-y-2 list-decimal pl-4 leading-relaxed">
                <li>
                  Откройте свою ссылку в <strong className="text-[var(--text-primary)]">Chrome</strong> (или Safari на iPhone).
                </li>
                <li>
                  Нажмите меню браузера <strong className="text-[var(--text-primary)]">⋮</strong> (или «Поделиться» ↑ на iPhone).
                </li>
                <li>
                  Выберите <strong className="text-[var(--text-primary)]">«Установить приложение»</strong> /{' '}
                  <strong className="text-[var(--text-primary)]">«На экран „Домой“»</strong>.
                </li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setHomeHintOpen(false)}
              className="w-full py-2.5 rounded-xl app-btn-primary text-xs font-semibold"
            >
              Понятно
            </button>
          </div>
        </div>
      )}

      {/* Toast-уведомление */}
      {toast && (
        <div
          role="status"
          onClick={() => setToast(null)}
          className={`fixed safe-toast-top left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-xl max-w-[92vw] text-center cursor-pointer leading-relaxed ${
            toast.type === 'err'
              ? 'bg-rose-600 text-white'
              : 'app-card text-[var(--text-primary)]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
