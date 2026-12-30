import { Moon, RefreshCw, Smartphone, Sun } from 'lucide-react';
import { FamilyMember } from '../types';

interface HeaderProps {
  familyName: string;
  currentMember?: FamilyMember;
  syncing: boolean;
  demoMode: boolean;
  standalone: boolean;
  theme: 'dark' | 'light';
  onRefresh: () => void;
  onToggleTheme: () => void;
  onAddToHomeScreen: () => void;
  onOpenProfile: () => void;
}

export function Header({
  familyName,
  currentMember,
  syncing,
  demoMode,
  standalone,
  theme,
  onRefresh,
  onToggleTheme,
  onAddToHomeScreen,
  onOpenProfile,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 backdrop-blur-xl bg-[var(--bg-primary)]/90 border-b border-[var(--border-subtle)] px-4 safe-header-pt pb-2.5">
      <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-2.5 min-w-0 text-left active:opacity-80 transition"
        >
          <img
            src="./icon-192.png?v=1"
            alt="Семейный Бюджет"
            className="w-9 h-9 rounded-full object-cover ring-2 ring-[var(--border-highlight)] shadow-md shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-[15px] font-semibold truncate leading-tight">
                {familyName || 'Семейный бюджет'}
              </h1>
              {demoMode && (
                <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-400 shrink-0">
                  Демо
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] mt-0.5">
              {currentMember && (
                <>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: currentMember.color }}
                  />
                  <span className="truncate font-medium">{currentMember.name}</span>
                </>
              )}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {!standalone && (
            <button
              type="button"
              onClick={onAddToHomeScreen}
              className="w-9 h-9 rounded-full app-icon-btn flex items-center justify-center text-[var(--accent)] active:scale-95 transition"
              aria-label="Установить на экран телефона"
              title="Установить на экран телефона"
            >
              <Smartphone className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-9 h-9 rounded-full app-icon-btn flex items-center justify-center text-[var(--text-secondary)] active:scale-95 transition"
            aria-label="Переключить тему"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-300" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={syncing}
            className="w-9 h-9 rounded-full app-icon-btn flex items-center justify-center text-[var(--text-secondary)] active:scale-95 transition disabled:opacity-50"
            aria-label="Синхронизировать"
          >
            <RefreshCw
              className={`w-4 h-4 ${syncing ? 'animate-spin text-[var(--accent)]' : ''}`}
            />
          </button>
        </div>
      </div>
    </header>
  );
}
