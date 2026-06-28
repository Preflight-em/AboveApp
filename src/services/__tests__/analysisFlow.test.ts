import {
  checklistViewForCondition,
  initialStages,
  runFlightAnalysis,
  STAGE_ORDER,
  type AnalysisFlowDeps,
  type ChecklistStage,
  type ChecklistStageId,
} from '../analysisFlow';
import { MISSING_GUST_REASON } from '../conditionChecks';
import type { EnsureLocationResult } from '@/utils/ensureLocation';

const COORD = { latitude: 32.0853, longitude: 34.7818 };

const GOOD_WEATHER = {
  windSpeed: 10, visibility: 10_000, temperature: 22, condition: 'Clear',
  windDirection: 180, windGust: 18, humidity: 50, locationName: '',
};
const OPEN_AIRSPACE = { recommendation: 'SAFE_TO_FLY', maxPermittedAltitude: 120, checkedAt: '2026-06-23T10:00:00.000Z' };

function makeDeps(overrides: Partial<AnalysisFlowDeps> = {}): {
  deps: AnalysisFlowDeps;
  snapshots: ChecklistStage[][];
  events: string[];
} {
  const snapshots: ChecklistStage[][] = [];
  const events: string[] = [];
  const deps: AnalysisFlowDeps = {
    checkType: 'planned',
    center: COORD,
    radius: 50,
    licenseAltLimit: 120,
    acquireLocation: async (): Promise<EnsureLocationResult> => {
      events.push('acquireLocation');
      return { ok: true, coordinate: COORD };
    },
    resolveCity: async () => { events.push('resolveCity'); return 'תל אביב-יפו'; },
    fetchWeather: async () => { events.push('fetchWeather'); return { ...GOOD_WEATHER }; },
    fetchAirspace: async () => { events.push('fetchAirspace'); return { ...OPEN_AIRSPACE }; },
    onStages: (s) => { snapshots.push(s); },
    ...overrides,
  };
  return { deps, snapshots, events };
}

const last = (snapshots: ChecklistStage[][]) => snapshots[snapshots.length - 1];
const stageOf = (stages: ChecklistStage[], id: ChecklistStageId) => stages.find((s) => s.id === id)!;

describe('runFlightAnalysis — happy path', () => {
  test('reaches a ready result with all stages terminal and the city persisted', async () => {
    const { deps, snapshots } = makeDeps();
    const outcome = await runFlightAnalysis(deps);

    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;

    const stages = last(snapshots);
    expect(stageOf(stages, 'location').state).toBe('success');
    expect(stageOf(stages, 'city').state).toBe('success');
    expect(stageOf(stages, 'city').value).toBe('תל אביב-יפו');
    expect(stageOf(stages, 'weather').state).toBe('success');
    expect(stageOf(stages, 'compute').state).toBe('success');

    expect(outcome.result.weather.locationName).toBe('תל אביב-יפו');
    expect(outcome.result.weather.windGust).toBe(18);
    expect(outcome.result.risk.level).toBe('green');
  });

  test('uses a provided center without acquiring GPS', async () => {
    const { deps, events } = makeDeps();
    await runFlightAnalysis(deps);
    expect(events).not.toContain('acquireLocation');
  });

  test('immediate analysis retrieves location during the location checklist step', async () => {
    const gpsCoord = { latitude: 31.7683, longitude: 35.2137 };
    const { deps, events } = makeDeps({
      checkType: 'immediate',
      center: null,
      acquireLocation: async () => {
        events.push('acquireLocation');
        return { ok: true, coordinate: gpsCoord };
      },
    });
    const outcome = await runFlightAnalysis(deps);

    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;
    expect(events).toContain('acquireLocation');
    expect(outcome.result.center).toEqual(gpsCoord);
  });

  test('planned analysis uses the selected center and does not overwrite it with GPS', async () => {
    const gpsCoord = { latitude: 31.7683, longitude: 35.2137 };
    const { deps, events } = makeDeps({
      checkType: 'planned',
      center: COORD,
      acquireLocation: async () => {
        events.push('acquireLocation');
        return { ok: true, coordinate: gpsCoord };
      },
    });
    const outcome = await runFlightAnalysis(deps);

    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;
    expect(events).not.toContain('acquireLocation');
    expect(outcome.result.center).toEqual(COORD);
  });

  test('immediate result carries the GPS center, resolved label and analyzed radius', async () => {
    const gpsCoord = { latitude: 31.7683, longitude: 35.2137 };
    const { deps } = makeDeps({
      checkType: 'immediate',
      center: null,
      radius: 300,
      acquireLocation: async () => ({ ok: true, coordinate: gpsCoord }),
      resolveCity: async () => 'ירושלים',
    });
    const outcome = await runFlightAnalysis(deps);

    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;
    expect(outcome.result.center).toEqual(gpsCoord);
    expect(outcome.result.radius).toBe(300);
    expect(outcome.result.weather.locationName).toBe('ירושלים');
  });

  test('planned result carries the selected center and the analyzed radius', async () => {
    const { deps } = makeDeps({
      checkType: 'planned',
      center: COORD,
      radius: 500,
    });
    const outcome = await runFlightAnalysis(deps);

    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;
    expect(outcome.result.center).toEqual(COORD);
    expect(outcome.result.radius).toBe(500);
  });

  test('stages start pending and end terminal; awaited steps pass through active', async () => {
    const { deps, snapshots } = makeDeps();
    await runFlightAnalysis(deps);

    // The very first snapshot is all-pending.
    expect(snapshots[0].every((s) => s.state === 'pending')).toBe(true);

    // Stages backed by their own async step show a live "active" phase. The
    // weather-derived rows (wind/visibility/temperature/sky) are computed from
    // the single weather response, so they go pending → terminal without a
    // separate active phase — they are never faked into a loading state.
    const HAS_ACTIVE_PHASE: ChecklistStageId[] = ['location', 'city', 'weather', 'airspace', 'compute'];

    for (const id of STAGE_ORDER) {
      const states = snapshots.map((snap) => stageOf(snap, id).state);
      expect(states[0]).toBe('pending');
      if (HAS_ACTIVE_PHASE.includes(id)) expect(states).toContain('active');
      expect(['success', 'warning', 'failure']).toContain(states[states.length - 1]);
    }
  });
});

