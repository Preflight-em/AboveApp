import {
  buildHomeGuidedTourSteps,
  getHomeGuidedTourNavState,
  HOME_GUIDED_TOUR_STEPS,
} from '../HomeGuidedTourOverlay';

describe('HomeGuidedTourOverlay helpers', () => {
  test('supports previous navigation on every hint except the first', () => {
    expect(getHomeGuidedTourNavState(0)).toEqual({
      canGoBack: false,
      isLast: false,
    });
    expect(getHomeGuidedTourNavState(1)).toEqual({
      canGoBack: true,
      isLast: false,
    });
    expect(getHomeGuidedTourNavState(HOME_GUIDED_TOUR_STEPS.length - 1)).toEqual({
      canGoBack: true,
      isLast: true,
    });
  });

  test.each([
    [320, 667],
    [390, 844],
    [430, 932],
  ])('keeps cards and spotlights inside %sx%s screens', (screenWidth, screenHeight) => {
    const steps = buildHomeGuidedTourSteps({
      screenWidth,
      screenHeight,
      topPad: 54,
    });

    expect(steps).toHaveLength(4);
    for (const step of steps) {
      expect(step.card.left).toBeGreaterThanOrEqual(20);
      expect(step.card.left + step.card.width).toBeLessThanOrEqual(screenWidth);
      expect(step.card.top).toBeGreaterThanOrEqual(54);
      expect(step.card.top + 178).toBeLessThanOrEqual(screenHeight);

      expect(step.spotlight.left).toBeGreaterThanOrEqual(0);
      expect(step.spotlight.left + step.spotlight.width).toBeLessThanOrEqual(screenWidth);
      expect(step.spotlight.top).toBeGreaterThanOrEqual(54);
      expect(step.spotlight.top + step.spotlight.height).toBeLessThanOrEqual(screenHeight);

      expect(step.arrowLeft).toBeGreaterThanOrEqual(24);
      expect(step.arrowLeft).toBeLessThanOrEqual(step.card.width - 42);
    }
  });

  test('connects each hint card to its target with the expected arrow direction', () => {
    const steps = buildHomeGuidedTourSteps({
      screenWidth: 390,
      screenHeight: 844,
      topPad: 54,
    });

    expect(steps.map((step) => step.target)).toEqual([
      'primary-action',
      'profile-drone',
      'recent-flights',
      'profile-button',
    ]);
    expect(steps[0].arrow).toBe('up');
    expect(steps[1].arrow).toBe('up');
    expect(steps[2].arrow).toBe('down');
    expect(steps[3].arrow).toBe('up');
  });
});
