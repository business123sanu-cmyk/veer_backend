import multer from 'multer';

import { CloudinaryStorage } from 'multer-storage-cloudinary';
import dotenv from 'dotenv';
import path from 'path';
import cloudinary from '../config/cloudinaryConfig';

// Multer storage for Cloudinary (for single product image upload)
const cloudinaryStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    // @ts-ignore
    folder: 'veer-electronics',
    public_id: (req: any, file: any) => file.originalname.split('.')[0] + '-' + Date.now(),
  },
});

export const uploadProductImage = multer({ storage: cloudinaryStorage });

// Multer storage for temporary disk storage (for bulk image zip upload)
const diskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../../uploads')); // Temporary upload directory
  },
  filename: (req, file, cb) => {
    cb(null, `${file.fieldname}-${Date.now()}${path.extname(file.originalname)}`);
  },
});

export const uploadTempFile = multer({ 
  storage: diskStorage,
  limits: { fileSize: 2 * 1024 * 1024 * 1024 } // 2GB limit
});