describe('runFlightAnalysis — criticality', () => {
  test('critical location failure blocks Summary (no ready outcome)', async () => {
    const { deps, snapshots } = makeDeps({
      checkType: 'immediate',
      center: null,
      acquireLocation: async () => ({ ok: false, kind: 'permission_denied', canOpenSettings: false }),
    });
    const outcome = await runFlightAnalysis(deps);

    expect(outcome.status).toBe('location_error');
    if (outcome.status !== 'location_error') return;
    expect(outcome.failure.kind).toBe('permission_denied');
    expect(stageOf(last(snapshots), 'location').state).toBe('failure');
  });

  test('invalid provided coordinates fall back to GPS acquisition', async () => {
    const { deps, events } = makeDeps({ checkType: 'immediate', center: { latitude: 999, longitude: 999 } });
    await runFlightAnalysis(deps);
    expect(events).toContain('acquireLocation');
  });

  test('planned checks with missing coordinates fail location instead of using GPS', async () => {
    const { deps, events } = makeDeps({
      checkType: 'planned',
      center: null,
    });
    const outcome = await runFlightAnalysis(deps);

    expect(outcome.status).toBe('location_error');
    expect(events).not.toContain('acquireLocation');
  });

  test('airspace failure can never produce a green result', async () => {
    const { deps, snapshots } = makeDeps({ fetchAirspace: async () => null });
    const outcome = await runFlightAnalysis(deps);

    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;
    expect(outcome.result.risk.level).not.toBe('green');
    expect(stageOf(last(snapshots), 'airspace').state).toBe('failure');
  });
});

