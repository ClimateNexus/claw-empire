import type {
  Agent,
  CompanySettings,
  Department,
  OfficePackProfile,
  RoomTheme,
  WorkflowPackKey,
} from "../types";
import type { RoomThemeMap } from "./types";
import {
  buildOfficePackPresentation,
  buildOfficePackStarterAgents,
  getOfficePackRoomThemes,
  normalizeOfficeWorkflowPack,
  resolveOfficePackSeedProvider,
  type UiLanguageLike,
} from "./office-workflow-pack";
import { resolvePackAgentViews, resolvePackDepartmentsForDisplay } from "./office-pack-display";

export function readHydratedPackSet(source: Pick<CompanySettings, "officePackHydratedPacks">): Set<string> {
  const raw = source.officePackHydratedPacks;
  if (!Array.isArray(raw)) return new Set<string>();
  return new Set(raw.map((value) => String(value ?? "").trim()).filter((value) => value.length > 0));
}

export function isOfficePackHydrated(
  packKey: WorkflowPackKey,
  source: Pick<CompanySettings, "officePackHydratedPacks">,
): boolean {
  if (packKey === "development") return false;
  return readHydratedPackSet(source).has(packKey);
}

export function resolveActiveOfficePackProfile(
  packKey: WorkflowPackKey,
  source: Pick<CompanySettings, "officePackProfiles">,
): OfficePackProfile | null {
  if (packKey === "development") return null;
  return source.officePackProfiles?.[packKey] ?? null;
}

export function buildOfficePackSeedProfile(params: {
  packKey: WorkflowPackKey;
  locale: UiLanguageLike;
  globalDepartments: Department[];
  globalAgents: Agent[];
  customRoomThemes: RoomThemeMap;
  settings: Pick<CompanySettings, "officePackProfiles">;
}): OfficePackProfile | null {
  const { packKey, locale, globalDepartments, globalAgents, customRoomThemes, settings } = params;
  if (packKey === "development") return null;

  const existingProfile = settings.officePackProfiles?.[packKey];
  if (existingProfile?.departments?.length && existingProfile?.agents?.length) {
    return null;
  }

  const presentation = buildOfficePackPresentation({
    packKey,
    locale,
    departments: globalDepartments,
    agents: globalAgents,
    customRoomThemes,
  });
  if (presentation.departments.length <= 0) return null;

  const starterDrafts = buildOfficePackStarterAgents({
    packKey,
    departments: presentation.departments,
    targetCount: 8,
    locale,
  });
  if (starterDrafts.length <= 0) return null;

  const now = Date.now();
  const seededAgents: Agent[] = starterDrafts.map((draft, index) => ({
    id: `${packKey}-seed-${index + 1}`,
    name: draft.name,
    name_ko: draft.name_ko,
    name_ja: draft.name_ja,
    name_zh: draft.name_zh,
    department_id: draft.department_id,
    role: draft.role,
    acts_as_planning_leader: draft.acts_as_planning_leader,
    cli_provider: resolveOfficePackSeedProvider({
      packKey,
      departmentId: draft.department_id,
      role: draft.role,
      seedIndex: index + 1,
      seedOrderInDepartment: draft.seed_order_in_department,
    }),
    avatar_emoji: draft.avatar_emoji,
    sprite_number: draft.sprite_number,
    personality: draft.personality,
    status: "idle",
    current_task_id: null,
    stats_tasks_done: 0,
    stats_xp: 0,
    created_at: now + index,
  }));

  return {
    departments: presentation.departments,
    agents: seededAgents,
    updated_at: now,
  };
}

type OfficePackUiState = {
  officePackKey: WorkflowPackKey;
  activePackProfile: OfficePackProfile | null;
  generatedOfficePresentation: {
    departments: Department[];
    agents: Agent[];
    roomThemes: Record<string, RoomTheme>;
  };
  seededPackAgents: Agent[];
  displayDepartments: Department[];
  officeScopedAgents: Agent[];
  displayAgents: Agent[];
  isHydratedOfficePack: boolean;
  managerDepartments: Department[];
  managerAgents: Agent[];
  officePresentation: {
    departments: Department[];
    agents: Agent[];
    roomThemes: Record<string, RoomTheme>;
  };
};

