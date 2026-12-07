import { driver } from 'driver.js';
import type { DriveStep, Driver } from 'driver.js';

const TOUR_SEEN_KEY = 'myfintech_tour_seen';

/** Matches Tailwind `md` — mobile layout below this width. */
export const TOUR_MOBILE_MAX_WIDTH = 767;

export type TourLayout = 'mobile' | 'desktop';

export function isMobileTourViewport(width?: number): boolean {
  const w =
    width ??
    (typeof window !== 'undefined' ? window.innerWidth : TOUR_MOBILE_MAX_WIDTH + 1);
  return w <= TOUR_MOBILE_MAX_WIDTH;
}

export function getTourLayout(width?: number): TourLayout {
  return isMobileTourViewport(width) ? 'mobile' : 'desktop';
}

export function existingSteps(steps: DriveStep[]): DriveStep[] {
  return steps.filter(step => {
    if (!step.element) return true;
    if (typeof step.element === 'string') return !!document.querySelector(step.element);
    return true;
  });
}

function readSafeAreaInsetBottom(): number {
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none;';
  document.body.appendChild(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  return Number.isFinite(height) ? height : 0;
}

/** Space reserved at the bottom for the mobile nav + iPhone home indicator. */
export function getMobileTourBottomReserve(): number {
  const nav = document.querySelector('#driver-nav-mobile');
  if (nav) {
    const top = nav.getBoundingClientRect().top;
    const reserve = window.innerHeight - top;
    if (reserve > 0) return reserve + 8;
  }
  return 72 + readSafeAreaInsetBottom();
}

function mobilePopoverClamp(wrapper: HTMLElement) {
  const pad = 8;
  const bottomReserve = getMobileTourBottomReserve();
  const rect = wrapper.getBoundingClientRect();
  let shiftY = 0;
  let shiftX = 0;

  if (rect.bottom > window.innerHeight - bottomReserve) {
    shiftY = rect.bottom - (window.innerHeight - bottomReserve);
  }
  if (rect.top - shiftY < pad) {
    shiftY = rect.top - pad;
  }
  if (rect.left < pad) {
    shiftX = pad - rect.left;
  } else if (rect.right > window.innerWidth - pad) {
    shiftX = window.innerWidth - pad - rect.right;
  }

  if (shiftY !== 0 || shiftX !== 0) {
    wrapper.style.transform = `translate(${shiftX}px, ${-shiftY}px)`;
  }
}

function makeDriver(steps: DriveStep[], onComplete?: () => void): Driver {
  const mobile = isMobileTourViewport();
  return driver({
    showProgress: true,
    animate: true,
    overlayColor: 'rgba(0,0,0,0.6)',
    stagePadding: mobile ? 6 : 8,
    stageRadius: 12,
    allowClose: true,
    popoverClass: 'fintech-popover',
    popoverOffset: mobile ? 14 : 10,
    nextBtnText: 'Next →',
    prevBtnText: '← Back',
    doneBtnText: 'Got it ✓',
    onDestroyed: onComplete,
    onPopoverRender: popover => {
      if (!isMobileTourViewport()) return;
      mobilePopoverClamp(popover.wrapper);
    },
    steps,
  });
}

function driveExisting(steps: DriveStep[], fallback?: DriveStep) {
  const filtered = existingSteps(steps);
  makeDriver(
    filtered.length
      ? filtered
      : [
          fallback ?? {
            popover: {
              title: 'Tour',
              description: 'Nothing to highlight on this screen right now.',
            },
          },
        ]
  ).drive();
}

type PopSide = 'top' | 'right' | 'bottom' | 'left';
type PopAlign = 'start' | 'center' | 'end';

function pop(
  title: string,
  description: string,
  side?: PopSide,
  align?: PopAlign
): NonNullable<DriveStep['popover']> {
  return {
    title,
    description,
    ...(side ? { side } : {}),
    ...(align ? { align } : {}),
  };
}

// ─────────────────────────────────────────────
// WELCOME TOUR — runs once after onboarding
// ─────────────────────────────────────────────

export function buildWelcomeSteps(layout: TourLayout): DriveStep[] {
  const shared: DriveStep[] = [
    {
      element: '#driver-add-expense',
      popover: pop(
        'Welcome to FinVik!',
        'This is your quick add panel. Log a spend in seconds — just answer a few questions one at a time.',
        layout === 'mobile' ? 'bottom' : 'right',
        'start'
      ),
    },
    {
      element: '#driver-stats-row',
      popover: pop(
        'Your month at a glance',
        'See your total spend, remaining balance, and transaction count for the current month — always up to date.',
        'bottom',
        'start'
      ),
    },
    {
      element: '#driver-budget-cards',
      popover: pop(
        '50 / 30 / 20 Budget Tracking',
        'Three cards track your Needs, Wants, and Savings separately. Color changes to red when you go over budget.',
        layout === 'mobile' ? 'bottom' : 'top',
        'start'
      ),
    },
  ];

  if (layout === 'mobile') {
    return [
      ...shared,
      {
        element: '#driver-nav-mobile',
        popover: pop(
          'Bottom navigation',
          'Home, Insights, Weekly, and Calendar live here. The center Add button opens the expense wizard from any screen.',
          'top',
          'center'
        ),
      },
      {
        element: '#driver-private-toggle-mobile',
        popover: pop(
          'Private Mode',
          'Hides money amounts across the app — great for sharing your screen. Percentages and progress bars remain visible.',
          'bottom',
          'end'
        ),
      },
      {
        element: '#driver-settings-nav-mobile',
        popover: pop(
          'Settings',
          'Theme, Help & Guides, salary, budget split, and categories are all under Settings.',
          'bottom',
          'end'
        ),
      },
    ];
  }

  return [
    ...shared,
    {
      element: '#driver-nav-sidebar',
      popover: pop(
        'Navigation',
        'Each tab shows a different view — Insights for trends and breakdowns, Weekly for limits, Calendar to see spending by day.',
        'right',
        'center'
      ),
    },
    {
      element: '#driver-private-toggle',
      popover: pop(
        'Private Mode',
        'Hides money amounts across the app — great for sharing your screen. Percentages and progress bars remain visible.',
        'top',
        'start'
      ),
    },
    {
      element: '#driver-settings-nav',
      popover: pop(
        'Settings',
        'Update salary and budget, switch theme, open Help & Guides, and manage categories anytime.',
        'right',
        'start'
      ),
    },
  ];
}

export function startWelcomeTour(layout: TourLayout = getTourLayout()) {
  localStorage.setItem(TOUR_SEEN_KEY, 'true');
  const steps = existingSteps(buildWelcomeSteps(layout));
  makeDriver(
    steps.length
      ? steps
      : [
          {
            popover: {
              title: 'Welcome to FinVik',
              description: 'Use the bottom nav and Add button to get started.',
            },
          },
        ]
  ).drive();
}

export function hasSeenTour(): boolean {
  return localStorage.getItem(TOUR_SEEN_KEY) === 'true';
}

// ─────────────────────────────────────────────
// FEATURE TOURS — triggered from Help page
// ─────────────────────────────────────────────

export type TourFeature =
  | 'adding-expense'
  | 'smart-entry'
  | 'dashboard'
  | 'insights'
  | 'weekly'
  | 'calendar'
  | 'settings'
  | 'private-mode';

export function startFeatureTour(
  feature: TourFeature,
  navigate: (path: string) => void,
  layout: TourLayout = getTourLayout()
) {
  switch (feature) {
    case 'adding-expense':
      startAddExpenseTour(navigate, layout);
      break;
    case 'smart-entry':
      startSmartEntryTour(navigate, layout);
      break;
    case 'dashboard':
      startDashboardTour(navigate, layout);
      break;
    case 'insights':
      startInsightsTour(navigate);
      break;
    case 'weekly':
      startWeeklyTour(navigate);
      break;
    case 'calendar':
      startCalendarTour(navigate);
      break;
    case 'settings':
      startSettingsTour(navigate);
      break;
    case 'private-mode':
      startPrivateModeTour(navigate, layout);
      break;
  }
}

export function buildAddExpenseSteps(layout: TourLayout): DriveStep[] {
  return [
    {
      element: '#driver-add-expense',
      popover: pop(
        'Adding an Expense',
        'The triage wizard walks you through amount, description, category, payment, and date — one question at a time.',
        layout === 'mobile' ? 'bottom' : 'right',
        'start'
      ),
    },
    {
      element: '#driver-expense-amount',
      popover: pop(
        'Enter the Amount',
        'Type the amount you spent. Press Enter or tap Continue to move to the next step.',
        'bottom',
        'start'
      ),
    },
    {
      element: '#driver-smart-entry',
      popover: pop(
        'Smart shortcuts',
        'Paste a bank/UPI SMS or scan a receipt photo to prefill the wizard. You always review before saving.',
        'top',
        'start'
      ),
    },
    {
      element: '#driver-add-expense',
      popover: pop(
        'Category → Payment → Save',
        'After the description, pick a category and payment method. Each tap advances automatically. The whole flow takes under 10 seconds.',
        layout === 'mobile' ? 'bottom' : 'right',
        'start'
      ),
    },
  ];
}

function startAddExpenseTour(navigate: (path: string) => void, layout: TourLayout) {
  navigate('/');
  setTimeout(() => {
    driveExisting(buildAddExpenseSteps(layout));
  }, 400);
}

export function buildSmartEntrySteps(layout: TourLayout): DriveStep[] {
  return [
    {
      element: '#driver-smart-entry',
      popover: pop(
        'Smart Entry',
        'Paste SMS prefill from debit/UPI/card alerts. Scan receipt runs on-device OCR — nothing is uploaded.',
        layout === 'mobile' ? 'top' : 'bottom',
        'start'
      ),
    },
    {
      element: '#driver-add-expense',
      popover: pop(
        'Review with Auto badges',
        'Parsed amount, merchant, date, category, and payment mode land on the review step. Fields marked Auto can still be edited before you save.',
        layout === 'mobile' ? 'bottom' : 'right',
        'start'
      ),
    },
    {
      element: layout === 'mobile' ? '#driver-private-toggle-mobile' : '#driver-private-toggle',
      popover: pop(
        'Private Mode friendly',
        'When Private Mode is on, smart-entry amounts are masked in the review step — same as the rest of the app.',
        layout === 'mobile' ? 'bottom' : 'top',
        layout === 'mobile' ? 'end' : 'start'
      ),
    },
  ];
}

function startSmartEntryTour(navigate: (path: string) => void, layout: TourLayout) {
  navigate('/');
  setTimeout(() => {
    driveExisting(buildSmartEntrySteps(layout));
  }, 400);
}

export function buildDashboardSteps(_layout: TourLayout = 'desktop'): DriveStep[] {
  void _layout;
  return [
    {
      element: '#driver-stats-row',
      popover: pop(
        'Stats Row',
        'Your monthly summary — total spent, remaining balance, transaction count, and your savings goal progress.',
        'bottom'
      ),
    },
    {
      element: '#driver-budget-cards',
      popover: pop(
        'Budget Cards',
        'One card per budget type. The progress bar fills as you spend. It turns red if you go over budget for that category.',
        'top'
      ),
    },
    {
      element: '#driver-recent-transactions',
      popover: pop(
        'Recent Transactions',
        'Your latest expenses are listed here. Tap any transaction to delete or see its details.',
        'top'
      ),
    },
  ];
}

function startDashboardTour(navigate: (path: string) => void, layout: TourLayout) {
  navigate('/');
  setTimeout(() => {
    driveExisting(buildDashboardSteps(layout));
  }, 400);
}

export function buildInsightsSteps(): DriveStep[] {
  return [
    {
      element: '#driver-insights-allocation',
      popover: pop(
        'Spending Allocation',
        'See how this month’s spend splits across Needs, Wants, and Savings.',
        'bottom'
      ),
    },
    {
      element: '#driver-insights-daily',
      popover: pop(
        'Daily Spending',
        'A day-by-day chart for the selected month. Use the month stepper to compare periods.',
        'top'
      ),
    },
    {
      element: '#driver-insights-categories',
      popover: pop(
        'Category Breakdown',
        'See which categories consumed most of your budget this month.',
        'top'
      ),
    },
    {
      element: '#driver-insights-trend',
      popover: pop(
        '12-Month Trend',
        'Track Needs, Wants, and Savings across the last twelve months.',
        'top'
      ),
    },
  ];
}

function startInsightsTour(navigate: (path: string) => void) {
  navigate('/insights');
  setTimeout(() => {
    driveExisting(buildInsightsSteps());
  }, 400);
}

export function buildWeeklySteps(): DriveStep[] {
  return [
    {
      element: '#driver-weekly-summary',
      popover: pop(
        'Weekly Tracking',
        'Each row represents one week of the current month. See how much you spent vs your weekly spending limit.',
        'bottom'
      ),
    },
  ];
}

function startWeeklyTour(navigate: (path: string) => void) {
  navigate('/weekly');
  setTimeout(() => {
    driveExisting(buildWeeklySteps());
  }, 400);
}

export function buildCalendarSteps(): DriveStep[] {
  return [
    {
      element: '#driver-calendar-grid',
      popover: pop(
        'Calendar heatmap',
        'Each cell is a day. Color intensity reflects how much you spent. Tap a day to inspect it.',
        'bottom'
      ),
    },
    {
      popover: pop(
        'Day details',
        'Selecting a day shows the expenses logged on that date below the calendar.'
      ),
    },
  ];
}

function startCalendarTour(navigate: (path: string) => void) {
  navigate('/calendar');
  setTimeout(() => {
    driveExisting(buildCalendarSteps());
  }, 400);
}

export function buildSettingsSteps(): DriveStep[] {
  return [
    {
      element: '#driver-appearance',
      popover: pop(
        'Appearance',
        'Switch light/dark theme here, or open Help & Guides for interactive tours.',
        'bottom'
      ),
    },
    {
      element: '#driver-theme-toggle',
      popover: pop('Theme', 'Toggle between light and dark mode anytime.', 'bottom'),
    },
    {
      element: '#driver-settings-help',
      popover: pop(
        'Help & Guides',
        'Jump to the Help page for feature walkthroughs and the welcome tour.',
        'bottom'
      ),
    },
    {
      element: '#driver-salary-input',
      popover: pop(
        'Monthly Salary',
        'Update your monthly income here. All budget calculations automatically recalculate.',
        'bottom'
      ),
    },
    {
      element: '#driver-budget-rule',
      popover: pop(
        'Budget Rule',
        'Customize your Needs/Wants/Savings percentage split. Must total 100%.',
        'bottom'
      ),
    },
    {
      element: '#driver-settings-categories',
      popover: pop(
        'Categories',
        'Add, rename, or delete expense categories here. Each is tagged as a Need, Want, or Saving.',
        'top'
      ),
    },
    {
      element: '#driver-settings-payment-modes',
      popover: pop(
        'Payment Methods',
        'Manage the payment methods available when logging an expense.',
        'top'
      ),
    },
  ];
}

function startSettingsTour(navigate: (path: string) => void) {
  navigate('/settings');
  setTimeout(() => {
    driveExisting(buildSettingsSteps());
  }, 400);
}

export function buildPrivateModeSteps(layout: TourLayout): DriveStep[] {
  const toggle =
    layout === 'mobile' ? '#driver-private-toggle-mobile' : '#driver-private-toggle';

  return [
    {
      element: toggle,
      popover: pop(
        'Private Mode Toggle',
        'Tap this to activate Private Mode. Money amounts across the app are immediately hidden.',
        layout === 'mobile' ? 'bottom' : 'bottom',
        layout === 'mobile' ? 'end' : 'start'
      ),
    },
    {
      element: '#driver-stats-row',
      popover: pop(
        'What gets hidden',
        'Salary, spent totals, ledger amounts, budgets, charts, and calendar figures are replaced with ••••. Percentages and progress bars remain visible.',
        'bottom'
      ),
    },
  ];
}

function startPrivateModeTour(navigate: (path: string) => void, layout: TourLayout) {
  navigate('/');
  setTimeout(() => {
    driveExisting(buildPrivateModeSteps(layout), {
      popover: {
        title: 'Private Mode',
        description:
          'Use the eye icon in the header or sidebar to hide money amounts while sharing your screen.',
      },
    });
  }, 400);
}
