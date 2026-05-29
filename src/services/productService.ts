import { ProductRepository } from '../repositories/productRepository';
import cloudinary from '../config/cloudinaryConfig';
import cache from '../cache';
import prisma from '../config/prisma';
import { PaginationParams, Product } from '../types/models';
import { Prisma } from '@prisma/client';

// --- Smart Search Logic ---
const synonymMap: Record<string, string[]> = {
  'mobile': ['smartphone', 'iphone', 'android', 'galaxy', 'phone'],
  'phone': ['smartphone', 'mobile', 'iphone', 'android'],
  'laptop': ['notebook', 'macbook', 'computer', 'pc'],
  // ... (rest of the synonyms can be moved here or kept in a util)
};

const expandQuery = (query: string): string[][] => {
  const tokens = query.toLowerCase().split(/\s+/);
  return tokens.map(token => {
    const synonyms = synonymMap[token] || [];
    return [token, ...synonyms];
  });
};

export class ProductService {
  static async getProducts({ q, category, archived, page = '1', limit = '10', sortBy, minPrice, maxPrice, minRating }: PaginationParams) {
    const pageNum = parseInt(page as string);
    const limitNum = parseInt(limit as string);
    const offset = (pageNum - 1) * limitNum;

    if (sortBy === 'discount') {
      const products = await ProductRepository.findAndSortByDiscount({ 
        limit: limitNum, 
        offset, 
        category: category as string, 
        q: q as string,
        minPrice: minPrice ? Number(minPrice) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        minRating: minRating ? Number(minRating) : undefined
      });
      const totalCount = await ProductRepository.countForDiscountSort({ 
        category: category as string, 
        q: q as string,
        minPrice: minPrice ? Number(minPrice) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        minRating: minRating ? Number(minRating) : undefined
      });
      return { products, totalCount };
    }

    const where: Prisma.ProductWhereInput = {};

    // Archive filter
    where.isArchived = archived === 'true' || archived === true;

    // Price Filter
    if (minPrice || maxPrice) {
        where.price = {};
        if (minPrice) where.price.gte = Number(minPrice);
        if (maxPrice) where.price.lte = Number(maxPrice);
    }

    // Rating Filter
    if (minRating) {
        where.rating = { gte: Number(minRating) };
    }

    // Search filter
    if (q) {
      const tokenGroups = expandQuery(q as string);
      const andConditions: Prisma.ProductWhereInput[] = [];

      tokenGroups.forEach(group => {
        const orConditions: Prisma.ProductWhereInput[] = [];
        group.forEach(term => {
          orConditions.push({ name: { contains: term, mode: 'insensitive' } });
          orConditions.push({ brand: { contains: term, mode: 'insensitive' } });
          orConditions.push({ category: { name: { contains: term, mode: 'insensitive' } } });
          orConditions.push({ description: { contains: term, mode: 'insensitive' } });
        });
        if (orConditions.length > 0) {
            andConditions.push({ OR: orConditions });
        }
      });
      if (andConditions.length > 0) {
          where.AND = andConditions;
      }
    }

    // Category filter
    if (category && category !== 'all') {
      where.category = { name: { equals: category as string, mode: 'insensitive' } };
    }

    // Ordering
    let orderBy: Prisma.ProductOrderByWithRelationInput | undefined;
    if (sortBy === 'price_asc') {
      orderBy = { price: 'asc' };
    } else if (sortBy === 'price_desc') {
      orderBy = { price: 'desc' };
    } else if (sortBy === 'newest') {
      orderBy = { id: 'desc' }; // Assuming higher ID means newer, or use created_at if available
    } else if (q) {
        // Prisma doesn't support "CASE WHEN" ordering easily.
        // We can sort by name relevance roughly or just stick to ID/Name.
        // Or leave undefined and let DB default (usually ID).
        // For now, order by ID to keep it stable, or name.
        orderBy = { id: 'asc' };
    } else {
        orderBy = { id: 'asc' };
    }

    const products = await ProductRepository.findAll({ limit: limitNum, offset, where, orderBy });
    const totalCount = await ProductRepository.count({ where });

    // Formatting handled in Repo largely, but we can do final pass if needed.
    // Repo returns Product[] interface which is what we need.
    return { products, totalCount };
  }

