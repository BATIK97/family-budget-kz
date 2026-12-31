import {
  AppSettings,
  AppState,
  FamilyMember,
  FetchedReceiptDetails,
  MemberId,
  ReceiptItem,
  Transaction,
} from '../types';
import { buildGasUrlFromId, normalizePhoneDigits } from '../utils/pwa';
import { createDemoState } from './mockData';

const CACHE_KEY = 'family_budget_kz_cache_v1';
const DEMO_KEY = 'family_budget_kz_demo_v1';
const DEMO_RECEIPTS_KEY = 'family_budget_kz_demo_receipts_v1';
const DEMO_ACTIVE_KEY = 'family_budget_kz_demo_mode_v1';
const API_URL_KEY = 'family_budget_kz_api_url_v1';
const TOKEN_KEY = 'family_budget_kz_token_v1';
const API_COOKIE = 'fb_kz_api';
const TOKEN_COOKIE = 'fb_kz_token';

function getCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const prefix = name + '=';
  const parts = document.cookie.split(';');
  for (const raw of parts) {
    const p = raw.trim();
    if (p.startsWith(prefix)) {
      try {
        return decodeURIComponent(p.slice(prefix.length));
      } catch {
        return p.slice(prefix.length);
      }
    }
  }
  return '';
}

function setCookie(name: string, value: string) {
  if (typeof document === 'undefined') return;
  const secure =
    typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  if (!value) {
    document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax${secure}`;
  } else {
    document.cookie = `${name}=${encodeURIComponent(
      value
    )}; path=/; max-age=31536000; SameSite=Lax${secure}`;
  }
}

function readUrlParam(paramName: string): string {
  if (typeof window === 'undefined') return '';
  const searchParams = new URLSearchParams(window.location.search);
  const fromSearch = searchParams.get(paramName);
  if (fromSearch) return fromSearch.trim();

  if (window.location.hash && window.location.hash.includes('=')) {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const fromHash = hashParams.get(paramName);
    if (fromHash) return fromHash.trim();
  }
  return '';
}

export function resolveApiUrl(): string {
  // 1a) Короткий параметр ?s=<DEPLOY_ID> из пригласительной ссылки WhatsApp
  const fromShortId = buildGasUrlFromId(readUrlParam('s'));
  if (fromShortId) {
    localStorage.setItem(API_URL_KEY, fromShortId);
    setCookie(API_COOKIE, fromShortId);
    return fromShortId;
  }

  // 1b) Полный параметр ?api=... (обратная совместимость)
  const fromUrl = readUrlParam('api');
  if (fromUrl && /^https:\/\/script\.google\.com\//i.test(fromUrl)) {
    localStorage.setItem(API_URL_KEY, fromUrl);
    setCookie(API_COOKIE, fromUrl);
    return fromUrl;
  }

  // 2) Переменная сборки VITE_API_URL (если задана на GitHub Actions)
  const envUrl = (import.meta.env.VITE_API_URL || '').trim();
  if (envUrl) return envUrl;

  // 3) localStorage или Cookie (для переноса из Safari в iOS Home Screen PWA)
  if (typeof window !== 'undefined') {
    const fromLs = (localStorage.getItem(API_URL_KEY) || '').trim();
    if (fromLs) {
      setCookie(API_COOKIE, fromLs);
      return fromLs;
    }
    const fromCookie = getCookie(API_COOKIE).trim();
    if (fromCookie) {
      localStorage.setItem(API_URL_KEY, fromCookie);
      return fromCookie;
    }
  }
  return '';
}

export function resolveAuthToken(): string {
  const fromUrl = readUrlParam('t') || readUrlParam('token') || readUrlParam('key');
  if (fromUrl.length >= 16) {
    localStorage.setItem(TOKEN_KEY, fromUrl);
    setCookie(TOKEN_COOKIE, fromUrl);
    localStorage.removeItem(DEMO_ACTIVE_KEY);
    return fromUrl;
  }
  if (typeof window !== 'undefined') {
    const fromLs = (localStorage.getItem(TOKEN_KEY) || '').trim();
    if (fromLs.length >= 16) {
      setCookie(TOKEN_COOKIE, fromLs);
      return fromLs;
    }
    const fromCookie = getCookie(TOKEN_COOKIE).trim();
    if (fromCookie.length >= 16) {
      localStorage.setItem(TOKEN_KEY, fromCookie);
      return fromCookie;
    }
  }
  return '';
}

export function saveApiUrl(url: string) {
  const cleaned = url.trim();
  if (cleaned) {
    localStorage.setItem(API_URL_KEY, cleaned);
    setCookie(API_COOKIE, cleaned);
  } else {
    localStorage.removeItem(API_URL_KEY);
    setCookie(API_COOKIE, '');
  }
}

export function saveAuthToken(token: string) {
  const cleaned = token.trim();
  if (cleaned) {
    localStorage.setItem(TOKEN_KEY, cleaned);
    setCookie(TOKEN_COOKIE, cleaned);
    localStorage.removeItem(DEMO_ACTIVE_KEY);
  } else {
    localStorage.removeItem(TOKEN_KEY);
    setCookie(TOKEN_COOKIE, '');
  }
}

export function clearAuthSession() {
  saveAuthToken('');
  localStorage.removeItem(DEMO_ACTIVE_KEY);
  // Убираем ?t=... / ?token=... из URL при явном выходе, чтобы не вошло обратно автоматически
  if (typeof window !== 'undefined' && window.history?.replaceState) {
    const url = new URL(window.location.href);
    url.searchParams.delete('t');
    url.searchParams.delete('token');
    url.searchParams.delete('key');
    window.history.replaceState({}, '', url.toString());
  }
}

export function enableDemoMode() {
  localStorage.setItem(DEMO_ACTIVE_KEY, '1');
}

export function disableDemoMode() {
  localStorage.removeItem(DEMO_ACTIVE_KEY);
}

export function isDemoModeActive(): boolean {
  if (typeof window === 'undefined') return false;
  if (resolveApiUrl() && resolveAuthToken()) return false;
  return localStorage.getItem(DEMO_ACTIVE_KEY) === '1';
}

export function hasRealCredentials(): boolean {
  return Boolean(resolveApiUrl() && resolveAuthToken().length >= 16);
}

export function applyInviteString(raw: string): { ok: boolean; apiUrl: string; token: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, apiUrl: '', token: '' };

  // Извлекаем первую URL-ссылку, если вставили всё сообщение из WhatsApp целиком
  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
  const candidate = urlMatch ? urlMatch[0] : trimmed;

  try {
    const u = new URL(candidate);
    const shortIdUrl = buildGasUrlFromId(u.searchParams.get('s') || '');
    const apiParam = shortIdUrl || (u.searchParams.get('api') || '').trim();
    const tokenParam = (
      u.searchParams.get('t') ||
      u.searchParams.get('token') ||
      u.searchParams.get('key') ||
      ''
    ).trim();
    if (apiParam) saveApiUrl(apiParam);
    if (tokenParam.length >= 16) saveAuthToken(tokenParam);
    return {
      ok: Boolean(tokenParam.length >= 16 && (apiParam || resolveApiUrl())),
      apiUrl: apiParam || resolveApiUrl(),
      token: tokenParam,
    };
  } catch {
    if (trimmed.length >= 16 && !trimmed.includes(' ')) {
      saveAuthToken(trimmed);
      return { ok: Boolean(resolveApiUrl()), apiUrl: resolveApiUrl(), token: trimmed };
    }
    return { ok: false, apiUrl: '', token: '' };
  }
}

export function loadCachedState(): AppState | null {
  try {
    const key = isDemoModeActive() ? DEMO_KEY : CACHE_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as AppState;
  } catch {
    return null;
  }
}

export function saveCachedState(state: AppState) {
  try {
    const key = isDemoModeActive() ? DEMO_KEY : CACHE_KEY;
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function getDemoState(): AppState {
  const cached = loadCachedState();
  if (cached) return cached;
  const fresh = createDemoState();
  saveCachedState(fresh);
  return fresh;
}

function getDemoReceiptsMap(): Record<string, ReceiptItem[]> {
  try {
    const raw = localStorage.getItem(DEMO_RECEIPTS_KEY);
    if (raw) return JSON.parse(raw) as Record<string, ReceiptItem[]>;
  } catch {
    // ignore
  }
  return {
    demo_3: [
      { name: 'Молоко Простоквашино 2.5% 930мл', quantity: 2, price: 645, sum: 1290 },
      { name: 'Филе куриное охлаждённое (кг)', quantity: 1.4, price: 2450, sum: 3430 },
      { name: 'Овощи и фрукты сезонные', quantity: 1, price: 8930, sum: 8930 },
      { name: 'Сыр, хлеб и бакалея', quantity: 1, price: 14800, sum: 14800 },
    ],
  };
}

function saveDemoReceiptItems(txId: string, items: ReceiptItem[]) {
  try {
    const map = getDemoReceiptsMap();
    if (items.length > 0) map[txId] = items;
    else delete map[txId];
    localStorage.setItem(DEMO_RECEIPTS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function sortTransactions(list: Transaction[]): Transaction[] {
  return list.slice().sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.createdAt < b.createdAt ? 1 : -1;
  });
}

async function callGasApi<T>(
  action: string,
  data: Record<string, unknown> = {},
  options?: { skipToken?: boolean; apiUrlOverride?: string }
): Promise<T> {
  const apiUrl = (options?.apiUrlOverride || resolveApiUrl()).trim();
  if (!apiUrl) {
    throw new Error('Не указан URL Google Apps Script');
  }

  const token = options?.skipToken ? '' : resolveAuthToken();

  // text/plain — обходит CORS preflight OPTIONS, который не поддерживается Google Apps Script
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action,
      token,
      data,
    }),
  });

  if (!response.ok) {
    throw new Error(`Ошибка сервера (${response.status})`);
  }

  const json = await response.json();
  if (!json.ok) {
    const err = new Error(json.error || 'Неизвестная ошибка сервера') as Error & { code?: number };
    err.code = json.code;
    throw err;
  }
  return json.data as T;
}

export const api = {
  async loginWithPin(phone: string, pin: string, apiUrlOverride?: string): Promise<AppState> {
    if (apiUrlOverride) {
      saveApiUrl(apiUrlOverride);
    }
    const res = await callGasApi<{ token: string; state: AppState }>(
      'loginWithPin',
      { phone: normalizePhoneDigits(phone), pin: pin.trim() },
      { skipToken: true, apiUrlOverride }
    );
    saveAuthToken(res.token);
    saveCachedState(res.state);
    return res.state;
  },

  async getState(): Promise<AppState> {
    if (isDemoModeActive()) {
      return getDemoState();
    }
    const state = await callGasApi<AppState>('getState');
    saveCachedState(state);
    return state;
  },

  async fetchReceiptDetails(receiptUrl: string): Promise<FetchedReceiptDetails> {
    if (isDemoModeActive()) {
      return {
        available: true,
        provider: 'demo-ofd',
        merchantName: 'MAGNUM CASH&CARRY (Демо)',
        items: [
          { name: 'Молоко 2.5% 1л', quantity: 2, price: 620, sum: 1240 },
          { name: 'Хлеб пшеничный нарезной', quantity: 1, price: 260, sum: 260 },
          { name: 'Яйцо куриное С1 (10 шт)', quantity: 1, price: 890, sum: 890 },
        ],
      };
    }
    return callGasApi<FetchedReceiptDetails>('fetchReceiptDetails', { receiptUrl });
  },

  async getReceiptItems(txId: string): Promise<{ items: ReceiptItem[]; fileUrl: string }> {
    if (isDemoModeActive()) {
      const map = getDemoReceiptsMap();
      return { items: map[txId] || [], fileUrl: '' };
    }
    return callGasApi<{ items: ReceiptItem[]; fileUrl: string }>('getReceiptItems', { txId });
  },

  async addTransaction(
    tx: Omit<Transaction, 'id' | 'createdBy' | 'createdAt'>,
    receiptOptions?: { receiptItems?: ReceiptItem[]; saveReceiptFile?: boolean }
  ): Promise<AppState> {
    const items = receiptOptions?.receiptItems || [];
    if (isDemoModeActive()) {
      const state = getDemoState();
      const id = 'tx_' + Date.now();
      if (items.length > 0) saveDemoReceiptItems(id, items);
      const newTx: Transaction = {
        ...tx,
        id,
        receiptItemsCount: items.length,
        createdBy: state.currentMemberId,
        createdAt: new Date().toISOString(),
      };
      const next: AppState = {
        ...state,
        transactions: sortTransactions([newTx, ...state.transactions]),
      };
      saveCachedState(next);
      return next;
    }
    const state = await callGasApi<AppState>('addTransaction', {
      ...(tx as unknown as Record<string, unknown>),
      receiptItems: items,
      saveReceiptFile: receiptOptions?.saveReceiptFile !== false,
    });
    saveCachedState(state);
    return state;
  },

  async updateTransaction(
    tx: Transaction,
    receiptOptions?: { receiptItems?: ReceiptItem[]; saveReceiptFile?: boolean }
  ): Promise<AppState> {
    if (isDemoModeActive()) {
      const state = getDemoState();
      if (receiptOptions?.receiptItems) {
        saveDemoReceiptItems(tx.id, receiptOptions.receiptItems);
      }
      const updatedTx: Transaction = {
        ...tx,
        receiptItemsCount: receiptOptions?.receiptItems
          ? receiptOptions.receiptItems.length
          : tx.receiptItemsCount,
      };
      const next: AppState = {
        ...state,
        transactions: sortTransactions(
          state.transactions.map((item) => (item.id === tx.id ? updatedTx : item))
        ),
      };
      saveCachedState(next);
      return next;
    }
    const payload: Record<string, unknown> = {
      ...(tx as unknown as Record<string, unknown>),
    };
    if (receiptOptions?.receiptItems !== undefined) {
      payload.receiptItems = receiptOptions.receiptItems;
      payload.saveReceiptFile = receiptOptions.saveReceiptFile !== false;
    }
    const state = await callGasApi<AppState>('updateTransaction', payload);
    saveCachedState(state);
    return state;
  },

  async deleteTransaction(id: string): Promise<AppState> {
    if (isDemoModeActive()) {
      const state = getDemoState();
      const next: AppState = {
        ...state,
        transactions: state.transactions.filter((item) => item.id !== id),
      };
      saveCachedState(next);
      return next;
    }
    const state = await callGasApi<AppState>('deleteTransaction', { id });
    saveCachedState(state);
    return state;
  },

  async updateMember(
    patch: Partial<Pick<FamilyMember, 'name' | 'phone' | 'color' | 'callmebotKey' | 'whatsappDigest'>> & {
      id: MemberId;
      newPin?: string;
    }
  ): Promise<AppState> {
    if (isDemoModeActive()) {
      const state = getDemoState();
      const next: AppState = {
        ...state,
        members: state.members.map((m) =>
          m.id === patch.id
            ? {
                ...m,
                name: patch.name !== undefined ? patch.name : m.name,
                phone: patch.phone !== undefined ? normalizePhoneDigits(patch.phone) : m.phone,
                color: patch.color !== undefined ? patch.color : m.color,
                callmebotKey:
                  patch.callmebotKey !== undefined ? patch.callmebotKey : m.callmebotKey,
                whatsappDigest:
                  patch.whatsappDigest !== undefined ? patch.whatsappDigest : m.whatsappDigest,
                hasPin: patch.newPin ? true : m.hasPin,
              }
            : m
        ),
      };
      saveCachedState(next);
      return next;
    }
    const state = await callGasApi<AppState>(
      'updateMember',
      patch as unknown as Record<string, unknown>
    );
    saveCachedState(state);
    return state;
  },

  async rotateMemberToken(memberId: MemberId): Promise<AppState> {
    if (isDemoModeActive()) {
      const state = getDemoState();
      const fake = 'demo_tok_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      const next: AppState = {
        ...state,
        members: state.members.map((m) =>
          m.id === memberId ? { ...m, accessToken: fake.slice(0, 32) } : m
        ),
      };
      saveCachedState(next);
      return next;
    }
    const res = await callGasApi<{
      rotatedMemberId: MemberId;
      newToken: string;
      state: AppState;
    }>('rotateMemberToken', { memberId });
    if (res.rotatedMemberId === res.state.currentMemberId && res.newToken) {
      saveAuthToken(res.newToken);
    }
    saveCachedState(res.state);
    return res.state;
  },

  async saveSettings(patch: Partial<AppSettings>): Promise<AppState> {
    if (isDemoModeActive()) {
      const state = getDemoState();
      const next: AppState = {
        ...state,
        settings: { ...state.settings, ...patch },
      };
      saveCachedState(next);
      return next;
    }
    const state = await callGasApi<AppState>(
      'saveSettings',
      patch as unknown as Record<string, unknown>
    );
    saveCachedState(state);
    return state;
  },

  async switchDemoMember(memberId: MemberId): Promise<AppState> {
    const state = getDemoState();
    const next: AppState = { ...state, currentMemberId: memberId };
    saveCachedState(next);
    return next;
  },

  async testWhatsAppDigest(): Promise<{ sent: number; total?: number }> {
    if (isDemoModeActive()) {
      return { sent: 0, total: 0 };
    }
    return callGasApi<{ sent: number; total?: number }>('testWhatsAppDigest');
  },
};