describe('runFlightAnalysis — non-critical resilience', () => {
  test('weather failure continues to airspace and still reaches a result', async () => {
    const { deps, snapshots, events } = makeDeps({ fetchWeather: async () => null });
    const outcome = await runFlightAnalysis(deps);

    expect(outcome.status).toBe('ready');
    expect(events).toContain('fetchAirspace'); // later stages still ran
    const stages = last(snapshots);
    expect(stageOf(stages, 'weather').state).toBe('failure');
    expect(stageOf(stages, 'wind').state).toBe('failure'); // no data → "לא הושלם"
  });

  test('unavailable weather parameters are preserved into the persisted result', async () => {
    const { deps } = makeDeps({ fetchWeather: async () => null });
    const outcome = await runFlightAnalysis(deps);
    if (outcome.status !== 'ready') throw new Error('expected ready');

    const wind = outcome.result.parameters.find((p) => p.key === 'wind')!;
    expect(wind.status).toBe('unavailable');
    expect(wind.value).toBeNull();
  });

  test('real gusts are passed into persisted parameters without a checklist stage', async () => {
    const { deps, snapshots } = makeDeps();
    const outcome = await runFlightAnalysis(deps);
    if (outcome.status !== 'ready') throw new Error('expected ready');

    // No gusts checklist stage exists at all.
    expect(STAGE_ORDER).not.toContain('gusts' as ChecklistStageId);
    expect(last(snapshots).some((s) => (s.id as string) === 'gusts')).toBe(false);

    // Gusts persist in the result from the real provider value.
    const gusts = outcome.result.parameters.find((p) => p.key === 'gusts')!;
    expect(gusts).toMatchObject({
      value: '18',
      unit: 'קמ"ש',
      status: 'ok',
      unavailable: false,
    });
    expect(outcome.result.risk.level).toBe('green');
  });

  test('missing gusts do not mask an unsuitable average wind result', async () => {
    const { deps } = makeDeps({
      fetchWeather: async () => ({ ...GOOD_WEATHER, windSpeed: 38, windGust: null }),
    });
    const outcome = await runFlightAnalysis(deps);
    if (outcome.status !== 'ready') throw new Error('expected ready');

    const wind = outcome.result.parameters.find((p) => p.key === 'wind')!;
    const gusts = outcome.result.parameters.find((p) => p.key === 'gusts')!;
    expect(wind).toMatchObject({ value: '38', status: 'unsuitable' });
    expect(gusts).toMatchObject({
      value: null,
      status: 'unavailable',
      message: MISSING_GUST_REASON,
      unavailable: true,
    });
    expect(outcome.result.weather.windGust).toBeNull();
    expect(outcome.result.risk.level).toBe('red');
    expect(outcome.result.risk.reasons).toContain(MISSING_GUST_REASON);
  });

  test('missing gusts alone make the final result caution with clear Hebrew copy', async () => {
    const { deps } = makeDeps({
      fetchWeather: async () => ({ ...GOOD_WEATHER, windSpeed: 10, windGust: null }),
    });
    const outcome = await runFlightAnalysis(deps);
    if (outcome.status !== 'ready') throw new Error('expected ready');

    const gusts = outcome.result.parameters.find((p) => p.key === 'gusts')!;
    expect(gusts).toMatchObject({
      value: null,
      status: 'unavailable',
      message: MISSING_GUST_REASON,
    });
    expect(outcome.result.risk.level).toBe('yellow');
    expect(outcome.result.risk.reasons).toContain(MISSING_GUST_REASON);
  });

  test('blocked airspace remains dominant when gust data is also missing', async () => {
    const { deps } = makeDeps({
      fetchWeather: async () => ({ ...GOOD_WEATHER, windGust: null }),
      fetchAirspace: async () => ({ ...OPEN_AIRSPACE, isRestricted: true }),
    });
    const outcome = await runFlightAnalysis(deps);
    if (outcome.status !== 'ready') throw new Error('expected ready');

    expect(outcome.result.risk.level).toBe('red');
    expect(outcome.result.risk.reasons[0]).toBe('אזור מוגבל פעיל');
    expect(outcome.result.risk.reasons).toContain(MISSING_GUST_REASON);
  });
});

describe('runFlightAnalysis — city metadata', () => {
  test('city lookup runs only after a valid coordinate and exactly once', async () => {
    const { deps, events } = makeDeps();
    await runFlightAnalysis(deps);

    expect(events.filter((e) => e === 'resolveCity')).toHaveLength(1);
    // resolveCity is started after the weather fetch begins, never before location.
    expect(events.indexOf('resolveCity')).toBeGreaterThan(-1);
    expect(events[0]).not.toBe('resolveCity');
  });

  test('failed city lookup degrades to a warning without blocking Summary', async () => {
    const { deps, snapshots } = makeDeps({ resolveCity: async () => { throw new Error('geocode down'); } });
    const outcome = await runFlightAnalysis(deps);

    expect(outcome.status).toBe('ready');
    if (outcome.status !== 'ready') return;
    expect(outcome.result.weather.locationName).toBe('');
    const city = stageOf(last(snapshots), 'city');
    expect(city.state).toBe('warning');
    expect(city.statusText).toBe('לא הצלחנו לזהות את העיר');
  });

  test('blank reverse-geocode values are treated as no label', async () => {
    const { deps } = makeDeps({ resolveCity: async () => '   ' });
    const outcome = await runFlightAnalysis(deps);
    if (outcome.status !== 'ready') throw new Error('expected ready');
    expect(outcome.result.weather.locationName).toBe('');
  });
});

describe('runFlightAnalysis — cancellation', () => {
  test('cancellation after location yields a cancelled outcome and no result', async () => {
    let cancelled = false;
    const { deps } = makeDeps({
      fetchWeather: async () => { cancelled = true; return { ...GOOD_WEATHER }; },
      isCancelled: () => cancelled,
    });
    const outcome = await runFlightAnalysis(deps);
    expect(outcome.status).toBe('cancelled');
  });
});

describe('checklistViewForCondition', () => {
  test('maps condition statuses onto checklist state + tone', () => {
    expect(checklistViewForCondition('suitable')).toEqual({ state: 'success', tone: 'success' });
    expect(checklistViewForCondition('caution')).toEqual({ state: 'warning', tone: 'warning' });
    expect(checklistViewForCondition('unsuitable')).toEqual({ state: 'failure', tone: 'danger' });
    expect(checklistViewForCondition('error')).toEqual({ state: 'failure', tone: 'neutral' });
  });
});

describe('initialStages', () => {
  test('starts every real stage pending and excludes gusts', () => {
    const stages = initialStages();
    expect(stages.map((s) => s.id)).toEqual(STAGE_ORDER);
    expect(stages.every((s) => s.state === 'pending')).toBe(true);
  });
});
