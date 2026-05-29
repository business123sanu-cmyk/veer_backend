import prisma from '../config/prisma';
import { Prisma } from '@prisma/client';
import { QueryOptions, Order, OrderItem, PrismaTx } from '../types/models';

export class OrderRepository {
  static async findById(id: string | number) {
    const order = await prisma.order.findUnique({
      where: { id: Number(id) },
      include: {
        user: {
          select: {
            name: true,
            email: true,
            address: true,
          }
        }
      }
    });
    if (!order) return null;
    return {
      ...order,
      customerName: order.user.name,
      customerEmail: order.user.email,
      customerAddress: order.user.address,
    };
  }

  static async findByUserId(userId: string | number) {
    return await prisma.order.findMany({
      where: { userId: Number(userId) },
      orderBy: { orderDate: 'desc' },
      select: {
        id: true,
        totalAmount: true,
        status: true,
        orderDate: true,
      }
    });
  }

  static async findOrderItems(orderId: string | number) {
    const items = await prisma.orderItem.findMany({
      where: { orderId: Number(orderId) },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
          }
        }
      }
    });
    return items.map(item => ({
      quantity: item.quantity,
      price: item.price,
      productId: item.productId,
      productName: item.product?.name,
      imageUrl: item.product?.imageUrl,
      name: item.product?.name,
    }));
  }

  static async findOrderItemsByOrderIds(orderIds: number[]) {
    const items = await prisma.orderItem.findMany({
      where: { orderId: { in: orderIds } },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
          }
        }
      }
    });
    return items.map(item => ({
      orderId: item.orderId,
      quantity: item.quantity,
      price: item.price,
      productId: item.productId,
      productName: item.product?.name,
      imageUrl: item.product?.imageUrl,
      name: item.product?.name,
    }));
  }

  static async findAll({ limit, offset, searchTerm, status, startDate, endDate }: { limit: number; offset: number; searchTerm?: string; status?: string; startDate?: string; endDate?: string }) {
    const where: Prisma.OrderWhereInput = {};

    if (searchTerm) {
        // Search by user name OR order ID
        // Prisma relation filter for user name
        where.OR = [
            { user: { name: { contains: searchTerm, mode: 'insensitive' } } },
            // Cast order ID to string for search? Prisma doesn't support directly ILIKE on Int ID easily.
            // We can search by exact ID if it's a number
            // { id: Number(searchTerm) || undefined } // risky if searchTerm is "bob"
        ];
        if (!isNaN(Number(searchTerm))) {
            (where.OR as any[]).push({ id: Number(searchTerm) });
        }
    }
    if (status) where.status = status;
    if (startDate) where.orderDate = { gte: new Date(startDate) };
    if (endDate) where.orderDate = { ...where.orderDate as any, lte: new Date(endDate) };

    const orders = await prisma.order.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { orderDate: 'desc' },
      include: {
        user: {
           select: { name: true, mobileNumber: true }
        }
      }
    });

    return orders.map(o => ({
      ...o,
      customerName: o.user.name,
      mobileNumber: o.user.mobileNumber,
    }));
  }

  static async count({ searchTerm, status, startDate, endDate, userId }: any) {
    const where: Prisma.OrderWhereInput = {};
    if (userId) where.userId = Number(userId);
    if (searchTerm) {
        where.OR = [
            { user: { name: { contains: searchTerm, mode: 'insensitive' } } }
        ];
        if (!isNaN(Number(searchTerm))) (where.OR as any[]).push({ id: Number(searchTerm) });
    }
    if (status) where.status = status;
    if (startDate) where.orderDate = { gte: new Date(startDate) };
    if (endDate) where.orderDate = { ...where.orderDate as any, lte: new Date(endDate) };

    return await prisma.order.count({ where });
  }

  static async createOrder(tx: PrismaTx, { userId, totalAmount, paymentType, status, shippingAddress }: Order) {
    return await tx.order.create({
      data: {
        userId: Number(userId),
        totalAmount,
        paymentType,
        status,
        shippingAddress: typeof shippingAddress === 'string' ? shippingAddress : JSON.stringify(shippingAddress),
      }
    });
  }

  static async createOrderItems(tx: PrismaTx, orderId: number, items: OrderItem[]) {
    // createMany is faster
    const data = items.map(item => ({
      orderId,
      productId: Number(item.productId || (item as any).id),
      quantity: item.quantity,
      price: item.price
    }));
    await tx.orderItem.createMany({ data });
  }

  static async updateStock(tx: PrismaTx, productId: number | string, quantityChange: number) {
    // Increment (negative quantityChange to decrement)
    await tx.product.update({
      where: { id: Number(productId) },
      data: {
        stock: { increment: quantityChange }
      }
    });
  }

  static async lockProductForUpdate(tx: PrismaTx, productId: number | string) {
    // Prisma doesn't support FOR UPDATE natively in findUnique methods easily until recently or via raw query.
    // However, strictly speaking, atomic 'increment/decrement' handles concurrency for stock updates.
    // But if we need to READ stock to check if enough exists before decrementing:
    // We can use an interactive transaction with normal reads, relying on the atomic decrement to fail (check constraint) 
    // OR just read it. 
    // Postgres 'CHECK (stock >= 0)' is ideal. 
    // The original code did explicit lock.
    // Workaround: $queryRaw or just trust atomic update + check stock >= 0 logic.
    // Or: `await tx.$executeRaw` SELECT ... FOR UPDATE`? 
    // Prisma atomic `decrement` will NOT throw if it goes negative unless DB constraint exists.
    // Let's rely on reading it inside the transaction. If isolation level is Serializable, it works. Default is Read Committed.
    // The safest way to mimic `FOR UPDATE` in Prisma is strictly via raw query or relying on optimistic concurrency?
    // Let's use `findUnique` and assume short transaction window.
    // Actually, `update({ where: { id }, data: { stock: { decrement: qty } } })` returns the new value. We can check if new value < 0 and throw.
    // But we need to check BEFORE creating order ideally.
    // Original code: `SELECT ... FOR UPDATE`.
    // I will use `tx.$queryRaw` to match original behavior EXACTLY.
    const result = await tx.$queryRaw<any[]>`SELECT name, stock FROM products WHERE id = ${Number(productId)} FOR UPDATE`;
    return result[0];
  }

  static async updateStatus(tx: PrismaTx, orderId: string | number, status: string, paymentId?: string) {
    const data: any = { status };
    if (paymentId) {
        data.razorpayPaymentId = paymentId;
        data.paymentType = 'Online';
    }
    return await tx.order.update({
      where: { id: Number(orderId) },
      data
    });
  }

  static async bulkUpdateStatus(tx: PrismaTx, orderIds: string[], status: string) {
    const ids = orderIds.map(Number);
    // updateMany returns count, not rows. Original returned rows.
    // If we need returned rows, we have to fetch them.
    await tx.order.updateMany({
      where: { id: { in: ids } },
      data: { status }
    });
    return await tx.order.findMany({ where: { id: { in: ids } } });
  }

  static async findUserAddress(userId: string | number) {
      const user = await prisma.user.findUnique({ where: { id: Number(userId) }, select: { address: true } });
      return user?.address;
  }

  static async updateUserAddress(tx: PrismaTx, userId: string | number, addresses: string) {
      await tx.user.update({
          where: { id: Number(userId) },
          data: { address: addresses }
      });
  }
}
