
import { Router } from 'express';
import { uploadBulk } from '../controllers/bulkUploadController';
import { protect, admin } from '../middleware/authMiddleware';
import { uploadTempFile } from '../middleware/uploadMiddleware';

const router = Router();

router.post(
  '/',
  protect,
  admin,
  uploadTempFile.fields([
    { name: 'zipFile', maxCount: 1 },
    { name: 'dataFile', maxCount: 1 },
  ]),
  uploadBulk
);

export default router;