  static async searchProducts(q: string) {
    if (!q) return [];
    const tokenGroups = expandQuery(q);
    const where: Prisma.ProductWhereInput = { isArchived: false };
    
    // Simplified logic for suggestions: Just match name or category
    const orConditions: Prisma.ProductWhereInput[] = [];
    tokenGroups.flat().forEach(term => {
        orConditions.push({ name: { contains: term, mode: 'insensitive' } });
        orConditions.push({ category: { name: { contains: term, mode: 'insensitive' } } });
    });
    if (orConditions.length > 0) where.OR = orConditions;

    return await ProductRepository.findSuggestions(where);
  }

  static async getProductById(id: string) {
    const product = await ProductRepository.findById(id);
    if (!product) throw new Error('Product not found');
    
    const reviews = await ProductRepository.findReviewsByProductId(id);
    
    return {
        ...product, // Repo already formats it
        reviews
    };
  }

  static async createProduct(productData: any, file: Express.Multer.File | undefined) {
    const { categoryName } = productData;
    // Prisma Category Lookup
    const category = await prisma.category.findUnique({ where: { name: categoryName } }); // Name is unique
    if (!category) throw new Error('Invalid category');
    
    const data: Product = {
        ...productData,
        price: parseFloat(productData.price),
        stock: parseInt(productData.stock),
        categoryId: category.id,
        imageUrl: file ? file.path : null,
        originalPrice: productData.originalPrice ? parseFloat(productData.originalPrice) : undefined,
        inStock: productData.inStock === 'true',
        features: productData.features ? productData.features.split(',').map((f: string) => f.trim()) : null
    };

    const newProduct = await ProductRepository.create(data);
    cache.del('products');
    return newProduct;
  }

  static async updateProduct(id: string, productData: any, file: Express.Multer.File | undefined) {
    const existingImageUrl = await ProductRepository.findImageUrlById(id);
    // existingImageUrl could be undefined if product missing
    if (existingImageUrl === undefined && await ProductRepository.findById(id) === undefined) throw new Error('Product not found');

    let imageUrl = existingImageUrl;
    if (file) {
      imageUrl = file.path;
      if (existingImageUrl) {
        try {
          const publicId = existingImageUrl.split('/').pop()?.split('.')[0];
          if (publicId) await cloudinary.uploader.destroy(`veer-electronics/${publicId}`);
        } catch (e) {
          console.error('Cloudinary delete failed', e);
        }
      }
    }

    const category = await prisma.category.findUnique({ where: { name: productData.categoryName } });
    if (!category) throw new Error('Invalid category');

    const data: Product = {
        ...productData,
        price: parseFloat(productData.price),
        stock: parseInt(productData.stock),
        categoryId: category.id,
        imageUrl,
        originalPrice: productData.originalPrice ? parseFloat(productData.originalPrice) : undefined,
        inStock: productData.inStock === 'true',
        features: productData.features ? productData.features.split(',').map((f: string) => f.trim()) : null
    };

    const updatedProduct = await ProductRepository.update(id, data);
    cache.del('products');
    return updatedProduct;
  }

  static async archiveProduct(id: string) {
    const imageUrl = await ProductRepository.findImageUrlById(id);
    await ProductRepository.archive(id);
    
    if (imageUrl) {
        try {
            const publicId = imageUrl.split('/').pop()?.split('.')[0];
            if (publicId) await cloudinary.uploader.destroy(`veer-electronics/${publicId}`);
        } catch (e) { console.error(e); }
    }
    cache.del('products');
  }

  static async unarchiveProduct(id: string) {
      await ProductRepository.unarchive(id);
      cache.del('products');
  }

  static async getTopSelling() {
      // Logic handled in Repo via queryRaw
      return await ProductRepository.findTopSelling(8);
  }

  static async getDiscounted() {
      return await ProductRepository.findDiscounted(12);
  }

  static async getLowStock() {
      return await ProductRepository.findLowStock();
  }
}
