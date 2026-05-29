import { Router } from 'express';
import { createRazorpayOrder, verifyRazorpayPayment, getRazorpayKey } from '../controllers/paymentController';
import { protect } from '../middleware/authMiddleware';

const router = Router();

router.get('/razorpay/key', getRazorpayKey);
router.post('/razorpay/create-order', protect, createRazorpayOrder);
router.post('/razorpay/verify', protect, verifyRazorpayPayment);

export default router;
