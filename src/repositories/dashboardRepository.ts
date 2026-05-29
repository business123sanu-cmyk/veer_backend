import prisma from '../config/prisma';
import { Prisma } from '@prisma/client';

export class DashboardRepository {
  static async getTotalRevenue() {
    const aggregations = await prisma.order.aggregate({
      _sum: {
        totalAmount: true,
      },
      where: {
        status: {
          in: ['Paid', 'Delivered', 'Shipped', 'Out for Delivery', 'Processing'],
        },
      },
    });
    return Number(aggregations._sum.totalAmount || 0);
  }

  static async getTotalOrders() {
    return await prisma.order.count();
  }

  static async getTotalProducts() {
    return await prisma.product.count({
      where: {
        isArchived: false,
      },
    });
  }

  static async getTotalCustomers() {
    return await prisma.user.count({
      where: {
        role: 'customer',
      },
    });
  }

  static async getRecentOrders(limit: number) {
    const orders = await prisma.order.findMany({
      take: limit,
      orderBy: {
        orderDate: 'desc',
      },
      include: {
        user: {
          select: {
            name: true,
          },
        },
      },
    });

    return orders.map((order) => ({
      id: order.id,
      customerName: order.user.name,
      totalAmount: order.totalAmount,
      status: order.status,
      orderDate: order.orderDate,
    }));
  }

  static async getLowStockProducts(threshold: number) {
    const products = await prisma.product.findMany({
      where: {
        stock: {
          lt: threshold,
        },
        isArchived: false,
      },
      orderBy: {
        stock: 'asc',
      },
      take: 5,
      select: {
        id: true,
        name: true,
        stock: true,
        imageUrl: true,
      },
    });

    return products.map((p) => ({
      ...p,
      image: p.imageUrl,
    }));
  }

  static async getRevenueStats() {
    const result = await prisma.$queryRaw<any[]>`
      SELECT TO_CHAR("orderdate", 'Mon') as name, SUM("totalamount") as total 
      FROM orders 
      WHERE status IN ('Paid', 'Delivered', 'Shipped', 'Out for Delivery', 'Processing')
      AND "orderdate" > NOW() - INTERVAL '6 months'
      GROUP BY TO_CHAR("orderdate", 'Mon'), DATE_TRUNC('month', "orderdate")
      ORDER BY DATE_TRUNC('month', "orderdate")
    `;
    
    // Map result to ensure numeric total (Prisma raw might return generic types or Decimal)
    return result.map(row => ({
        name: row.name,
        total: Number(row.total || 0)
    }));
  }
}
