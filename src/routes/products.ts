import { Router } from 'express';
import { 
  getProducts, 
  searchProducts, 
  getProductById, 
  getDiscountedProducts, 
  getTopSellingProducts,
  createProduct,
  updateProduct,
  archiveProduct,
  unarchiveProduct,
  getLowStockProducts,
  getBlockingOrders
} from '../controllers/productController';
import { protect, admin } from '../middleware/authMiddleware';
import { uploadProductImage as upload } from '../middleware/uploadMiddleware';
import { validateRequest } from '../middleware/validationMiddleware';
import { productSchema } from '../utils/validationSchemas';

const router = Router();

router.route('/')
  .get(getProducts)
  .post(protect, admin, upload.any(), validateRequest(productSchema), createProduct);

router.get('/search', searchProducts);
router.get('/discounted', getDiscountedProducts);
router.get('/top-selling', getTopSellingProducts);
router.get('/low-stock', protect, admin, getLowStockProducts);

router.route('/:id')
  .get(getProductById)
  .put(protect, admin, upload.any(), validateRequest(productSchema), updateProduct);

router.put('/:id/archive', protect, admin, archiveProduct);
router.put('/:id/unarchive', protect, admin, unarchiveProduct);
router.get('/:id/blocking-orders', protect, admin, getBlockingOrders);

export default router;