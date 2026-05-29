
import { Request, Response } from 'express';
import AdmZip from 'adm-zip';
import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';
import os from 'os';
import csv from 'csv-parser';
import * as XLSX from 'xlsx';
import pool from '../config/db';
import cache from '../cache';
import pLimit from 'p-limit';

interface AuthRequest extends Request {
  user?: { id: string; role: string };
}



interface UploadedFiles {
  zipFile?: Express.Multer.File[];
  dataFile?: Express.Multer.File[];
}

const processImages = async (zipFilePath: string): Promise<{ [key: string]: string }> => {
  const imageMap: { [key: string]: string } = {};
  const tempDir = path.join(os.tmpdir(), `bulk-images-${Date.now()}`);
  fs.mkdirSync(tempDir, { recursive: true });

  try {
    const zip = new AdmZip(zipFilePath);
    zip.extractAllTo(tempDir, true);

    const getAllFiles = (dirPath: string, arrayOfFiles: string[] = []): string[] => {
      const files = fs.readdirSync(dirPath);
      files.forEach((file) => {
        if (fs.statSync(path.join(dirPath, file)).isDirectory()) {
          arrayOfFiles = getAllFiles(path.join(dirPath, file), arrayOfFiles);
        } else {
          arrayOfFiles.push(path.join(dirPath, file));
        }
      });
      return arrayOfFiles;
    };

    const allFilePaths = getAllFiles(tempDir);
    const validExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tiff'];
    const imageFilePaths = allFilePaths.filter(filePath => 
        validExtensions.includes(path.extname(filePath).toLowerCase()) && 
        !filePath.includes('__MACOSX') // Explicitly ignore macOS resource forks
    );

    const limit = pLimit(20); // Limit concurrency to 20 uploads at a time

    const uploadPromises = imageFilePaths.map((filePath) => {
        return limit(async () => {
            const filename = path.basename(filePath);
            const result = await cloudinary.uploader.upload(filePath, {
                folder: 'veer-electronics-bulk',
                public_id: filename.split('.')[0],
            });
            imageMap[filename] = result.secure_url;
        });
    });

    await Promise.all(uploadPromises);
    return imageMap;
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
};

const processProductData = async (filePath: string, fileMimeType: string, imageMap: { [key:string]: string }): Promise<void> => {
    let productsToProcess: any[] = [];

    const parseCsv = (): Promise<any[]> => {
        return new Promise((resolve, reject) => {
            const results: any[] = [];
            fs.createReadStream(filePath)
                .pipe(csv())
                .on('data', (data) => results.push(data))
                .on('end', () => resolve(results))
                .on('error', (error) => reject(error));
        });
    };

    const parseExcel = () => {
        const workbook = XLSX.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        return XLSX.utils.sheet_to_json(sheet);
    };

    if (fileMimeType === 'text/csv') {
        productsToProcess = await parseCsv();
    } else {
        productsToProcess = parseExcel();
    }

    const categoryNames = [...new Set(productsToProcess.map(p => p.categoryName).filter(Boolean))];
    const productNames = [...new Set(productsToProcess.map(p => p.name).filter(Boolean))];

    // 1. Fetch existing categories
    let categoriesResult = await pool.query('SELECT id, name FROM categories WHERE name = ANY($1::text[])', [categoryNames]);
    const existingCategoryNames = categoriesResult.rows.map(c => c.name);
    
    // 2. Identify missing categories
    const missingCategories = categoryNames.filter(c => !existingCategoryNames.includes(c));

    // 3. Create missing categories
    if (missingCategories.length > 0) {
        const insertQuery = `
            INSERT INTO categories (name)
            SELECT unnest($1::text[])
            RETURNING id, name
        `;
        const inserted = await pool.query(insertQuery, [missingCategories]);
        categoriesResult.rows.push(...inserted.rows);
    }

    const categoryMap = new Map(categoriesResult.rows.map(c => [c.name, c.id]));

    const existingProductsResult = await pool.query('SELECT id, name FROM products WHERE name = ANY($1::text[])', [productNames]);
    const existingProductsMap = new Map(existingProductsResult.rows.map(p => [p.name.toLowerCase(), p.id]));

    const productsToInsert: any[] = [];
    const productsToUpdate: any[] = [];

    for (const productData of productsToProcess) {
        const { name, brand, description, price, originalPrice, stock, categoryName, image_filename, features, inStock } = productData;
        if (!name || !price || !stock || !categoryName) {
            console.warn(`Skipping product due to missing data: ${JSON.stringify(productData)}`);
            continue;
        }

        const categoryId = categoryMap.get(categoryName);
        if (!categoryId) {
            console.warn(`Skipping product due to invalid category: ${categoryName}`);
            continue;
        }
        
        // Manually construct the PostgreSQL array literal string
        const featuresArray = features ? features.toString().split(',').map((f: string) => f.trim()) : null;
        // Ensure that strings containing commas, braces, or quotes are properly quoted.
        const featuresLiteral = featuresArray
          ? `{${featuresArray.map((f: string) => `"${f.replace(/"/g, '""')}"`).join(',')}}`
          : null;


        const processedProduct = {
            name,
            brand: brand || null,
            description,
            price: parseFloat(price),
            originalPrice: originalPrice ? parseFloat(originalPrice) : null,
            stock: parseInt(stock),
            categoryId,
            imageUrl: imageMap[image_filename] || null,
            features: featuresLiteral,
            inStock: inStock === 'true' || inStock === true,
            id: existingProductsMap.get(name.toLowerCase())
        };

        if (processedProduct.id) {
            productsToUpdate.push(processedProduct);
        } else {
            productsToInsert.push(processedProduct);
        }
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Batch size for DB operations
        const BATCH_SIZE = 500;

        // Process Inserts in Batches
        for (let i = 0; i < productsToInsert.length; i += BATCH_SIZE) {
            const batch = productsToInsert.slice(i, i + BATCH_SIZE);
            if (batch.length > 0) {
                const insertQuery = `
            INSERT INTO products (name, brand, description, price, originalPrice, stock, categoryId, imageUrl, features, instock)
            SELECT u.name, u.brand, u.description, u.price, u.originalPrice, u.stock, u.categoryId, u.imageUrl, u.features::text[], u.instock
            FROM unnest(
              $1::text[], $2::text[], $3::text[], $4::numeric[], $5::numeric[], $6::integer[], $7::integer[], $8::text[], $9::text[], $10::boolean[]
            ) AS u(name, brand, description, price, originalPrice, stock, categoryId, imageUrl, features, instock)
          `;
                const insertValues = [
                    batch.map(p => p.name),
                    batch.map(p => p.brand),
                    batch.map(p => p.description),
                    batch.map(p => p.price),
                    batch.map(p => p.originalPrice),
                    batch.map(p => p.stock),
                    batch.map(p => p.categoryId),
                    batch.map(p => p.imageUrl),
                    batch.map(p => p.features),
                    batch.map(p => p.inStock),
                ];
                await client.query(insertQuery, insertValues);
            }
        }

        // Process Updates in Batches
        for (let i = 0; i < productsToUpdate.length; i += BATCH_SIZE) {
            const batch = productsToUpdate.slice(i, i + BATCH_SIZE);
            if (batch.length > 0) {
                const updateQuery = `
            UPDATE products p SET
              brand = u.brand,
              description = u.description,
              price = u.price,
              originalPrice = u.originalPrice,
              stock = u.stock,
              categoryId = u.categoryId,
              imageUrl = u.imageUrl,
              features = u.features::text[],
              instock = u.instock,
              is_archived = FALSE
            FROM unnest(
              $1::integer[], $2::text[], $3::text[], $4::numeric[], $5::numeric[], $6::integer[], $7::integer[], $8::text[], $9::text[], $10::boolean[]
            ) AS u(id, brand, description, price, originalPrice, stock, categoryId, imageUrl, features, instock)
            WHERE p.id = u.id
          `;
                const updateValues = [
                    batch.map(p => p.id),
                    batch.map(p => p.brand),
                    batch.map(p => p.description),
                    batch.map(p => p.price),
                    batch.map(p => p.originalPrice),
                    batch.map(p => p.stock),
                    batch.map(p => p.categoryId),
                    batch.map(p => p.imageUrl),
                    batch.map(p => p.features),
                    batch.map(p => p.inStock),
                ];
                await client.query(updateQuery, updateValues);
            }
        }

        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

export const uploadBulk = async (req: AuthRequest, res: Response) => {
  if (!req.files) {
    return res.status(400).json({ message: 'No files were uploaded.' });
  }
  const files = req.files as UploadedFiles;

  if (!files.zipFile || !files.dataFile) {
    return res.status(400).json({ message: 'Both a zip file for images and a data file (CSV/Excel) are required.' });
  }

  const zipFile = files.zipFile[0];
  const dataFile = files.dataFile[0];

  const allowedZipMimeTypes = [
    'application/zip', 
    'application/x-zip-compressed', 
    'multipart/x-zip', 
    'application/octet-stream'
  ];
  if (!allowedZipMimeTypes.includes(zipFile.mimetype)) {
    fs.unlinkSync(zipFile.path);
    fs.unlinkSync(dataFile.path);
    return res.status(400).json({ message: 'Only ZIP files are allowed for images.' });
  }
  
  const allowedDataMimeTypes = [
      'text/csv', 
      'application/vnd.ms-excel', 
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'text/x-csv',
      'application/csv',
      'application/x-csv',
      'text/comma-separated-values',
      'text/x-comma-separated-values',
      'application/octet-stream'
  ];
  if (!allowedDataMimeTypes.includes(dataFile.mimetype)) {
    fs.unlinkSync(zipFile.path);
    fs.unlinkSync(dataFile.path);
    return res.status(400).json({ message: 'Only CSV and Excel files are allowed for product data.' });
  }

  try {
    const imageMap = await processImages(zipFile.path);
    await processProductData(dataFile.path, dataFile.mimetype, imageMap);
    
    cache.del('products');
    res.json({ message: 'Bulk product upload completed successfully.' });

  } catch (error) {
    console.error('Bulk upload failed:', error);
    res.status(500).json({ message: 'Server error during bulk upload.' });
  } finally {
    // Clean up uploaded files
    if (fs.existsSync(zipFile.path)) fs.unlinkSync(zipFile.path);
    if (fs.existsSync(dataFile.path)) fs.unlinkSync(dataFile.path);
  }
};
