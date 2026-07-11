import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useBudgetStore } from './budgetStore';
import { triggerWidgetRefresh } from '../widget/WidgetBridge';

/**
 * Calculates milliseconds remaining until the next midnight (start of next day).
 */
function msUntilMidnight(): number {
  const now = new Date();
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0, 0, 0, 0,
  );
  return nextMidnight.getTime() - now.getTime();
}

/**
 * Hook that triggers a store refresh on:
 * 1. App returning to foreground (AppState change to 'active')
 * 2. Midnight timer firing when the date rolls over
 *
 * The store's `refresh()` method handles all date-change detection internally:
 * - Compares lastCalculationDate with the current date
 * - Calls refreshDailyBudget() if a new day is detected
 * - Reloads today's transactions (resets the list for the new day)
 * - Recalculates net spends scoped to the current month (handles month boundaries)
 *
 * Requirements: 1.4, 2.2, 2.3, 6.4
 */
export function useMidnightRefresh(): void {
  const refresh = useBudgetStore((state) => state.refresh);
  const midnightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // --- App foreground detection ---
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        refresh();
        // Reschedule midnight timer in case we slept through it
        scheduleMidnightRefresh();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    // --- Midnight timer ---
    function scheduleMidnightRefresh() {
      // Clear any existing timer
      if (midnightTimerRef.current !== null) {
        clearTimeout(midnightTimerRef.current);
      }

      const ms = msUntilMidnight();
      midnightTimerRef.current = setTimeout(async () => {
        await refresh();
        // Also refresh widget so it shows the new daily budget
        await triggerWidgetRefresh();
        // Schedule the next midnight after this one fires
        scheduleMidnightRefresh();
      }, ms);
    }

    scheduleMidnightRefresh();

    // --- Cleanup ---
    return () => {
      subscription.remove();
      if (midnightTimerRef.current !== null) {
        clearTimeout(midnightTimerRef.current);
      }
    };
  }, [refresh]);
}
