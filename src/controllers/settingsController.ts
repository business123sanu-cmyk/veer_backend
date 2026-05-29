import { Request, Response } from 'express';
import { SettingsService } from '../services/settingsService';

interface AuthRequest extends Request {
  user?: { id: string; role: string };
}

export const getSettings = async (req: AuthRequest, res: Response) => {
  try {
    const settings = await SettingsService.getSettings();
    res.json(settings);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateSettings = async (req: AuthRequest, res: Response) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ message: 'Not authorized to update settings' });
  }

  try {
    const settings = await SettingsService.updateSettings(req.body);
    res.json(settings);
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
