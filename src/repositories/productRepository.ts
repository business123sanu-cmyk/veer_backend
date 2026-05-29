import prisma from '../config/prisma';
import { Prisma } from '@prisma/client';
import { Product, QueryOptions, Review } from '../types/models';

export class ProductRepository {
  static async findAll({ limit, offset, where, orderBy }: { limit: number; offset: number; where?: Prisma.ProductWhereInput; orderBy?: Prisma.ProductOrderByWithRelationInput }): Promise<Product[]> {
    console.log("ProductRepository.findAll: received where clause:", JSON.stringify(where));
    console.log("ProductRepository.findAll: limit", limit, "offset", offset);
    const products = await prisma.product.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy,
      include: {
        category: true,
        reviews: {
          select: { rating: true }
        },
        _count: {
            select: { reviews: true }
        }
      }
    });
    console.log("ProductRepository.findAll: returned", products.length, "products from DB.");

    // Map to Product interface shape
    return products.map(p => {
        // Calculate average rating from reviews if available, otherwise use stored rating
        const ratingSum = p.reviews.reduce((acc, r) => acc + Number(r.rating), 0);
        const calcRating = p.reviews.length > 0 ? ratingSum / p.reviews.length : 0;
        const storedRating = p.rating ? Number(p.rating) : 0;
        
        const price = Number(p.price);
        const originalPrice = p.originalPrice ? Number(p.originalPrice) : undefined;
        let discount = 0;
        if (originalPrice && originalPrice > price) {
            discount = Math.round(((originalPrice - price) / originalPrice) * 100);
        }

        return {
            ...p,
            price,
            originalPrice,
            discount,
            rating: storedRating || calcRating,
            reviewCount: Number(p._count?.reviews || 0), // Ensure reviewCount is number
            category: p.category?.name,
            inStock: p.inStock ?? false,
            features: p.features, // string[]
            imageUrl: p.imageUrl || undefined,
            brand: p.brand || undefined,
            description: p.description || undefined,
            isArchived: p.isArchived ?? false,
            is_archived: p.isArchived ?? false,
            categoryId: p.categoryId || undefined,
        };
    });
  }

  static async count({ where }: { where?: Prisma.ProductWhereInput }): Promise<number> {
    return await prisma.product.count({ where });
  }

  static async findById(id: string | number): Promise<Product | undefined> {
    const p = await prisma.product.findFirst({
        where: { id: Number(id), isArchived: false },
        include: { category: true }
    });
    if (!p) return undefined;
    return {
        ...p,
        price: Number(p.price),
        originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
        rating: p.rating ? Number(p.rating) : 0,
        categoryName: p.category?.name,
        imageUrl: p.imageUrl || undefined,
        inStock: p.inStock ?? false,
        brand: p.brand || undefined,
        description: p.description || undefined,
        isArchived: p.isArchived ?? false,
        is_archived: p.isArchived ?? false,
        categoryId: p.categoryId || undefined,
    };
  }

  static async findReviewsByProductId(id: string | number): Promise<Review[]> {
    const reviews = await prisma.review.findMany({
        where: { productId: Number(id) },
        include: { user: { select: { name: true } } },
        orderBy: { date: 'desc' }
    });
    return reviews.map(r => ({
        ...r,
        rating: Number(r.rating),
        userName: r.user?.name,
        date: r.date || undefined,
        productId: r.productId || undefined, // handle null
        userId: r.userId || undefined, // handle null
        comment: r.comment || undefined
    }));
  }

  static async create(productData: Product): Promise<Product> {
    const { name, description, price, originalPrice, features, inStock, categoryId, stock, brand, imageUrl } = productData;
    const p = await prisma.product.create({
        data: {
            name, description, price, originalPrice, features, inStock, categoryId: Number(categoryId), stock, brand, imageUrl, isArchived: productData.isArchived ?? false
        }
    });
    return { 
        ...p, 
        price: Number(p.price), 
        originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
        // image: p.imageUrl || '', // Removed redundant field
        imageUrl: p.imageUrl || undefined,
        category: undefined, // Create doesn't return category relation by default unless included
        rating: p.rating ? Number(p.rating) : 0,
        inStock: p.inStock ?? false,
        brand: p.brand || undefined,
        description: p.description || undefined,
        isArchived: p.isArchived ?? false
    } as Product;
  }

  static async update(id: string | number, productData: Product): Promise<Product | undefined> {
    const { name, description, price, originalPrice, features, inStock, categoryId, stock, brand, imageUrl } = productData;
    const p = await prisma.product.update({
        where: { id: Number(id) },
        data: {
            name, description, price, originalPrice, features, inStock, categoryId: Number(categoryId), stock, brand, imageUrl, isArchived: productData.isArchived ?? false
        }
    });
    return { 
        ...p, 
        price: Number(p.price), 
        originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
        imageUrl: p.imageUrl || undefined,
        rating: p.rating ? Number(p.rating) : 0,
        inStock: p.inStock ?? false,
        brand: p.brand || undefined,
        description: p.description || undefined,
        isArchived: p.isArchived ?? false
    } as Product;
  }

  static async findImageUrlById(id: string | number): Promise<string | undefined> {
    const p = await prisma.product.findUnique({ where: { id: Number(id) }, select: { imageUrl: true } });
    return p?.imageUrl || undefined;
  }

  static async archive(id: string | number): Promise<void> {
    await prisma.product.update({ where: { id: Number(id) }, data: { isArchived: true } });
  }

  static async unarchive(id: string | number): Promise<void> {
    await prisma.product.update({ where: { id: Number(id) }, data: { isArchived: false } });
  }

  static async findLowStock(): Promise<Product[]> {
    const products = await prisma.product.findMany({
        where: { stock: { lt: 10 }, isArchived: false },
        orderBy: { stock: 'asc' }
    });
    return products.map(p => ({ 
        ...p, 
        price: Number(p.price),
        originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
        imageUrl: p.imageUrl || undefined,
        rating: p.rating ? Number(p.rating) : 0,
        inStock: p.inStock ?? false,
        brand: p.brand || undefined,
        description: p.description || undefined,
        isArchived: p.isArchived ?? false
    } as Product));
  }

  static async findDiscounted(limit: number): Promise<Product[]> {
    const products = await prisma.$queryRaw<Product[]>`
      SELECT
        id,
        name,
        description,
        price,
        originalprice,
        stock,
        imageurl,
        features,
        instock,
        (100 * (originalprice - price) / originalprice) AS discount
      FROM
        products
      WHERE
        is_archived = FALSE AND
        originalprice IS NOT NULL AND
        originalprice > price
      ORDER BY
        discount DESC
      LIMIT ${limit};
    `;
    return products.map((p: any) => ({
        ...p,
        price: Number(p.price),
        originalPrice: p.originalprice ? Number(p.originalprice) : undefined,
        imageUrl: p.imageurl,
        inStock: p.instock,
        discount: p.discount ? Math.round(Number(p.discount)) : 0,
    }));
  }

  static async findAndSortByDiscount({ limit, offset, category, q, minPrice, maxPrice, minRating }: { limit: number; offset: number; category?: string; q?: string; minPrice?: number; maxPrice?: number; minRating?: number; }): Promise<Product[]> {
    let whereClause = `p.is_archived = FALSE`;
    const params: any[] = [limit, offset];

    if (category && category !== 'all') {
        whereClause += ` AND c.name ILIKE $${params.length + 1}`;
        params.push(category);
    }

    if (q) {
        whereClause += ` AND (p.name ILIKE $${params.length + 1} OR p.description ILIKE $${params.length + 1})`;
        params.push(`%${q}%`);
    }

    if (minPrice !== undefined) {
        whereClause += ` AND p.price >= $${params.length + 1}`;
        params.push(minPrice);
    }

    if (maxPrice !== undefined) {
        whereClause += ` AND p.price <= $${params.length + 1}`;
        params.push(maxPrice);
    }

    if (minRating !== undefined) {
        whereClause += ` AND p.rating >= $${params.length + 1}`;
        params.push(minRating);
    }

    const query = `
      SELECT
        p.id, p.name, p.description, p.price, p.originalprice, p.stock, p.imageurl, p.features, p.instock, p.rating, p.brand,
        c.name as categoryName,
        CASE 
            WHEN p.originalprice IS NOT NULL AND p.originalprice > p.price THEN (100 * (p.originalprice - p.price) / p.originalprice)
            ELSE 0 
        END AS discount
      FROM products p
      LEFT JOIN categories c ON p.categoryid = c.id
      WHERE ${whereClause}
      ORDER BY discount DESC
      LIMIT $1
      OFFSET $2;
    `;

    console.log('findAndSortByDiscount Query:', query);
    console.log('findAndSortByDiscount Params:', params);

    const products = await prisma.$queryRawUnsafe<any[]>(query, ...params);
    
    return products.map(p => ({
        ...p,
        price: Number(p.price),
        originalPrice: p.originalprice ? Number(p.originalprice) : undefined,
        imageUrl: p.imageurl,
        inStock: p.instock,
        rating: p.rating ? Number(p.rating) : 0,
        brand: p.brand,
        discount: p.discount ? Math.round(Number(p.discount)) : 0,
    }));
  }

  static async countForDiscountSort({ category, q, minPrice, maxPrice, minRating }: { category?: string; q?: string; minPrice?: number; maxPrice?: number; minRating?: number; }): Promise<number> {
    let whereClause = `p.is_archived = FALSE`;
    const params: any[] = [];

    if (category && category !== 'all') {
        whereClause += ` AND c.name ILIKE $${params.length + 1}`;
        params.push(category);
    }

    if (q) {
        whereClause += ` AND (p.name ILIKE $${params.length + 1} OR p.description ILIKE $${params.length + 1})`;
        params.push(`%${q}%`);
    }

    if (minPrice !== undefined) {
        whereClause += ` AND p.price >= $${params.length + 1}`;
        params.push(minPrice);
    }

    if (maxPrice !== undefined) {
        whereClause += ` AND p.price <= $${params.length + 1}`;
        params.push(maxPrice);
    }

    if (minRating !== undefined) {
        whereClause += ` AND p.rating >= $${params.length + 1}`;
        params.push(minRating);
    }

    const query = `
      SELECT COUNT(p.id)
      FROM products p
      LEFT JOIN categories c ON p.categoryid = c.id
      WHERE ${whereClause};
    `;

    const result: any = await prisma.$queryRawUnsafe(query, ...params);
    return Number(result[0].count);
  }

  static async findTopSelling(limit: number): Promise<Product[]> {
    // Complex agg. Using queryRaw to match exact logic.
    const result = await prisma.$queryRaw<any[]>`
      SELECT
        p.id, p.name, p.description, p.price, p.originalprice AS "originalPrice", p.stock,
        p.imageurl AS "imageUrl", p.features, p.instock as "inStock", c.name AS category,
        COALESCE(AVG(r.rating), 0)::numeric(2,1) AS rating,
        COUNT(r.id) AS "reviewCount"
      FROM order_items oi
      JOIN products p ON oi.productid = p.id
      LEFT JOIN categories c ON p.categoryid = c.id
      LEFT JOIN reviews r ON p.id = r.productid
      WHERE p.is_archived = FALSE
      GROUP BY p.id, p.name, p.description, p.price, p.originalprice, p.stock, p.imageurl, p.features, p.instock, c.name
      ORDER BY SUM(oi.quantity) DESC
      LIMIT ${limit};
    `;
    // Map result because queryRaw returns exact DB column names/types
    return result.map((p: any) => ({
        ...p,
        price: Number(p.price),
        rating: Number(p.rating),
        // imageUrl: p.imageUrl, // already mapped in SQL
        inStock: p.inStock,
        reviewCount: Number(p.reviewCount)
    }));
  }


  
  // New method for Search Suggestions properly
  static async findSuggestions(where: Prisma.ProductWhereInput) {
      const products = await prisma.product.findMany({
          where,
          take: 10,
          select: { id: true, name: true, category: { select: { name: true } } }
      });
      return products.map(p => ({ id: p.id, name: p.name, category: p.category?.name }));
  }
}