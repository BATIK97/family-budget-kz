import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  QrCode,
  ReceiptText,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_MAP,
  DEFAULT_EXPENSE_CATEGORY,
  DEFAULT_INCOME_CATEGORY,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
} from '../constants/categories';
import { api } from '../services/api';
import {
  CategoryId,
  FamilyMember,
  MemberId,
  ReceiptItem,
  Transaction,
  TransactionType,
} from '../types';
import { formatDateRu, formatTenge, getTodayISO } from '../utils/format';
import { hapticLight, hapticMedium, openExternalUrl } from '../utils/pwa';
import { downloadReceiptTextFile, parseKazakhstanReceiptQR } from '../utils/qrParser';
import { CategoryIcon } from './CategoryIcon';
import { WebQrScannerModal } from './WebQrScannerModal';

interface TransactionModalProps {
  open: boolean;
  editingTx: Transaction | null;
  initialType?: TransactionType;
  initialCategory?: CategoryId;
  autoScanQr?: boolean;
  currentMemberId: MemberId;
  members: FamilyMember[];
  familyName: string;
  saving: boolean;
  onClose: () => void;
  onSave: (
    data: Omit<Transaction, 'id' | 'createdBy' | 'createdAt'>,
    id?: string,
    receiptOptions?: { receiptItems?: ReceiptItem[]; saveReceiptFile?: boolean }
  ) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function TransactionModal({
  open,
  editingTx,
  initialType = 'expense',
  initialCategory,
  autoScanQr = false,
  currentMemberId,
  members,
  familyName,
  saving,
  onClose,
  onSave,
  onDelete,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>(initialType);
  const [category, setCategory] = useState<CategoryId>(
    initialCategory || (initialType === 'income' ? DEFAULT_INCOME_CATEGORY : DEFAULT_EXPENSE_CATEGORY)
  );
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [memberId, setMemberId] = useState<MemberId>(currentMemberId);
  const [title, setTitle] = useState('');
  const [vendor, setVendor] = useState('');
  const [comment, setComment] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [receiptFileUrl, setReceiptFileUrl] = useState('');
  const [receiptItems, setReceiptItems] = useState<ReceiptItem[]>([]);
  const [receiptItemsDirty, setReceiptItemsDirty] = useState(false);
  const [saveReceiptFile, setSaveReceiptFile] = useState(true);
  const [itemsExpanded, setItemsExpanded] = useState(true);
  const [fetchingReceipt, setFetchingReceipt] = useState(false);
  const [receiptNote, setReceiptNote] = useState<string | null>(null);

  const [webScannerOpen, setWebScannerOpen] = useState(false);
  const [qrStatus, setQrStatus] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setQrStatus(null);
    setReceiptNote(null);
    setFetchingReceipt(false);
    setWebScannerOpen(false);
    setSaveReceiptFile(true);
    setItemsExpanded(true);
    setReceiptItemsDirty(false);

    if (editingTx) {
      setType(editingTx.type);
      setCategory(editingTx.category);
      setAmount(editingTx.amount ? String(editingTx.amount) : '');
      setDate(editingTx.date || getTodayISO());
      setMemberId(editingTx.memberId);
      setTitle(editingTx.title || '');
      setVendor(editingTx.vendor || '');
      setComment(editingTx.comment || '');
      setReceiptUrl(editingTx.receiptUrl || '');
      setReceiptFileUrl(editingTx.receiptFileUrl || '');
      setReceiptItems([]);

      if (editingTx.receiptItemsCount && editingTx.receiptItemsCount > 0) {
        let cancelled = false;
        setFetchingReceipt(true);
        api
          .getReceiptItems(editingTx.id)
          .then((res) => {
            if (cancelled) return;
            setReceiptItems(res.items || []);
            if (res.fileUrl) setReceiptFileUrl(res.fileUrl);
          })
          .catch(() => undefined)
          .finally(() => {
            if (!cancelled) setFetchingReceipt(false);
          });
        return () => {
          cancelled = true;
        };
      }
    } else {
      const nextType = initialType;
      setType(nextType);
      setCategory(
        initialCategory ||
          (nextType === 'income' ? DEFAULT_INCOME_CATEGORY : DEFAULT_EXPENSE_CATEGORY)
      );
      setAmount('');
      setDate(getTodayISO());
      setMemberId(currentMemberId);
      setTitle('');
      setVendor('');
      setComment('');
      setReceiptUrl('');
      setReceiptFileUrl('');
      setReceiptItems([]);
      if (autoScanQr) {
        setTimeout(() => setWebScannerOpen(true), 120);
      }
    }
  }, [open, editingTx, initialType, initialCategory, autoScanQr, currentMemberId]);