export function buildOfficePackUiState(params: {
  activeOfficeWorkflowPack: WorkflowPackKey;
  locale: UiLanguageLike;
  globalDepartments: Department[];
  globalAgents: Agent[];
  settings: Pick<CompanySettings, "officePackProfiles" | "officePackHydratedPacks">;
  customRoomThemes: RoomThemeMap;
}): OfficePackUiState {
  const { activeOfficeWorkflowPack, locale, globalDepartments, globalAgents, settings, customRoomThemes } = params;
  const officePackKey = normalizeOfficeWorkflowPack(activeOfficeWorkflowPack);
  const generatedOfficePresentation = buildOfficePackPresentation({
    packKey: officePackKey,
    locale,
    departments: globalDepartments,
    agents: globalAgents,
    customRoomThemes,
  });

  const activePackProfile = resolveActiveOfficePackProfile(officePackKey, settings);

  const seededPackAgents =
    officePackKey === "development"
      ? []
      : (activePackProfile?.agents ??
        buildOfficePackSeedProfile({
          packKey: officePackKey,
          locale,
          globalDepartments,
          globalAgents,
          customRoomThemes,
          settings,
        })?.agents ??
        []);

  const packProfileDepartments =
    officePackKey === "development"
      ? null
      : (activePackProfile?.departments ?? generatedOfficePresentation.departments);
  const packProfileAgents = officePackKey === "development" ? null : (activePackProfile?.agents ?? seededPackAgents);

  const isHydratedOfficePack = isOfficePackHydrated(officePackKey, settings);

  const displayDepartments = resolvePackDepartmentsForDisplay({
    packKey: officePackKey,
    globalDepartments,
    packDepartments: packProfileDepartments,
    preferPackProfile: !isHydratedOfficePack,
  });

  const { scopedAgents: officeScopedAgents, mergedAgents: displayAgents } = resolvePackAgentViews({
    packKey: officePackKey,
    globalAgents,
    packAgents: packProfileAgents,
  });

  const managerDepartments =
    officePackKey === "development"
      ? globalDepartments
      : isHydratedOfficePack
        ? displayDepartments
        : (activePackProfile?.departments ?? generatedOfficePresentation.departments);

  const managerAgents =
    officePackKey === "development"
      ? globalAgents
      : isHydratedOfficePack
        ? officeScopedAgents
        : (activePackProfile?.agents ?? seededPackAgents);

  const officePresentation =
    officePackKey === "development"
      ? generatedOfficePresentation
      : {
          departments: displayDepartments,
          agents: officeScopedAgents,
          roomThemes: {
            ...customRoomThemes,
            ...getOfficePackRoomThemes(officePackKey),
          },
        };

  return {
    officePackKey,
    activePackProfile,
    generatedOfficePresentation,
    seededPackAgents,
    displayDepartments,
    officeScopedAgents,
    displayAgents,
    isHydratedOfficePack,
    managerDepartments,
    managerAgents,
    officePresentation,
  };
}

export function buildOfficePackOverlayState(params: {
  activeOfficeWorkflowPack: WorkflowPackKey;
  globalDepartments: Department[];
  globalAgents: Agent[];
  settings: Pick<CompanySettings, "officePackProfiles">;
}): {
  activePackKey: WorkflowPackKey;
  activePackProfile: OfficePackProfile | null;
  overlayDepartments: Department[];
  overlayAgents: Agent[];
} {
  const { activeOfficeWorkflowPack, globalDepartments, globalAgents, settings } = params;
  const activePackKey = normalizeOfficeWorkflowPack(activeOfficeWorkflowPack);
  const activePackProfile = resolveActiveOfficePackProfile(activePackKey, settings);
  const overlayDepartments = resolvePackDepartmentsForDisplay({
    packKey: activePackKey,
    globalDepartments,
    packDepartments: activePackProfile?.departments ?? null,
  });
  const { mergedAgents: overlayAgents } = resolvePackAgentViews({
    packKey: activePackKey,
    globalAgents,
    packAgents: activePackProfile?.agents ?? null,
  });
  return { activePackKey, activePackProfile, overlayDepartments, overlayAgents };
}
