import { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  Database,
  KeyRound,
  LogOut,
  MessageCircle,
  RefreshCcw,
  Save,
  Send,
  Shield,
  Smartphone,
  Users,
} from 'lucide-react';
import { DIGEST_DAY_OPTIONS, MEMBER_COLOR_PRESETS } from '../constants/categories';
import {
  api,
  applyInviteString,
  isValidGasExecUrl,
  normalizeGasExecUrl,
  resolveApiUrl,
  resolveApiUrlInfo,
  resolveAuthToken,
  saveApiUrl,
  saveAuthToken,
} from '../services/api';
import { AppSettings, DigestDay, FamilyMember, MemberId } from '../types';
import {
  buildMemberInviteLink,
  buildWhatsAppUrl,
  formatPhoneDisplay,
  hapticLight,
  hapticMedium,
  isStandalonePwa,
  openExternalUrl,
} from '../utils/pwa';

interface FamilyTabProps {
  members: FamilyMember[];
  currentMemberId: MemberId;
  settings: AppSettings;
  demoMode: boolean;
  saving: boolean;
  sendingDigest: boolean;
  onUpdateMember: (
    patch: Partial<Pick<FamilyMember, 'name' | 'phone' | 'color' | 'callmebotKey' | 'whatsappDigest'>> & {
      id: MemberId;
      newPin?: string;
    }
  ) => Promise<void>;
  onRotateToken: (memberId: MemberId) => Promise<void>;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSendTestDigest: () => Promise<void>;
  onSwitchDemoMember: (memberId: MemberId) => Promise<void>;
  onConnectionChanged: () => void;
  onAddToHomeScreen: () => void;
  onLogout: () => void;
}

