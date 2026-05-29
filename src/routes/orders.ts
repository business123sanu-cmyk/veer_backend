
import { Router } from 'express';
import { getOrders, getOrderById, updateOrderStatus, createOrder, getUserOrders, getUserOrderById, cancelOrder, createPendingOrder, bulkUpdateOrderStatus } from '../controllers/orderController';
import { protect, admin } from '../middleware/authMiddleware';

const router = Router();

router.route('/').post(protect, createOrder).get(protect, admin, getOrders);
router.put('/bulk-update-status', protect, admin, bulkUpdateOrderStatus);
router.post('/pending', protect, createPendingOrder);
router.route('/my-orders').get(protect, getUserOrders);
router.route('/my-orders/:id').get(protect, getUserOrderById); // New route for single user order
router.route('/my-orders/:id/cancel').put(protect, cancelOrder); // New route for cancelling an order
router.route('/:id').get(protect, admin, getOrderById).put(protect, admin, updateOrderStatus);

export default router;
