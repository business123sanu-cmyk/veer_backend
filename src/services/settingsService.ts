import { SettingsRepository } from '../repositories/settingsRepository';
import { Settings } from '../types/models';

export class SettingsService {
  static async getSettings() {
    let settings = await SettingsRepository.find();
    if (!settings) {
      settings = await SettingsRepository.create({});
    }
    return this.formatSettings(settings);
  }

  static async updateSettings(data: Partial<Settings>) {
    let currentSettings = await SettingsRepository.find();
    if (!currentSettings) {
        return this.formatSettings(await SettingsRepository.create(data));
    }

    const mergedData: Partial<Settings> = {
        deliveryCharge: data.deliveryCharge !== undefined ? data.deliveryCharge : (currentSettings as any).deliverycharge,
        serviceablePincodes: data.serviceablePincodes !== undefined ? data.serviceablePincodes : (currentSettings as any).serviceablepincodes,
        contactPhone: data.contactPhone !== undefined ? data.contactPhone : (currentSettings as any).contactphone,
        contactEmail: data.contactEmail !== undefined ? data.contactEmail : (currentSettings as any).contactemail
    };

    const updated = await SettingsRepository.update(mergedData);
    return this.formatSettings(updated);
  }

  private static formatSettings(settings: any): Settings {
      return {
          id: settings.id,
          deliveryCharge: parseFloat(settings.deliverycharge || settings.deliveryCharge),
          serviceablePincodes: settings.serviceablepincodes || settings.serviceablePincodes,
          contactPhone: settings.contactphone || settings.contactPhone,
          contactEmail: settings.contactemail || settings.contactEmail,
      };
  }
}