export function FamilyTab({
  members,
  currentMemberId,
  settings,
  demoMode,
  saving,
  sendingDigest,
  onUpdateMember,
  onRotateToken,
  onSaveSettings,
  onSendTestDigest,
  onSwitchDemoMember,
  onConnectionChanged,
  onAddToHomeScreen,
  onLogout,
}: FamilyTabProps) {
  const currentMember = members.find((m) => m.id === currentMemberId);
  const isAdmin = currentMember?.role === 'admin';
  const standalone = isStandalonePwa();

  const [familyName, setFamilyName] = useState(settings.familyName);
  const [digestEnabled, setDigestEnabled] = useState(settings.digestEnabled);
  const [digestDay, setDigestDay] = useState<DigestDay>(settings.digestDay);
  const [digestHour, setDigestHour] = useState<number>(settings.digestHour);

  const apiInfo = resolveApiUrlInfo();
  const apiUrl = apiInfo.url;
  const apiUrlValid = isValidGasExecUrl(apiUrl);

  const [showConnection, setShowConnection] = useState(() => !demoMode && !apiUrlValid);
  const [invitePaste, setInvitePaste] = useState('');
  const [apiUrlInput, setApiUrlInput] = useState(() => resolveApiUrl());
  const [tokenInput, setTokenInput] = useState(() => resolveAuthToken());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmRotateId, setConfirmRotateId] = useState<MemberId | null>(null);
  const [pingResult, setPingResult] = useState<{ ok: boolean; detail: string } | null>(null);
  const [pinging, setPinging] = useState(false);

  useEffect(() => {
    setFamilyName(settings.familyName);
    setDigestEnabled(settings.digestEnabled);
    setDigestDay(settings.digestDay);
    setDigestHour(settings.digestHour);
  }, [settings]);

  const handleCopyInvite = async (member: FamilyMember) => {
    if (!member.accessToken) return;
    const link = buildMemberInviteLink(
      apiUrl || 'https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec',
      member.accessToken,
      settings.webAppUrl
    );
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      hapticLight();
      setCopiedId(member.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleSendWhatsAppInvite = (member: FamilyMember) => {
    if (!member.accessToken) return;
    const link = buildMemberInviteLink(
      apiUrl || 'https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec',
      member.accessToken,
      settings.webAppUrl
    );
    if (!link) return;
    const text = [
      `Привет! Вот твоя личная ссылка для входа в «${settings.familyName || 'Семейный бюджет'}»:`,
      link,
      '',
      'Как установить как приложение на телефон:',
      '• iPhone: открой ссылку в Safari → «Поделиться» (↑) → «На экран „Домой“»',
      '• Android: открой в Chrome → меню (⋮) → «Добавить на главный экран»',
    ].join('\n');
    hapticMedium();
    openExternalUrl(buildWhatsAppUrl(text, member.phone));
  };

  const handleSaveConnection = () => {
    setPingResult(null);
    if (invitePaste.trim()) {
      applyInviteString(invitePaste);
      setApiUrlInput(resolveApiUrl());
      setTokenInput(resolveAuthToken());
      setInvitePaste('');
    } else {
      const normalized = normalizeGasExecUrl(apiUrlInput);
      saveApiUrl(normalized);
      saveAuthToken(tokenInput);
      setApiUrlInput(normalized);
    }
    hapticMedium();
    onConnectionChanged();
  };

  const settingsDirty =
    familyName.trim() !== settings.familyName ||
    digestEnabled !== settings.digestEnabled ||
    digestDay !== settings.digestDay ||
    digestHour !== settings.digestHour;

  return (
    <div className="space-y-4">
      {/* Карточка текущего пользователя */}
      <section className="rounded-3xl app-hero-card text-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-full flex items-center justify-center text-base font-bold text-slate-950 shrink-0 shadow-md"
              style={{ backgroundColor: currentMember?.color || '#38bdf8' }}
            >
              {(currentMember?.name || 'У').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[var(--hero-muted)]">Вы вошли как</div>
              <div className="text-base font-bold truncate">{currentMember?.name || 'Участник'}</div>
              <div className="text-[11px] text-[var(--hero-subtle)] tabular-nums">
                {currentMember?.phone ? formatPhoneDisplay(currentMember.phone) : 'Телефон не указан'}
                {' • '}
                {isAdmin ? 'Администратор' : 'Участник'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticLight();
              onLogout();
            }}
            className="px-3 py-2 rounded-full bg-white/10 hover:bg-white/18 border border-white/12 text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Выйти
          </button>
        </div>

        {/* В демо-режиме можно быстро переключаться между 2 участниками */}
        {demoMode && (
          <div className="pt-2.5 border-t border-[var(--hero-divider)] flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--hero-muted)]">Демо: переключить профиль</span>
            <div className="flex gap-1.5">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSwitchDemoMember(m.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                    m.id === currentMemberId
                      ? 'bg-white text-slate-900'
                      : 'bg-white/12 text-white/80'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Название семьи */}
      <section className="app-card rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Users className="w-4 h-4 text-[var(--accent)]" />
          Общие настройки семьи
        </h3>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Название в шапке приложения
          </span>
          <input
            type="text"
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
            placeholder="Семейный бюджет"
            className="w-full app-input rounded-xl px-3 py-2 text-sm"
          />
        </label>
      </section>

      {/* Участники и приглашения в WhatsApp */}
      <section className="space-y-3">
        <div className="px-1">
          <h3 className="text-sm font-semibold">Участники (2) и доступ через WhatsApp</h3>
          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            Настройте имена, телефоны, PIN-коды и отправьте супругу(е) персональную ссылку в WhatsApp
          </p>
        </div>

        {members.map((m) => {
          const canEdit = isAdmin || m.id === currentMemberId;
          return (
            <MemberEditorCard
              key={m.id}
              member={m}
              isSelf={m.id === currentMemberId}
              canEdit={canEdit}
              demoMode={demoMode}
              saving={saving}
              copied={copiedId === m.id}
              confirmRotate={confirmRotateId === m.id}
              onSave={(patch) => onUpdateMember({ ...patch, id: m.id })}
              onSendWhatsApp={() => handleSendWhatsAppInvite(m)}
              onCopyLink={() => handleCopyInvite(m)}
              onRotate={async () => {
                if (confirmRotateId !== m.id) {
                  setConfirmRotateId(m.id);
                  hapticLight();
                  return;
                }
                setConfirmRotateId(null);
                await onRotateToken(m.id);
              }}
            />
          );
        })}
      </section>

      {/* Еженедельная сводка в WhatsApp (CallMeBot) */}
      <section className="app-card rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Bell className="w-4 h-4 text-[var(--whatsapp)]" />
            Еженедельная сводка в WhatsApp
          </h3>
          <input
            type="checkbox"
            checked={digestEnabled}
            onChange={(e) => setDigestEnabled(e.target.checked)}
            className="w-5 h-5 accent-emerald-500 shrink-0"
            aria-label="Включить еженедельную сводку"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">День недели</span>
            <select
              value={digestDay}
              onChange={(e) => setDigestDay(e.target.value as DigestDay)}
              className="w-full app-input rounded-xl px-3 py-2 text-sm"
            >
              {DIGEST_DAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Время (UTC+5)
            </span>
            <select
              value={digestHour}
              onChange={(e) => setDigestHour(Number(e.target.value))}
              className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
            >
              {Array.from({ length: 15 }, (_, idx) => idx + 8).map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </label>
        </div>

        <button
          type="button"
          disabled={saving || !settingsDirty}
          onClick={() => {
            hapticMedium();
            onSaveSettings({
              familyName: familyName.trim() || 'Семейный бюджет',
              digestEnabled,
              digestDay,
              digestHour,
            });
          }}
          className={`w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
            settingsDirty ? 'app-btn-primary' : 'app-well text-[var(--text-secondary)] opacity-60'
          }`}
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Сохраняем…' : settingsDirty ? 'Сохранить настройки расписания и семьи' : 'Настройки сохранены'}
        </button>

        <button
          type="button"
          disabled={demoMode || sendingDigest}
          onClick={() => {
            hapticMedium();
            onSendTestDigest();
          }}
          className="w-full py-2.5 rounded-xl bg-[var(--whatsapp-soft)] border border-emerald-500/35 text-[var(--whatsapp)] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.99] transition disabled:opacity-45"
        >
          <Send className="w-3.5 h-3.5" />
          {sendingDigest ? 'Отправляем сводку…' : 'Проверить — отправить сводку в WhatsApp сейчас'}
        </button>

        <details className="text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
          <summary className="cursor-pointer select-none font-medium text-[var(--text-primary)] py-1">
            Как за 1 минуту подключить бесплатный CallMeBot?
          </summary>
          <ol className="list-decimal pl-4 space-y-1.5 pt-2 leading-relaxed">
            <li>
              Сохраните в контакты номер <strong className="text-[var(--text-primary)]">+34 644 71 81 99</strong> (CallMeBot) или{' '}
              <button
                type="button"
                onClick={() =>
                  openExternalUrl(
                    'https://wa.me/34644718199?text=' +
                      encodeURIComponent('I allow callmebot to send me messages')
                  )
                }
                className="text-[var(--whatsapp)] underline font-semibold"
              >
                нажмите здесь, чтобы открыть чат
              </button>
              .
            </li>
            <li>
              Отправьте в этот чат сообщение: <code>I allow callmebot to send me messages</code>.
            </li>
            <li>
              Через несколько секунд бот ответит и пришлёт ваш <strong>apikey</strong> — вставьте его в поле «CallMeBot API Key» в карточке участника выше и сохраните.
            </li>
          </ol>
        </details>
      </section>

      {/* Установка как приложение на телефон */}
      <section className="app-card rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="text-sm font-semibold">Иконка на экран телефона</h3>
          </div>
          {standalone && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full app-pill-accent">
              Установлено
            </span>
          )}
        </div>
        {standalone ? (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Приложение уже работает с главного экрана телефона в полноэкранном режиме без браузерной строки и без Telegram.
          </p>
        ) : (
          <>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Закрепите приложение на рабочем столе iPhone (Safari → <strong>Поделиться ↑ → На экран «Домой»</strong>) или Android (Chrome → <strong>Установить приложение</strong>), чтобы оно открывалось как обычное приложение.
            </p>
            <button
              type="button"
              onClick={onAddToHomeScreen}
              className="w-full py-2.5 rounded-xl app-pill-accent text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition"
            >
              <Smartphone className="w-4 h-4" />
              Пошаговая инструкция установки
            </button>
          </>
        )}
      </section>

      {/* Подключение Google Таблицы (API) */}
      <section className="app-card rounded-2xl p-4 space-y-2.5">
        <button
          type="button"
          onClick={() => setShowConnection((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--accent)]" />
            <span className="text-sm font-semibold">Google Таблица (API)</span>
          </div>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              demoMode
                ? 'bg-amber-500/15 text-amber-400'
                : !apiUrlValid
                  ? 'bg-rose-500/15 text-rose-400'
                  : 'app-pill-accent'
            }`}
          >
            {demoMode ? 'Демо-режим' : !apiUrlValid ? 'Ошибка URL' : 'Подключено'}
          </span>
        </button>

        {showConnection && (
          <div className="pt-2 space-y-2.5 border-t border-[var(--border-subtle)]">
            <div className="app-well rounded-xl px-3 py-2 text-[11px] space-y-0.5">
              <div className="text-[var(--text-secondary)]">
                Текущий URL ({apiInfo.source === 'env' ? 'GitHub VITE_API_URL' : apiInfo.source === 'storage' ? 'настройки устройства' : apiInfo.source === 'url' ? 'из ссылки' : 'не задан'}):
              </div>
              <div className={`font-mono break-all ${apiUrlValid ? 'text-[var(--text-primary)]' : 'text-rose-400'}`}>
                {apiUrl || '— не указан —'}
              </div>
            </div>

            <p className="text-[11px] text-[var(--text-secondary)]">
              Вставьте персональную ссылку-приглашение целиком (или укажите URL Apps Script и токен вручную):
            </p>
            <input
              type="text"
              value={invitePaste}
              onChange={(e) => setInvitePaste(e.target.value)}
              placeholder="Вставьте ссылку ?t=... или ?s=...&t=..."
              className="w-full app-input rounded-xl px-3 py-2 text-xs font-mono"
            />
            <details open={!apiUrlValid} className="text-[11px] text-[var(--text-secondary)]">
              <summary className="cursor-pointer select-none py-1">Ручные поля (URL и токен)</summary>
              <div className="space-y-2 pt-2">
                <input
                  type="url"
                  value={apiUrlInput}
                  onChange={(e) => setApiUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full app-input rounded-xl px-3 py-2 text-xs font-mono"
                />
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Токен участника (32 символа)"
                  className="w-full app-input rounded-xl px-3 py-2 text-xs font-mono"
                />
              </div>
            </details>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSaveConnection}
                className="py-2.5 rounded-xl app-btn-primary text-xs font-semibold transition"
              >
                Подключить
              </button>
              <button
                type="button"
                disabled={pinging}
                onClick={async () => {
                  setPinging(true);
                  const testUrl = apiUrlInput.trim() !== apiUrl ? apiUrlInput.trim() : undefined;
                  const res = await api.pingServer(testUrl);
                  setPingResult(res);
                  setPinging(false);
                }}
                className="py-2.5 rounded-xl app-well text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition disabled:opacity-50"
              >
                {pinging ? 'Проверка…' : 'Проверить связь'}
              </button>
            </div>
            {pingResult && (
              <div
                className={`p-2.5 rounded-xl text-[11px] leading-relaxed ${
                  pingResult.ok
                    ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25'
                    : 'bg-rose-500/12 text-rose-300 border border-rose-500/25'
                }`}
              >
                {pingResult.detail}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

interface MemberEditorCardProps {
  member: FamilyMember;
  isSelf: boolean;
  canEdit: boolean;
  demoMode: boolean;
  saving: boolean;
  copied: boolean;
  confirmRotate: boolean;
  onSave: (
    patch: Partial<Pick<FamilyMember, 'name' | 'phone' | 'color' | 'callmebotKey' | 'whatsappDigest'>> & {
      newPin?: string;
    }
  ) => Promise<void>;
  onSendWhatsApp: () => void;
  onCopyLink: () => void;
  onRotate: () => Promise<void>;
}

function MemberEditorCard({
  member,
  isSelf,
  canEdit,
  demoMode,
  saving,
  copied,
  confirmRotate,
  onSave,
  onSendWhatsApp,
  onCopyLink,
  onRotate,
}: MemberEditorCardProps) {
  const [name, setName] = useState(member.name);
  const [phone, setPhone] = useState(member.phone ? formatPhoneDisplay(member.phone) : '');
  const [color, setColor] = useState(member.color);
  const [callmebotKey, setCallmebotKey] = useState(member.callmebotKey || '');
  const [whatsappDigest, setWhatsappDigest] = useState(member.whatsappDigest);
  const [newPin, setNewPin] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setName(member.name);
    setPhone(member.phone ? formatPhoneDisplay(member.phone) : '');
    setColor(member.color);
    setCallmebotKey(member.callmebotKey || '');
    setWhatsappDigest(member.whatsappDigest);
    setNewPin('');
    setDirty(false);
  }, [member]);

  const handleSave = async () => {
    hapticMedium();
    await onSave({
      name: name.trim() || member.name,
      phone,
      color,
      callmebotKey: callmebotKey.trim(),
      whatsappDigest,
      newPin: newPin.trim() || undefined,
    });
    setNewPin('');
    setDirty(false);
  };

  return (
    <div className="app-card rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
          <span className="text-sm font-bold truncate">{member.name}</span>
          {isSelf && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full app-pill-accent">
              Это вы
            </span>
          )}
        </div>
        <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1 shrink-0">
          <Shield className="w-3 h-3" />
          {member.role === 'admin' ? 'Админ' : 'Участник'}
        </span>
      </div>

      {canEdit ? (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Имя</span>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
                className="w-full app-input rounded-xl px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Телефон (WhatsApp)</span>
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setDirty(true);
                }}
                placeholder="+7 700 123 45 67"
                className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
                <KeyRound className="w-3 h-3" />
                Новый PIN (4–6 цифр)
              </span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => {
                  setNewPin(e.target.value.replace(/\D+/g, '').slice(0, 6));
                  setDirty(true);
                }}
                placeholder={member.hasPin ? 'Без изменений' : 'Задайте PIN'}
                className="w-full app-input rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">CallMeBot API Key</span>
              <input
                type="text"
                value={callmebotKey}
                onChange={(e) => {
                  setCallmebotKey(e.target.value);
                  setDirty(true);
                }}
                placeholder="Опционально"
                className="w-full app-input rounded-xl px-3 py-2 text-sm font-mono"
              />
            </label>
          </div>

          {/* Цвет + чекбокс сводки */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5">
              {MEMBER_COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setColor(c);
                    setDirty(true);
                  }}
                  className={`w-6 h-6 rounded-full transition ${
                    color === c ? 'ring-2 ring-white scale-110' : 'opacity-75'
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Цвет ${c}`}
                />
              ))}
            </div>

            <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={whatsappDigest}
                onChange={(e) => {
                  setWhatsappDigest(e.target.checked);
                  setDirty(true);
                }}
                className="w-4 h-4 accent-emerald-500"
              />
              Сводка в WA
            </label>
          </div>

          {dirty && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="w-full py-2.5 rounded-xl app-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.99] transition disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Сохраняем…' : `Сохранить профиль (${name || member.name})`}
            </button>
          )}

          {/* Кнопки ссылки-приглашения в WhatsApp */}
          {member.accessToken && (
            <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
              <button
                type="button"
                disabled={demoMode}
                onClick={onSendWhatsApp}
                className="w-full py-2.5 rounded-xl bg-[var(--whatsapp-soft)] border border-emerald-500/35 text-[var(--whatsapp)] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.99] transition disabled:opacity-45"
              >
                <MessageCircle className="w-4 h-4" />
                Отправить ссылку входа в WhatsApp
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={demoMode}
                  onClick={onCopyLink}
                  className="py-2 rounded-xl app-well text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5 active:scale-95 transition disabled:opacity-45"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Скопировано' : 'Копировать ссылку'}
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={onRotate}
                  className={`py-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition ${
                    confirmRotate
                      ? 'bg-rose-600 text-white'
                      : 'app-well text-[var(--text-secondary)] hover:text-rose-400'
                  }`}
                >
                  <RefreshCcw className="w-3.5 h-3.5" />
                  {confirmRotate ? 'Точно сбросить?' : 'Обновить ссылку'}
                </button>
              </div>
              {demoMode && (
                <p className="text-[10px] text-[var(--text-muted)] text-center">
                  Реальные ссылки-приглашения заработают после подключения вашей Google Таблицы
                </p>
              )}
            </div>
          )}
        </>
      ) : (
        <p className="text-xs text-[var(--text-secondary)]">
          Телефон: {member.phone ? formatPhoneDisplay(member.phone) : 'не указан'} · Профиль редактируется администратором семьи или самим участником.
        </p>
      )}
    </div>
  );
}
