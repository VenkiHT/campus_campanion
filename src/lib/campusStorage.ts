import type { CampusState } from '../types/campus';
import { NHCE_SEED_STATE } from '../data/nhceSeed';

const STORAGE_KEY = 'campus_companion_nhce_state_v1';

export function loadCampusState(): CampusState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(NHCE_SEED_STATE);
    const parsed = JSON.parse(raw) as Partial<CampusState>;
    if (!parsed || !parsed.profile || !Array.isArray(parsed.resources)) {
      return structuredClone(NHCE_SEED_STATE);
    }
    return {
      ...structuredClone(NHCE_SEED_STATE),
      ...parsed,
      profile: {
        ...NHCE_SEED_STATE.profile,
        ...parsed.profile,
      },
    };
  } catch {
    return structuredClone(NHCE_SEED_STATE);
  }
}

export function saveCampusState(state: CampusState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export function resetCampusState(): CampusState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore errors
  }
  return structuredClone(NHCE_SEED_STATE);
}
