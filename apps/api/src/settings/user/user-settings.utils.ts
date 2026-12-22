import { PERMISSIONS } from "@repo/shared";

import {
  getDefaultAdminSettings,
  getDefaultStudentSettings,
} from "../constants/settings.constants";

import type { SettingsJSONContentSchema } from "../schemas/settings.schema";
import type { PermissionKey } from "@repo/shared";

export function getDefaultSettingsForPermissions(
  permissions: PermissionKey[],
): SettingsJSONContentSchema {
  if (permissions.includes(PERMISSIONS.SETTINGS_MANAGE)) return getDefaultAdminSettings();

  return getDefaultStudentSettings();
}
