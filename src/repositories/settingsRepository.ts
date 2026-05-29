import prisma from '../config/prisma';
import { Settings } from '../types/models';

export class SettingsRepository {
  static async find(): Promise<Settings | null> {
    const settings = await prisma.settings.findFirst();
    // Map Decimal to number for compatibility if needed, but 'types/models' defines deliveryCharge as number (in interface) but Prisma returns Decimal.
    // The previous manual query returned numbers (pg returns strings for numeric, but node-pg might convert if configured, usually string).
    // Wait, typical node-pg returns string for DECIMAL. My formatSettings in Service handles parseFloat.
    // Prisma returns Decimal object (decimal.js).
    // I should cast to unknown then to Settings-like object if I want to rely on Service formatting.
    // Ideally, I convert Decimal to number here or let Service handle Decimal.
    // Service.formatSettings does: parseFloat(settings.deliverycharge).
    // Prisma result: settings.deliveryCharge (camelCase).
    // Service expects snake_case if it accesses `settings.deliverycharge`.
    // My previous `formatSettings` handled `settings.deliverycharge || settings.deliveryCharge`.
    // So if I return camelCase from here, Service should handle it if I updated `formatSettings` (which I did in previous turn).
    return settings as unknown as Settings | null; 
  }

  static async create(settings: Partial<Settings>): Promise<Settings> {
    const { deliveryCharge = 0, serviceablePincodes = '', contactPhone = '', contactEmail = '' } = settings;
    const result = await prisma.settings.create({
      data: {
        deliveryCharge,
        serviceablePincodes,
        contactPhone,
        contactEmail,
      },
    });
    return result as unknown as Settings;
  }

  static async update(settings: Partial<Settings>): Promise<Settings> {
    // Settings usually singleton row 1?
    // "UPDATE settings SET ..." updates all rows or usually there's only one.
    // Prisma needs a where.
    const first = await prisma.settings.findFirst();
    if (!first) throw new Error("No settings to update");

    const { deliveryCharge, serviceablePincodes, contactPhone, contactEmail } = settings;
    const result = await prisma.settings.update({
      where: { id: first.id },
      data: {
        deliveryCharge,
        serviceablePincodes,
        contactPhone,
        contactEmail,
      },
    });
    return result as unknown as Settings;
  }
}
