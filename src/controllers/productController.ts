import { Request, Response } from 'express';
import { ProductService } from '../services/productService';
import cache from '../cache';
import logger from '../utils/logger';
import prisma from '../config/prisma';

export const getProducts = async (req: Request, res: Response) => {
  try {
    const { q, category, archived } = req.query;
    const result = await ProductService.getProducts(req.query);

    if (!q && !category && !archived) {
      cache.set('products', result.products);
    }
    res.json(result);
  } catch (error) {
    logger.error(`Error in getProducts: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const searchProducts = async (req: Request, res: Response) => {
  try {
    const products = await ProductService.searchProducts(req.query.q as string);
    res.json(products);
  } catch (error) {
    logger.error(`Error in searchProducts: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getProductById = async (req: Request, res: Response) => {
  try {
    const product = await ProductService.getProductById(req.params.id);
    res.json(product);
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'Product not found') return res.status(404).json({ message: error.message });
    logger.error(`Error in getProductById: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const createProduct = async (req: Request, res: Response) => {
  try {
    const files = req.files as Express.Multer.File[];
    const product = await ProductService.createProduct(req.body, files?.[0]);
    res.status(201).json(product);
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'Invalid category') return res.status(400).json({ message: error.message });
    logger.error(`Error in createProduct: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateProduct = async (req: Request, res: Response) => {
  try {
    const files = req.files as Express.Multer.File[];
    const product = await ProductService.updateProduct(req.params.id, req.body, files?.[0]);
    res.json(product);
  } catch (error: unknown) {
    if (error instanceof Error) {
        if (error.message === 'Product not found') return res.status(404).json({ message: error.message });
        if (error.message === 'Invalid category') return res.status(400).json({ message: error.message });
    }
    logger.error(`Error in updateProduct: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const archiveProduct = async (req: Request, res: Response) => {
  try {
    await ProductService.archiveProduct(req.params.id);
    res.json({ message: 'Product archived successfully' });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'Product not found') return res.status(404).json({ message: error.message });
    logger.error(`Error in archiveProduct: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const unarchiveProduct = async (req: Request, res: Response) => {
  try {
    await ProductService.unarchiveProduct(req.params.id);
    res.json({ message: 'Product un-archived successfully' });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'Product not found') return res.status(404).json({ message: error.message });
    logger.error(`Error in unarchiveProduct: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getTopSellingProducts = async (req: Request, res: Response) => {
  try {
    const products = await ProductService.getTopSelling();
    res.json(products);
  } catch (error) {
    logger.error(`Error in getTopSellingProducts: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getDiscountedProducts = async (req: Request, res: Response) => {
  try {
    const products = await ProductService.getDiscounted();
    res.json(products);
  } catch (error) {
    logger.error(`Error in getDiscountedProducts: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getLowStockProducts = async (req: Request, res: Response) => {
  try {
    const products = await ProductService.getLowStock();
    res.json(products);
  } catch (error) {
    logger.error(`Error in getLowStockProducts: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getBlockingOrders = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const blockingOrders = await prisma.order.findMany({
      where: {
        status: { notIn: ['Cancelled', 'Delivered'] },
        items: {
          some: {
            productId: Number(id),
          },
        },
      },
      select: {
        id: true,
        status: true,
        orderDate: true,
      },
    });
    res.json(blockingOrders);
  } catch (error) {
    logger.error(`Error in getBlockingOrders: ${error}`);
    res.status(500).json({ message: 'Server error' });
  }
};