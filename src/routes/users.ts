
import { Router } from 'express';
import { getUsers, getUserById, getUserOrders, addAddress, updateAddress, deleteAddress, setDefaultAddress, updateUser, deleteUser } from '../controllers/userController';
import { protect, admin } from '../middleware/authMiddleware';

const router = Router();

router.route('/').get(protect, admin, getUsers);
router.route('/:id')
  .get(protect, getUserById)
  .put(protect, updateUser)
  .delete(protect, admin, deleteUser); // Added DELETE route for deleting user
router.route('/:id/orders').get(protect, admin, getUserOrders);

// Address management routes
router.route('/:id/addresses').post(protect, addAddress);
router.route('/:id/addresses/:addressId')
  .put(protect, updateAddress)
  .delete(protect, deleteAddress);
router.route('/:id/addresses/:addressId/default').put(protect, setDefaultAddress);

export default router;
