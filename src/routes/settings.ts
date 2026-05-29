
import { Router } from 'express';
import { getSettings, updateSettings } from '../controllers/settingsController';
import { protect, admin } from '../middleware/authMiddleware';

const router = Router();

router.route('/').get(getSettings).put(protect, admin, updateSettings);

export default router;
