import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  TOUR_MOBILE_MAX_WIDTH,
  getTourLayout,
  isMobileTourViewport,
  getMobileTourBottomReserve,
  buildWelcomeSteps,
  buildAddExpenseSteps,
  buildSmartEntrySteps,
  buildPrivateModeSteps,
  buildDashboardSteps,
  buildInsightsSteps,
  buildSettingsSteps,
  existingSteps,
} from './useTour';
import type { DriveStep } from 'driver.js';

function elementSelectors(steps: DriveStep[]): string[] {
  return steps
    .map(s => s.element)
    .filter((el): el is string => typeof el === 'string');
}

describe('tour layout breakpoint', () => {
  it('treats widths at or below md as mobile', () => {
    expect(isMobileTourViewport(360)).toBe(true);
    expect(isMobileTourViewport(390)).toBe(true);
    expect(isMobileTourViewport(430)).toBe(true);
    expect(isMobileTourViewport(TOUR_MOBILE_MAX_WIDTH)).toBe(true);
    expect(getTourLayout(390)).toBe('mobile');
  });

  it('treats md and above as desktop', () => {
    expect(isMobileTourViewport(TOUR_MOBILE_MAX_WIDTH + 1)).toBe(false);
    expect(isMobileTourViewport(1280)).toBe(false);
    expect(getTourLayout(1280)).toBe('desktop');
  });
});

describe('welcome tour step selection', () => {
  it('uses mobile nav / header targets on phone', () => {
    const selectors = elementSelectors(buildWelcomeSteps('mobile'));
    expect(selectors).toContain('#driver-nav-mobile');
    expect(selectors).toContain('#driver-private-toggle-mobile');
    expect(selectors).toContain('#driver-settings-nav-mobile');
    expect(selectors).not.toContain('#driver-nav-sidebar');
    expect(selectors).not.toContain('#driver-private-toggle');
    expect(selectors).not.toContain('#driver-settings-nav');
    expect(selectors).toHaveLength(6);
  });

  it('uses sidebar targets on desktop', () => {
    const selectors = elementSelectors(buildWelcomeSteps('desktop'));
    expect(selectors).toContain('#driver-nav-sidebar');
    expect(selectors).toContain('#driver-private-toggle');
    expect(selectors).toContain('#driver-settings-nav');
    expect(selectors).not.toContain('#driver-nav-mobile');
    expect(selectors).not.toContain('#driver-private-toggle-mobile');
    expect(selectors).toHaveLength(6);
  });
});

describe('feature tour step selection', () => {
  it('keeps add-expense steps on always-present amount-step targets', () => {
    for (const layout of ['mobile', 'desktop'] as const) {
      const selectors = elementSelectors(buildAddExpenseSteps(layout));
      expect(selectors).toContain('#driver-add-expense');
      expect(selectors).toContain('#driver-expense-amount');
      expect(selectors).toContain('#driver-smart-entry');
      expect(selectors).not.toContain('#driver-expense-suggestions');
    }
  });

  it('builds a smart-entry tour with private-mode target per layout', () => {
    expect(elementSelectors(buildSmartEntrySteps('mobile'))).toContain(
      '#driver-private-toggle-mobile'
    );
    expect(elementSelectors(buildSmartEntrySteps('desktop'))).toContain('#driver-private-toggle');
    expect(elementSelectors(buildSmartEntrySteps('mobile'))).toContain('#driver-smart-entry');
  });

  it('picks private-mode toggle by layout', () => {
    expect(elementSelectors(buildPrivateModeSteps('mobile'))[0]).toBe(
      '#driver-private-toggle-mobile'
    );
    expect(elementSelectors(buildPrivateModeSteps('desktop'))[0]).toBe('#driver-private-toggle');
  });

  it('keeps shared page tours layout-agnostic', () => {
    expect(elementSelectors(buildDashboardSteps('mobile')).length).toBe(3);
    expect(elementSelectors(buildInsightsSteps()).length).toBe(4);
    expect(elementSelectors(buildSettingsSteps()).length).toBe(7);
  });
});

describe('existingSteps filtering', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="driver-add-expense"></div>
      <div id="driver-stats-row"></div>
      <div id="driver-budget-cards"></div>
      <nav id="driver-nav-mobile"></nav>
      <button id="driver-private-toggle-mobile"></button>
      <a id="driver-settings-nav-mobile"></a>
      <div id="driver-expense-amount"></div>
      <div id="driver-smart-entry"></div>
    `;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('does not silently drop most of the mobile welcome tour when targets exist', () => {
    const built = buildWelcomeSteps('mobile');
    const filtered = existingSteps(built);
    expect(filtered.length).toBe(built.length);
    expect(filtered.length).toBeGreaterThanOrEqual(5);
  });

  it('drops only missing selectors', () => {
    const steps = existingSteps([
      { element: '#driver-add-expense', popover: { title: 'a', description: 'b' } },
      { element: '#driver-missing', popover: { title: 'a', description: 'b' } },
      { popover: { title: 'plain', description: 'ok' } },
    ]);
    expect(steps).toHaveLength(2);
  });
});

describe('mobile tour bottom reserve', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('uses the top of #driver-nav-mobile when present', () => {
    document.body.innerHTML = `<nav id="driver-nav-mobile" style="position:fixed;left:0;right:0;bottom:0;height:80px;"></nav>`;
    const nav = document.getElementById('driver-nav-mobile')!;
    const top = nav.getBoundingClientRect().top;
    const expected = window.innerHeight - top + 8;
    expect(getMobileTourBottomReserve()).toBe(expected);
  });

  it('falls back without the mobile nav', () => {
    document.body.innerHTML = '';
    expect(getMobileTourBottomReserve()).toBeGreaterThanOrEqual(72);
  });
});
