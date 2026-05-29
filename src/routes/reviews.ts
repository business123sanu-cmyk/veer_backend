import { Router } from 'express';
import { submitReview } from '../controllers/reviewController';
import { protect } from '../middleware/authMiddleware';

const router = Router();

router.route('/:productId/reviews').post(protect, submitReview);

export default router;
