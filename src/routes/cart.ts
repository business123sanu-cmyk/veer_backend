
import { Router } from 'express';
import { getCart } from '../controllers/cartController';
import { protect } from '../middleware/authMiddleware';

const router = Router();

router.get('/', protect, getCart);

export default router;