  if (!open) return null;

  const categoriesList = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleSwitchType = (nextType: TransactionType) => {
    if (nextType === type) return;
    hapticLight();
    setType(nextType);
    setCategory(nextType === 'income' ? DEFAULT_INCOME_CATEGORY : DEFAULT_EXPENSE_CATEGORY);
  };

  const fetchItemsFromOfd = async (urlToFetch: string, alreadyHasAmount: boolean, alreadyHasDate: boolean) => {
    if (!urlToFetch) return;
    setFetchingReceipt(true);
    setReceiptNote(null);
    try {
      const details = await api.fetchReceiptDetails(urlToFetch);
      if (details.merchantName) {
        setVendor((prev) => (prev.trim() ? prev : details.merchantName || ''));
      }
      if (details.date && !alreadyHasDate) {
        setDate(details.date);
      }
      if (details.totalSum && details.totalSum > 0 && !alreadyHasAmount) {
        setAmount(String(details.totalSum));
      }
      if (details.items && details.items.length > 0) {
        setReceiptItems(details.items);
        setReceiptItemsDirty(true);
        setItemsExpanded(true);
        setReceiptNote(null);
      } else if (details.reason) {
        setReceiptNote(details.reason);
      }
    } catch (err) {
      setReceiptNote(
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить перечень покупок (сумма и дата из QR сохранены)'
      );
    } finally {
      setFetchingReceipt(false);
    }
  };

  const applyQrString = (raw: string) => {
    const parsed = parseKazakhstanReceiptQR(raw);
    if (!parsed) {
      setQrStatus('Не удалось распознать параметры ОФД РК в QR-коде');
      return;
    }
    hapticMedium();
    setType('expense');
    if (parsed.amount !== null) {
      setAmount(String(parsed.amount));
    }
    if (parsed.date) {
      setDate(parsed.date);
    }
    if (parsed.receiptUrl) {
      setReceiptUrl(parsed.receiptUrl);
    }
    const parts: string[] = [];
    if (parsed.amount !== null) parts.push(formatTenge(parsed.amount));
    if (parsed.date) parts.push(formatDateRu(parsed.date));
    setQrStatus(
      `Чек распознан${parsed.ofdHost ? ` (${parsed.ofdHost})` : ''}${
        parts.length > 0 ? `: ${parts.join(' · ')}` : ''
      }`
    );

    if (parsed.receiptUrl) {
      fetchItemsFromOfd(parsed.receiptUrl, parsed.amount !== null, Boolean(parsed.date));
    }
  };

