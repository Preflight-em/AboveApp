import type { FlightCheckResult, FlightParameterStatus } from '@/types/flight';
import type { ChecklistStage } from './analysisFlow';

export const ANALYSIS_CHECKLIST_MIN_VISIBLE_MS = 3_600;
export const ANALYSIS_CHECKLIST_STEP_INTERVAL_MS = 650;

export type AnalysisChecklistStepId =
  | 'location'
  | 'weather'
  | 'wind'
  | 'airspace'
  | 'result';

export type AnalysisChecklistStepState =
  | 'pending'
  | 'loading'
  | 'success'
  | 'warning'
  | 'error';

export interface AnalysisChecklistStep {
  id: AnalysisChecklistStepId;
  label: string;
  icon: string;
  state: AnalysisChecklistStepState;
  statusText: string;
}

const PRODUCT_STEPS: Array<{
  id: AnalysisChecklistStepId;
  label: string;
  icon: string;
}> = [
  { id: 'location', label: 'איתור מיקום', icon: 'map-pin' },
  { id: 'weather', label: 'בדיקת מזג אוויר', icon: 'cloud' },
  { id: 'wind', label: 'בדיקת רוח ומשבים', icon: 'wind' },
  { id: 'airspace', label: 'בדיקת אזורי טיסה מוגבלים', icon: 'shield' },
  { id: 'result', label: 'הכנת תוצאה', icon: 'clipboard' },
];

export const ANALYSIS_CHECKLIST_STEP_COUNT = PRODUCT_STEPS.length;

const STATUS_TEXT: Record<AnalysisChecklistStepState, string> = {
  pending: 'ממתין',
  loading: 'בודקים...',
  success: 'הושלם',
  warning: 'דורש תשומת לב',
  error: 'לא הושלם',
};

const STATE_RANK: Record<AnalysisChecklistStepState, number> = {
  success: 0,
  pending: 1,
  loading: 2,
  warning: 3,
  error: 4,
};

export function remainingChecklistDelayMs(
  elapsedMs: number,
  minimumMs: number = ANALYSIS_CHECKLIST_MIN_VISIBLE_MS,
): number {
  return Math.max(0, minimumMs - elapsedMs);
}

export function buildAnalysisChecklist(
  stages: ChecklistStage[],
  result: FlightCheckResult | null,
  revealedStepCount: number,
): AnalysisChecklistStep[] {
  const byId = new Map(stages.map((stage) => [stage.id, stage]));
  const actualStates: Record<AnalysisChecklistStepId, AnalysisChecklistStepState> = {
    location: stateFromStage(byId.get('location')),
    weather: strictestState([
      stateFromStage(byId.get('weather')),
      stateFromStage(byId.get('visibility')),
      stateFromStage(byId.get('temperature')),
      stateFromStage(byId.get('sky')),
    ]),
    wind: windState(byId.get('wind'), result),
    airspace: stateFromStage(byId.get('airspace')),
    result: stateFromStage(byId.get('compute')),
  };

  return PRODUCT_STEPS.map((step, index) => {
    const state = displayState(index, actualStates[step.id], revealedStepCount);
    return {
      ...step,
      state,
      statusText: STATUS_TEXT[state],
    };
  });
}

function displayState(
  index: number,
  actualState: AnalysisChecklistStepState,
  revealedStepCount: number,
): AnalysisChecklistStepState {
  if (index > revealedStepCount) return 'pending';
  if (index < revealedStepCount) {
    return actualState === 'pending' ? 'loading' : actualState;
  }
  if (actualState === 'warning' || actualState === 'error') return actualState;
  return 'loading';
}

function windState(
  windStage: ChecklistStage | undefined,
  result: FlightCheckResult | null,
): AnalysisChecklistStepState {
  if (!result) return stateFromStage(windStage);

  const wind = result.parameters.find((parameter) => parameter.key === 'wind');
  const gusts = result.parameters.find((parameter) => parameter.key === 'gusts');
  return strictestState([
    stateFromParameterStatus(wind?.status),
    stateFromParameterStatus(gusts?.status),
  ]);
}

function stateFromStage(stage: ChecklistStage | undefined): AnalysisChecklistStepState {
  if (!stage) return 'pending';
  switch (stage.state) {
    case 'pending':
      return 'pending';
    case 'active':
      return 'loading';
    case 'success':
      return 'success';
    case 'warning':
      return 'warning';
    case 'failure':
      return stage.tone === 'danger' ? 'error' : 'warning';
  }
}

function stateFromParameterStatus(status: FlightParameterStatus | undefined): AnalysisChecklistStepState {
  switch (status) {
    case 'ok':
      return 'success';
    case 'caution':
      return 'warning';
    case 'unsuitable':
      return 'error';
    case 'unavailable':
      return 'warning';
    default:
      return 'pending';
  }
}

function strictestState(states: AnalysisChecklistStepState[]): AnalysisChecklistStepState {
  return states.reduce((strictest, state) =>
    STATE_RANK[state] > STATE_RANK[strictest] ? state : strictest,
  'success');
}
