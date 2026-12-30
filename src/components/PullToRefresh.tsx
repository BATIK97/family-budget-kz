import { ReactNode, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { hapticLight, hapticMedium } from '../utils/pwa';

const PULL_THRESHOLD = 58;
const MAX_PULL = 92;
const HOLD_HEIGHT = 52;

interface PullToRefreshProps {
  enabled: boolean;
  refreshing: boolean;
  onRefresh: () => Promise<void> | void;
  children: ReactNode;
}

export function PullToRefresh({
  enabled,
  refreshing,
  onRefresh,
  children,
}: PullToRefreshProps) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [pullRefreshing, setPullRefreshing] = useState(false);

  const startYRef = useRef(0);
  const startXRef = useRef(0);
  const trackingRef = useRef(false);
  const pullingRef = useRef(false);
  const thresholdHitRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const onRefreshRef = useRef(onRefresh);
  const refreshingRef = useRef(refreshing || pullRefreshing);

  onRefreshRef.current = onRefresh;
  refreshingRef.current = refreshing || pullRefreshing;

  useEffect(() => {
    if (!enabled) {
      trackingRef.current = false;
      pullingRef.current = false;
      setIsDragging(false);
      if (!pullRefreshing) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
      return;
    }

    const handleTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current || e.touches.length !== 1) return;
      if (window.scrollY > 1) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('header, nav, input, textarea, select')) return;
      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      trackingRef.current = true;
      pullingRef.current = false;
      thresholdHitRef.current = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!trackingRef.current || e.touches.length !== 1) return;
      if (window.scrollY > 1 && !pullingRef.current) {
        trackingRef.current = false;
        return;
      }

      const dy = e.touches[0].clientY - startYRef.current;
      const dx = Math.abs(e.touches[0].clientX - startXRef.current);

      if (!pullingRef.current) {
        if (dy <= 0 || dx > dy) {
          trackingRef.current = false;
          return;
        }
        if (dy < 8) return;
        pullingRef.current = true;
        setIsDragging(true);
      }

      if (dy <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const raw = dy - 8;
      const dampened = Math.min(MAX_PULL, raw * 0.48);
      pullDistanceRef.current = dampened;
      setPullDistance(dampened);

      if (dampened >= PULL_THRESHOLD && !thresholdHitRef.current) {
        thresholdHitRef.current = true;
        hapticLight();
      } else if (dampened < PULL_THRESHOLD && thresholdHitRef.current) {
        thresholdHitRef.current = false;
      }
    };

    const finishGesture = () => {
      if (!trackingRef.current && !pullingRef.current) return;
      trackingRef.current = false;
      const wasPulling = pullingRef.current;
      pullingRef.current = false;
      setIsDragging(false);

      if (!wasPulling) return;

      if (pullDistanceRef.current >= PULL_THRESHOLD && !refreshingRef.current) {
        hapticMedium();
        setPullRefreshing(true);
        pullDistanceRef.current = HOLD_HEIGHT;
        setPullDistance(HOLD_HEIGHT);
        Promise.resolve(onRefreshRef.current()).finally(() => {
          setPullRefreshing(false);
          pullDistanceRef.current = 0;
          setPullDistance(0);
        });
      } else {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', finishGesture, { passive: true });
    document.addEventListener('touchcancel', finishGesture, { passive: true });

    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', finishGesture);
      document.removeEventListener('touchcancel', finishGesture);
    };
  }, [enabled, pullRefreshing]);

  const progress = Math.min(1, pullDistance / PULL_THRESHOLD);
  const ready = pullDistance >= PULL_THRESHOLD;
  const visible = pullDistance > 2 || pullRefreshing;

  return (
    <div>
      <div
        aria-hidden={!visible}
        style={{
          height: `${pullDistance}px`,
          opacity: pullRefreshing ? 1 : Math.min(1, progress * 1.15),
          transition: isDragging
            ? 'none'
            : 'height 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease',
        }}
        className="overflow-hidden flex items-center justify-center select-none pointer-events-none"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full app-icon-btn">
          <RefreshCw
            className={`w-3.5 h-3.5 transition-colors ${
              pullRefreshing
                ? 'animate-spin text-[var(--accent)]'
                : ready
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)]'
            }`}
            style={
              pullRefreshing
                ? undefined
                : { transform: `rotate(${Math.round(progress * 270)}deg)` }
            }
          />
          <span
            className={`text-[11px] font-medium transition-colors ${
              ready || pullRefreshing
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {pullRefreshing
              ? 'Обновляем с Google Таблицей…'
              : ready
                ? 'Отпустите для обновления'
                : 'Потяните для обновления'}
          </span>
        </div>
      </div>

      {children}
    </div>
  );
}
