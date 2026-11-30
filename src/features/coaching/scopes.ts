import type { CoachScope } from '@/api/endpoints';

export const ALL_SCOPES: CoachScope[] = ['nutrition', 'workouts', 'body', 'photos', 'plan_editing'];

export const SCOPE_LABELS: Record<CoachScope, string> = {
  nutrition: 'Nutrition',
  workouts: 'Workouts',
  body: 'Body metrics',
  photos: 'Progress photos',
  plan_editing: 'Plan editing',
};

export const toggleScope = (list: CoachScope[], s: CoachScope) =>
  list.includes(s) ? list.filter((x) => x !== s) : [...list, s];
