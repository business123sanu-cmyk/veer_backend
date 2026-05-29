import { Request, Response } from 'express';
import { DashboardService } from '../services/dashboardService';

export const getDashboardStats = async (req: Request, res: Response) => {
  try {
    const stats = await DashboardService.getStats();
    res.json(stats);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};