  const handleDownloadReceiptTxt = () => {
    if (receiptItems.length === 0) return;
    hapticLight();
    const mem = members.find((m) => m.id === memberId);
    const cat = CATEGORY_MAP[category];
    const numAmount = parseFloat(amount.replace(/\s+/g, '').replace(',', '.')) || 0;
    downloadReceiptTextFile({
      familyName,
      date: date || getTodayISO(),
      vendor: vendor.trim(),
      title: title.trim(),
      memberName: mem?.name || '',
      categoryLabel: cat ? `${cat.emoji} ${cat.label}` : category,
      totalAmount: numAmount,
      receiptUrl: receiptUrl.trim(),
      items: receiptItems,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount.replace(/\s+/g, '').replace(',', '.'));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return;
    }
    hapticMedium();
    const receiptOpts =
      !editingTx || receiptItemsDirty
        ? { receiptItems, saveReceiptFile }
        : undefined;
    await onSave(
      {
        type,
        date: date || getTodayISO(),
        category,
        amount: Math.round(numAmount * 100) / 100,
        memberId,
        title: title.trim(),
        vendor: vendor.trim(),
        comment: comment.trim(),
        receiptUrl: receiptUrl.trim(),
        receiptFileUrl: receiptFileUrl.trim() || undefined,
      },
      editingTx?.id,
      receiptOpts
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs overscroll-none touch-none">
      <div className="w-full max-w-lg h-[90dvh] sm:h-[710px] sm:max-h-[90dvh] flex flex-col overflow-hidden app-sheet rounded-t-3xl sm:rounded-3xl sm:border sm:border-[var(--border-subtle)] sheet-enter">
        {/* Верхняя фиксированная зона */}
        <div className="shrink-0 px-4 pt-2.5 pb-3 border-b border-[var(--border-subtle)] space-y-2.5">
          <div className="app-grabber" />

          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">
              {editingTx ? 'Редактировать операцию' : 'Новая операция'}
            </h2>
            <div className="flex items-center gap-1.5">
              {type === 'expense' && (
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setWebScannerOpen(true);
                  }}
                  className="px-2.5 py-1.5 rounded-full app-pill-accent text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition"
                >
                  <QrCode className="w-4 h-4" />
                  Чек QR
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full app-icon-btn flex items-center justify-center text-[var(--text-secondary)]"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Переключатель Расход / Доход */}
          <div className="app-well p-1 rounded-full grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => handleSwitchType('expense')}
              className={`py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                type === 'expense'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Расход
            </button>
            <button
              type="button"
              onClick={() => handleSwitchType('income')}
              className={`py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                type === 'income'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Доход
            </button>
          </div>

          {/* Сетка категорий */}
          <div className={type === 'income' ? 'grid grid-cols-3 gap-1.5' : 'grid grid-cols-4 gap-1.5'}>
            {categoriesList.map((c) => {
              const selected = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setCategory(c.id);
                  }}
                  className={`px-1 py-1.5 rounded-xl flex flex-col items-center gap-1 text-center transition border ${
                    selected
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] shadow-sm'
                      : 'app-well border-transparent text-[var(--text-secondary)]'
                  }`}
                >
                  <CategoryIcon category={c.id} className={`w-4 h-4 ${selected ? c.textClass : ''}`} />
                  <span className="text-[10px] font-medium leading-tight truncate w-full">
                    {c.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Прокручиваемая часть формы */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 py-3 space-y-3">
            {qrStatus && (
              <div className="px-3 py-2 rounded-xl app-pill-accent text-xs font-medium flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  {qrStatus}
                </span>
                {receiptUrl && (
                  <button
                    type="button"
                    onClick={() => openExternalUrl(receiptUrl)}
                    className="underline shrink-0 inline-flex items-center gap-0.5"
                  >
                    Чек <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {/* Сумма и Дата */}
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block min-w-0 space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  Сумма (₸) *
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  required
                  autoFocus={!editingTx}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="15 000"
                  className="w-full min-w-0 h-11 app-input rounded-xl px-3 text-base font-bold tabular-nums"
                />
              </label>

              <label className="block min-w-0 space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">Дата</span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-w-0 max-w-full h-11 appearance-none app-input rounded-xl px-3 text-sm tabular-nums"
                />
              </label>
            </div>

            {/* Участник семьи */}
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                {type === 'income' ? 'Кто получил доход' : 'Кто потратил'}
              </span>
              <div className="grid grid-cols-2 gap-2">
                {members.map((m) => {
                  const selected = memberId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setMemberId(m.id);
                      }}
                      className={`py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition border ${
                        selected
                          ? 'app-segment-active'
                          : 'app-well border-transparent text-[var(--text-secondary)]'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: m.color }}
                      />
                      <span className="truncate">{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Название и Магазин/Источник */}
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Описание (необязательно)
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  type === 'income'
                    ? 'Например: Зарплата за первую половину'
                    : 'Например: Продукты на неделю'
                }
                className="w-full app-input rounded-xl px-3 py-2 text-sm"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  {type === 'income' ? 'Источник' : 'Магазин / место'}
                </span>
                <input
                  type="text"
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder={type === 'income' ? 'Kaspi / Работа' : 'Magnum / Small'}
                  className="w-full app-input rounded-xl px-3 py-2 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  Комментарий
                </span>
                <input
                  type="text"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Заметка"
                  className="w-full app-input rounded-xl px-3 py-2 text-sm"
                />
              </label>
            </div>

            {fetchingReceipt && (
              <div className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)] shrink-0" />
                <span>Загружаем перечень покупок с ОФД…</span>
              </div>
            )}

            {receiptNote && !fetchingReceipt && receiptItems.length === 0 && (
              <div className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] text-[11px] text-[var(--text-secondary)] leading-relaxed">
                {receiptNote}
              </div>
            )}

            {receiptItems.length > 0 && (
              <div className="rounded-2xl app-card p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setItemsExpanded((v) => !v)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-left"
                  >
                    <ReceiptText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span>Перечень покупок ({receiptItems.length} поз.)</span>
                    {itemsExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadReceiptTxt}
                    className="px-2.5 py-1 rounded-full app-pill-accent text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95 transition shrink-0"
                    title="Скачать список покупок отдельным файлом .txt"
                  >
                    <Download className="w-3 h-3" />
                    .txt
                  </button>
                </div>

                {itemsExpanded && (
                  <div className="max-h-40 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl app-well px-2.5 py-1">
                    {receiptItems.map((it, idx) => (
                      <div
                        key={idx}
                        className="py-1.5 flex items-start justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-medium leading-snug break-words">{it.name}</div>
                          <div className="text-[10px] text-[var(--text-secondary)] tabular-nums">
                            {it.quantity} × {formatTenge(it.price)}
                          </div>
                        </div>
                        <div className="font-semibold shrink-0 tabular-nums">
                          {formatTenge(it.sum)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                  <label className="flex items-center gap-2 text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveReceiptFile}
                      onChange={(e) => {
                        setSaveReceiptFile(e.target.checked);
                        setReceiptItemsDirty(true);
                      }}
                      className="w-4 h-4 accent-emerald-500"
                    />
                    <span>Сохранить файлом в Google Диск</span>
                  </label>

                  {receiptFileUrl && (
                    <button
                      type="button"
                      onClick={() => openExternalUrl(receiptFileUrl)}
                      className="text-[var(--accent)] font-semibold inline-flex items-center gap-1 shrink-0 hover:underline"
                    >
                      <FileText className="w-3 h-3" />
                      Файл
                    </button>
                  )}
                </div>
              </div>
            )}

            {receiptUrl && (
              <div className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-[var(--bg-elevated)]">
                <button
                  type="button"
                  onClick={() => openExternalUrl(receiptUrl)}
                  className="text-[var(--accent)] truncate inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Чек ОФД прикреплён</span>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  {receiptItems.length === 0 && !fetchingReceipt && (
                    <button
                      type="button"
                      onClick={() => fetchItemsFromOfd(receiptUrl, Boolean(amount), Boolean(date))}
                      className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
                    >
                      Загрузить товары
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setReceiptUrl('');
                      setReceiptFileUrl('');
                      setReceiptItems([]);
                      setReceiptItemsDirty(true);
                    }}
                    className="text-[var(--text-secondary)] hover:text-rose-400"
                  >
                    Убрать
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Нижние кнопки */}
          <div className="shrink-0 flex items-center gap-2 px-4 pt-2.5 safe-modal-pb border-t border-[var(--border-subtle)] bg-[var(--bg-sheet)]">
            {editingTx && onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  if (!confirmDelete) {
                    setConfirmDelete(true);
                    hapticLight();
                    return;
                  }
                  await onDelete(editingTx.id);
                }}
                className={`px-3.5 py-3 rounded-2xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 ${
                  confirmDelete ? 'bg-rose-600 text-white' : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                <Trash2 className="w-4 h-4" />
                {confirmDelete ? 'Точно?' : ''}
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-2xl app-btn-primary text-sm font-semibold active:scale-[0.99] transition disabled:opacity-50"
            >
              {saving
                ? 'Сохраняем…'
                : editingTx
                  ? 'Сохранить изменения'
                  : type === 'income'
                    ? 'Добавить доход'
                    : 'Добавить расход'}
            </button>
          </div>
        </form>
      </div>

      <WebQrScannerModal
        open={webScannerOpen}
        onClose={() => setWebScannerOpen(false)}
        onDetected={(qrText) => {
          setWebScannerOpen(false);
          applyQrString(qrText);
        }}
      />
    </div>
  );
}
