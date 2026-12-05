import { driver } from 'driver.js';
import type { DriveStep } from 'driver.js';

const TOUR_SEEN_KEY = 'myfintech_tour_seen';

// Shared driver config
function makeDriver(steps: DriveStep[], onComplete?: () => void) {
  return driver({
    showProgress: true,
    animate: true,
    overlayColor: 'rgba(0,0,0,0.6)',
    stagePadding: 8,
    stageRadius: 12,
    allowClose: true,
    popoverClass: 'fintech-popover',
    nextBtnText: 'Next →',
    prevBtnText: '← Back',
    doneBtnText: 'Got it ✓',
    onDestroyed: onComplete,
    steps,
  });
}

// ─────────────────────────────────────────────
// WELCOME TOUR — runs once after onboarding
// ─────────────────────────────────────────────
function existingSteps(steps: DriveStep[]): DriveStep[] {
  return steps.filter(step => {
    if (!step.element) return true;
    if (typeof step.element === 'string') return !!document.querySelector(step.element);
    return true;
  });
}

function driveExisting(steps: DriveStep[], fallback?: DriveStep) {
  const filtered = existingSteps(steps);
  makeDriver(
    filtered.length
      ? filtered
      : [fallback ?? { popover: { title: 'Tour', description: 'Nothing to highlight on this screen right now.' } }]
  ).drive();
}

