import { useState } from 'react';
import { ArrowRight, KeyRound, Link2, Lock, Phone, PlayCircle, ShieldCheck } from 'lucide-react';
import { api, applyInviteString, resolveApiUrl } from '../services/api';
import { AppState } from '../types';
import { hapticLight, hapticMedium } from '../utils/pwa';

interface AuthScreenProps {
  initialError?: string | null;
  onAuthenticated: (state: AppState) => void;
  onEnterDemo: () => void;
}

export function AuthScreen({ initialError, onAuthenticated, onEnterDemo }: AuthScreenProps) {
  const [mode, setMode] = useState<'pin' | 'link'>('pin');
  const [phone, setPhone] = useState('+7 ');
  const [pin, setPin] = useState('');
  const [apiUrl, setApiUrl] = useState(() => resolveApiUrl());
  const [showApiField, setShowApiField] = useState(() => !resolveApiUrl());
  const [inviteText, setInviteText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError || null);

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!apiUrl.trim()) {
      setShowApiField(true);
      setError('Укажите URL веб-приложения Google Apps Script (.../exec) или войдите по ссылке из WhatsApp.');
      return;
    }
    if (pin.trim().length < 4) {
      setError('Введите 4-значный PIN-код');
      return;
    }

    hapticMedium();
    setLoading(true);
    try {
      const state = await api.loginWithPin(phone, pin, apiUrl.trim());
      onAuthenticated(state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка входа');
    } finally {
      setLoading(false);
    }
  };

  const handleInviteLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = applyInviteString(inviteText);
    if (!parsed.ok) {
      setError('Не удалось найти ссылку приглашения с параметрами ?api=...&token=...');
      return;
    }
    hapticMedium();
    setLoading(true);
    try {
      const state = await api.getState();
      onAuthenticated(state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ссылка недействительна или устарела');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col justify-center px-4 py-8 safe-header-pt safe-nav-pb">
      <div className="w-full max-w-sm mx-auto space-y-5">
        {/* Шапка */}
        <div className="text-center space-y-2.5">
          <div className="w-18 h-18 mx-auto rounded-[22px] overflow-hidden ring-2 ring-[var(--border-highlight)] shadow-xl">
            <img src="./icon-192.png?v=1" alt="Семейный Бюджет KZ" className="w-full h-full object-cover" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Семейный Бюджет KZ</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Общий учёт доходов и расходов семьи в Google Таблице
            </p>
          </div>
        </div>

        {/* Переключатель способа входа */}
        <div className="app-well p-1 rounded-full grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setMode('pin');
              setError(null);
            }}
            className={`py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              mode === 'pin' ? 'app-segment-active' : 'text-[var(--text-secondary)]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Телефон + PIN
          </button>
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setMode('link');
              setError(null);
            }}
            className={`py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              mode === 'link' ? 'app-segment-active' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Ссылка WhatsApp
          </button>
        </div>

        {/* Форма */}
        <div className="app-card rounded-3xl p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-2xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-300 leading-relaxed">
              {error}
            </div>
          )}

          {mode === 'pin' ? (
            <form onSubmit={handlePinLogin} className="space-y-3.5">
              <label className="block space-y-1.5">
                <span className="text-[11px] font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  Номер телефона участника
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+7 700 123 45 67"
                  className="w-full h-11 app-input rounded-xl px-3.5 text-sm font-medium tabular-nums"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[11px] font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  Личный PIN-код (4–6 цифр)
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  placeholder="••••"
                  className="w-full h-11 app-input rounded-xl px-3.5 text-lg tracking-[0.4em] font-bold text-center tabular-nums"
                />
              </label>

              {showApiField ? (
                <label className="block space-y-1.5 pt-1">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    URL Google Apps Script (нужен один раз)
                  </span>
                  <input
                    type="url"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full app-input rounded-xl px-3 py-2 text-xs font-mono"
                  />
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowApiField(true)}
                  className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
                >
                  Изменить адрес Google Таблицы
                </button>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl app-btn-primary text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition disabled:opacity-50"
              >
                {loading ? 'Проверяем…' : 'Войти в бюджет'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleInviteLogin} className="space-y-3.5">
              <div className="space-y-1">
                <p className="text-xs font-semibold">Вход по персональной ссылке</p>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  Вставьте ссылку-приглашение из WhatsApp (или всё сообщение целиком) — URL таблицы и ваш доступ определятся автоматически.
                </p>
              </div>

              <textarea
                rows={3}
                value={inviteText}
                onChange={(e) => setInviteText(e.target.value)}
                placeholder="https://...github.io/.../?api=...&token=..."
                className="w-full app-input rounded-xl px-3 py-2.5 text-xs font-mono resize-none"
              />

              <button
                type="submit"
                disabled={loading || !inviteText.trim()}
                className="w-full py-3.5 rounded-2xl app-btn-primary text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition disabled:opacity-50"
              >
                {loading ? 'Подключаемся…' : 'Подключиться по ссылке'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}
        </div>

        {/* Инфо о безопасности + Демо-режим */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              hapticLight();
              onEnterDemo();
            }}
            className="w-full py-3 rounded-2xl app-card text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-2 active:scale-[0.99] transition"
          >
            <PlayCircle className="w-4 h-4 text-[var(--accent)]" />
            Открыть демо-режим (без Google Таблицы)
          </button>

          <p className="text-[11px] text-[var(--text-muted)] text-center flex items-center justify-center gap-1.5 px-2">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            Данные хранятся только в вашей личной Google Таблице
          </p>
        </div>
      </div>
    </div>
  );
}
