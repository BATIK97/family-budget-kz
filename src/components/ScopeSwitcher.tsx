import { Users } from 'lucide-react';
import { FamilyMember, MemberFilter } from '../types';
import { hapticLight } from '../utils/pwa';

interface ScopeSwitcherProps {
  members: FamilyMember[];
  value: MemberFilter;
  onChange: (next: MemberFilter) => void;
}

export function ScopeSwitcher({ members, value, onChange }: ScopeSwitcherProps) {
  return (
    <div
      className="app-well p-1 rounded-2xl grid grid-cols-3 gap-1 mb-3.5"
      role="tablist"
      aria-label="Переключатель бюджета: общий семейный или личный"
    >
      <button
        type="button"
        role="tab"
        aria-selected={value === 'all'}
        onClick={() => {
          if (value !== 'all') {
            hapticLight();
            onChange('all');
          }
        }}
        className={`py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition min-w-0 ${
          value === 'all'
            ? 'app-segment-active'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Users className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">Общий</span>
      </button>

      {members.slice(0, 2).map((m) => {
        const active = value === m.id;
        return (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (!active) {
                hapticLight();
                onChange(m.id);
              }
            }}
            className={`py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition min-w-0 ${
              active
                ? 'app-segment-active'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
  );
}
