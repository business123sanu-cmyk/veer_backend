import { Router } from 'express';
import { getTransactions } from '../controllers/transactionController';
import { protect, admin } from '../middleware/authMiddleware';

const router = Router();

router.get('/', protect, admin, getTransactions);

export default router;
