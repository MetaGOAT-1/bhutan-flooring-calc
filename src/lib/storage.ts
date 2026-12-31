/**
 * localStorage persistence helpers for v1 (no backend required).
 * Saves and restores the list of projects and the active project ID safely,
 * catching JSON parse errors or storage quota errors gracefully.
 */

import { DEFAULT_PRICING, createDefaultMeta, createStarterProject } from './presets';
import type { FloorPlanProject } from '../types/floorPlan';

const STORAGE_PROJECTS_KEY = 'drukfloor_projects_v1';
const STORAGE_ACTIVE_KEY = 'drukfloor_active_project_v1';

export interface StoredWorkspace {
  projects: FloorPlanProject[];
  activeProjectId: string;
}

/** Deep-merges loaded pricing/meta with defaults so older saved projects stay valid. */
function normalizeProject(raw: Partial<FloorPlanProject>): FloorPlanProject {
  const fallback = createStarterProject();
  return {
    id: raw.id || fallback.id,
    name: raw.name || 'Untitled Project',
    updatedAt: raw.updatedAt || new Date().toISOString(),
    shapes: Array.isArray(raw.shapes) ? raw.shapes : [],
    pricing: {
      ...DEFAULT_PRICING,
      ...(raw.pricing ?? {}),
      exchangeRates: {
        ...DEFAULT_PRICING.exchangeRates,
        ...(raw.pricing?.exchangeRates ?? {}),
      },
    },
    meta: {
      ...createDefaultMeta(),
      ...(raw.meta ?? {}),
    },
  };
}

export function loadWorkspace(): StoredWorkspace {
  try {
    const rawList = localStorage.getItem(STORAGE_PROJECTS_KEY);
    const activeId = localStorage.getItem(STORAGE_ACTIVE_KEY);

    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const projects = parsed.map((item) => normalizeProject(item));
        const validActive = projects.some((p) => p.id === activeId)
          ? (activeId as string)
          : projects[0].id;
        return { projects, activeProjectId: validActive };
      }
    }
  } catch {
    // Fall back to a fresh starter project if storage is corrupt or unavailable
  }

  const starter = createStarterProject();
  return {
    projects: [starter],
    activeProjectId: starter.id,
  };
}

export function saveWorkspace(projects: FloorPlanProject[], activeProjectId: string): void {
  try {
    localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(projects));
    localStorage.setItem(STORAGE_ACTIVE_KEY, activeProjectId);
  } catch {
    // Ignore storage quota or private browsing write failures silently
  }
}
