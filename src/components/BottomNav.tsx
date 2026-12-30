import { BarChart3, History, PieChart, Plus, Users } from 'lucide-react';
import { TabId } from '../types';
import { hapticLight, hapticMedium } from '../utils/pwa';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onAddTransaction: () => void;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  onAddTransaction,
}: BottomNavProps) {
  const handleTab = (tab: TabId) => {
    if (tab !== activeTab) {
      hapticLight();
      onSelectTab(tab);
    }
  };

  const handleAdd = () => {
    hapticMedium();
    onAddTransaction();
  };

  const tabClass = (tab: TabId) =>
    `flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-xl transition flex-1 relative ${
      activeTab === tab ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
    }`;

  const activeDot = (tab: TabId) =>
    activeTab === tab ? (
      <span className="w-1 h-1 rounded-full bg-[var(--accent)] shadow-[0_0_6px_var(--accent)] mt-0.5" />
    ) : (
      <span className="w-1 h-1 mt-0.5 opacity-0" />
    );

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 backdrop-blur-xl app-nav safe-nav-pb pt-1.5 px-2">
      <div className="max-w-lg mx-auto flex items-center justify-between gap-1">
        <button type="button" onClick={() => handleTab('dashboard')} className={tabClass('dashboard')}>
          <BarChart3 className="w-5 h-5" />
          <span className="text-[10px] font-medium">Обзор</span>
          {activeDot('dashboard')}
        </button>

        <button type="button" onClick={() => handleTab('history')} className={tabClass('history')}>
          <History className="w-5 h-5" />
          <span className="text-[10px] font-medium">История</span>
          {activeDot('history')}
        </button>

        <button
          type="button"
          onClick={handleAdd}
          aria-label="Добавить операцию"
          className="mx-1 -mt-5 w-12 h-12 rounded-full app-btn-primary ring-4 ring-[var(--bg-primary)] flex items-center justify-center active:scale-92 transition shrink-0"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>

        <button type="button" onClick={() => handleTab('analytics')} className={tabClass('analytics')}>
          <PieChart className="w-5 h-5" />
          <span className="text-[10px] font-medium">Итоги</span>
          {activeDot('analytics')}
        </button>

        <button type="button" onClick={() => handleTab('family')} className={tabClass('family')}>
          <Users className="w-5 h-5" />
          <span className="text-[10px] font-medium">Семья</span>
          {activeDot('family')}
        </button>
      </div>
    </nav>
  );
}