export function startWelcomeTour() {
  localStorage.setItem(TOUR_SEEN_KEY, 'true');

  const steps = existingSteps([
    {
      element: '#driver-add-expense',
      popover: {
        title: 'Welcome to FinVik!',
        description:
          'This is your quick add panel. Log a spend in seconds — just answer a few questions one at a time.',
        side: 'right',
        align: 'start',
      },
    },
    {
      element: '#driver-stats-row',
      popover: {
        title: 'Your month at a glance',
        description:
          'See your total spend, remaining balance, and transaction count for the current month — always up to date.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '#driver-budget-cards',
      popover: {
        title: '50 / 30 / 20 Budget Tracking',
        description:
          'Three cards track your Needs, Wants, and Savings separately. Color changes to red when you go over budget.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '#driver-nav-sidebar',
      popover: {
        title: 'Navigation',
        description:
          'Each tab shows a different view — Insights for trends and breakdowns, Weekly for limits, Calendar to see spending by day.',
        side: 'right',
        align: 'center',
      },
    },
    {
      element: '#driver-private-toggle',
      popover: {
        title: 'Private Mode',
        description:
          'Hides money amounts across the app — great for sharing your screen. Percentages and progress bars remain visible.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '#driver-settings-nav',
      popover: {
        title: 'Settings',
        description:
          'Update salary and budget, switch theme, open Help & Guides, and manage categories anytime.',
        side: 'right',
        align: 'start',
      },
    },
  ]);

  makeDriver(
    steps.length
      ? steps
      : [{ popover: { title: 'Welcome to FinVik', description: 'Use the bottom nav and Add button to get started.' } }]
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
  | 'dashboard'
  | 'insights'
  | 'weekly'
  | 'calendar'
  | 'settings'
  | 'private-mode';

export function startFeatureTour(feature: TourFeature, navigate: (path: string) => void) {
  switch (feature) {
    case 'adding-expense':
      startAddExpenseTour(navigate);
      break;
    case 'dashboard':
      startDashboardTour(navigate);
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
      startPrivateModeTour(navigate);
      break;
  }
}

function startAddExpenseTour(navigate: (path: string) => void) {
  navigate('/');
  setTimeout(() => {
    driveExisting([
      {
        element: '#driver-add-expense',
        popover: {
          title: 'Adding an Expense',
          description:
            'Click here to start adding. The triage wizard walks you through one question at a time.',
          side: 'right',
          align: 'start',
        },
      },
      {
        element: '#driver-expense-amount',
        popover: {
          title: 'Enter the Amount',
          description:
            'Type the amount you spent. Press Enter or tap Continue to move to the next step.',
          side: 'bottom',
        },
      },
      {
        element: '#driver-expense-suggestions',
        popover: {
          title: 'What was it for?',
          description:
            'Type a description or tap one of the suggestion chips. Chips from recent expenses auto-fill the Category and Payment Mode too!',
          side: 'bottom',
        },
      },
      {
        element: '#driver-add-expense',
        popover: {
          title: 'Category → Payment → Save',
          description:
            'After the description, pick a category and payment method. Each tap advances automatically. The whole flow takes under 10 seconds.',
          side: 'right',
        },
      },
    ]);
  }, 400);
}

function startDashboardTour(navigate: (path: string) => void) {
  navigate('/');
  setTimeout(() => {
    driveExisting([
      {
        element: '#driver-stats-row',
        popover: {
          title: 'Stats Row',
          description:
            'Your monthly summary — total spent, remaining balance, transaction count, and your savings goal progress.',
          side: 'bottom',
        },
      },
      {
        element: '#driver-budget-cards',
        popover: {
          title: 'Budget Cards',
          description:
            'One card per budget type. The progress bar fills as you spend. It turns red if you go over budget for that category.',
          side: 'top',
        },
      },
      {
        element: '#driver-recent-transactions',
        popover: {
          title: 'Recent Transactions',
          description:
            'Your latest expenses are listed here. Tap any transaction to delete or see its details.',
          side: 'top',
        },
      },
    ]);
  }, 400);
}

function startInsightsTour(navigate: (path: string) => void) {
  navigate('/insights');
  setTimeout(() => {
    driveExisting([
      {
        element: '#driver-insights-allocation',
        popover: {
          title: 'Spending Allocation',
          description:
            'See how this month’s spend splits across Needs, Wants, and Savings.',
          side: 'bottom',
        },
      },
      {
        element: '#driver-insights-daily',
        popover: {
          title: 'Daily Spending',
          description:
            'A day-by-day chart for the selected month. Use the month stepper to compare periods.',
          side: 'top',
        },
      },
      {
        element: '#driver-insights-categories',
        popover: {
          title: 'Category Breakdown',
          description:
            'See which categories consumed most of your budget this month.',
          side: 'top',
        },
      },
      {
        element: '#driver-insights-trend',
        popover: {
          title: '12-Month Trend',
          description:
            'Track Needs, Wants, and Savings across the last twelve months.',
          side: 'top',
        },
      },
    ]);
  }, 400);
}

function startWeeklyTour(navigate: (path: string) => void) {
  navigate('/weekly');
  setTimeout(() => {
    driveExisting([
      {
        element: '#driver-weekly-summary',
        popover: {
          title: 'Weekly Tracking',
          description:
            'Each row represents one week of the current month. See how much you spent vs your weekly spending limit.',
          side: 'bottom',
        },
      },
    ]);
  }, 400);
}

function startCalendarTour(navigate: (path: string) => void) {
  navigate('/calendar');
  setTimeout(() => {
    driveExisting([
      {
        element: '#driver-calendar-grid',
        popover: {
          title: 'Calendar heatmap',
          description:
            'Each cell is a day. Color intensity reflects how much you spent. Tap a day to inspect it.',
          side: 'bottom',
        },
      },
      {
        popover: {
          title: 'Day details',
          description:
            'Selecting a day shows the expenses logged on that date below the calendar.',
        },
      },
    ]);
  }, 400);
}

function startSettingsTour(navigate: (path: string) => void) {
  navigate('/settings');
  setTimeout(() => {
    driveExisting([
      {
        element: '#driver-appearance',
        popover: {
          title: 'Appearance',
          description:
            'Switch light/dark theme here, or open Help & Guides for interactive tours.',
          side: 'bottom',
        },
      },
      {
        element: '#driver-theme-toggle',
        popover: {
          title: 'Theme',
          description: 'Toggle between light and dark mode anytime.',
          side: 'bottom',
        },
      },
      {
        element: '#driver-settings-help',
        popover: {
          title: 'Help & Guides',
          description: 'Jump to the Help page for feature walkthroughs and the welcome tour.',
          side: 'bottom',
        },
      },
      {
        element: '#driver-salary-input',
        popover: {
          title: 'Monthly Salary',
          description:
            'Update your monthly income here. All budget calculations automatically recalculate.',
          side: 'bottom',
        },
      },
      {
        element: '#driver-budget-rule',
        popover: {
          title: 'Budget Rule',
          description:
            'Customize your Needs/Wants/Savings percentage split. Must total 100%.',
          side: 'bottom',
        },
      },
      {
        element: '#driver-settings-categories',
        popover: {
          title: 'Categories',
          description:
            'Add, rename, or delete expense categories here. Each is tagged as a Need, Want, or Saving.',
          side: 'top',
        },
      },
      {
        element: '#driver-settings-payment-modes',
        popover: {
          title: 'Payment Methods',
          description:
            'Manage the payment methods available when logging an expense.',
          side: 'top',
        },
      },
    ]);
  }, 400);
}

function startPrivateModeTour(navigate: (path: string) => void) {
  navigate('/');
  setTimeout(() => {
    const toggle =
      (document.querySelector('#driver-private-toggle') as Element | null) ||
      (document.querySelector('#driver-private-toggle-mobile') as Element | null);

    const steps: DriveStep[] = [];
    if (toggle) {
      steps.push({
        element: toggle,
        popover: {
          title: 'Private Mode Toggle',
          description:
            'Tap this to activate Private Mode. Money amounts across the app are immediately hidden.',
          side: 'bottom',
        },
      });
    }
    if (document.querySelector('#driver-stats-row')) {
      steps.push({
        element: '#driver-stats-row',
        popover: {
          title: 'What gets hidden',
          description:
            'Salary, spent totals, ledger amounts, budgets, charts, and calendar figures are replaced with ••••. Percentages and progress bars remain visible.',
          side: 'bottom',
        },
      });
    }
    if (steps.length === 0) {
      steps.push({
        popover: {
          title: 'Private Mode',
          description: 'Use the eye icon in the header or sidebar to hide money amounts while sharing your screen.',
        },
      });
    }
    makeDriver(steps).drive();
  }, 400);
}
