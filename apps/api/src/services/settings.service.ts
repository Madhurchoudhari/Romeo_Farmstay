import { SettingScope } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export class SettingsService {
  /**
   * Resolves a configurable setting, checking FARMHOUSE scope first if farmhouseId is provided,
   * then falling back to GLOBAL scope, and finally the provided fallback.
   */
  static async getSetting<T>(
    key: string,
    fallback: T,
    farmhouseId?: string
  ): Promise<T> {
    if (farmhouseId) {
      const fhSetting = await prisma.setting.findUnique({
        where: {
          scope_farmhouseId_key: {
            scope: SettingScope.FARMHOUSE,
            farmhouseId,
            key,
          },
        },
      });
      if (fhSetting) {
        return fhSetting.value as T;
      }
    }

    const globalSetting = await prisma.setting.findFirst({
      where: {
        scope: SettingScope.GLOBAL,
        farmhouseId: null,
        key,
      },
    });

    if (globalSetting) {
      return globalSetting.value as T;
    }

    return fallback;
  }
}
