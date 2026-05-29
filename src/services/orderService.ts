import prisma from '../config/prisma';
import { OrderRepository } from '../repositories/orderRepository';
import { UserRepository } from '../repositories/userRepository';
import { sendEmail } from '../utils/email';
import { v4 as uuidv4 } from 'uuid';
import { Order, OrderItem, Address, PaginationParams, PrismaTx } from '../types/models';
import { Prisma } from '@prisma/client';

export class OrderService {
  static async createOrder(userId: string, orderData: Order) {
    const { items, totalAmount, paymentType, shippingAddress } = orderData;
    
    // Execute inside a Prisma transaction
    const newOrder = await prisma.$transaction(async (tx) => {
      await this.validateAndProcessOrder(tx, userId, items!, shippingAddress as Address);

      const status = paymentType === 'Online' ? 'Awaiting Payment' : 'Pending';
      
      const createdOrder = await OrderRepository.createOrder(tx, {
        userId,
        totalAmount,
        paymentType,
        status,
        shippingAddress
      });
      
      if (paymentType === 'Online') {
          await OrderRepository.createOrderItems(tx, createdOrder.id, items!);
      } else {
          await OrderRepository.createOrderItems(tx, createdOrder.id, items!);
          for (const item of items!) {
              const pid = item.productId || (item as any).id;
              if (pid) {
                  await OrderRepository.updateStock(tx, Number(pid), -item.quantity);
              }
          }
      }
      return createdOrder;
    }); // Transaction commits automatically here
      
    // Async: Send Email (don't block response)
    this.sendOrderConfirmationEmail(newOrder, userId, items!).catch(console.error);

    return newOrder;
  }

  static async validateAndProcessOrder(tx: PrismaTx, userId: string, items: OrderItem[], shippingAddress: Address) {
    // 1. Stock Validation & Locking
    for (const item of items) {
      const pid = item.productId || (item as any).id;
      const product = await OrderRepository.lockProductForUpdate(tx, pid);
      if (!product) throw new Error(`Product with ID ${pid} not found.`);
      if (product.stock < item.quantity) {
        throw new Error(`Not enough stock for ${product.name}. Only ${product.stock} left.`);
      }
    }

    // 2. Pincode Validation
    // Query Settings directly via Prisma (simplest)
    const settings = await tx.settings.findFirst();
    const serviceablePincodes = settings?.serviceablePincodes || '';
    const allowedPincodes = serviceablePincodes.split(',').map((p: string) => p.trim()).filter(Boolean);
    
    if (allowedPincodes.length > 0 && shippingAddress.zipCode && !allowedPincodes.includes(shippingAddress.zipCode)) {
        throw new Error(`Delivery not available for pincode ${shippingAddress.zipCode}`);
    }

    // 3. Address Saving Logic
    const userAddressJson = await OrderRepository.findUserAddress(userId);
    let userAddresses: Address[] = userAddressJson ? JSON.parse(userAddressJson) : [];
    
    const addressExists = userAddresses.some((addr) => 
        addr.street?.toLowerCase() === shippingAddress.street?.toLowerCase() &&
        addr.zipCode === shippingAddress.zipCode
    );

    if (!addressExists) {
        const newAddress: Address = { id: uuidv4(), ...shippingAddress, isDefault: true };
        // Set others to not default
        userAddresses = userAddresses.map((a) => ({ ...a, isDefault: false }));
        userAddresses.push(newAddress);
        await OrderRepository.updateUserAddress(tx, userId, JSON.stringify(userAddresses));
    }
  }

  static async getOrders({ page = '1', limit = '15', searchTerm, status, startDate, endDate }: PaginationParams) {
    const pageNum = parseInt(page as string);
    const limitNum = parseInt(limit as string);
    const offset = (pageNum - 1) * limitNum;

    // Pass structured filters
    const orders = await OrderRepository.findAll({ limit: limitNum, offset, searchTerm, status, startDate, endDate });
    const totalCount = await OrderRepository.count({ searchTerm, status, startDate, endDate });

    return { 
        orders: orders.map(o => ({ ...o, totalAmount: typeof o.totalAmount === 'object' ? Number(o.totalAmount) : parseFloat(o.totalAmount) })), 
        totalCount 
    };
  }

  static async getUserOrders(userId: string) {
      const orders = await OrderRepository.findByUserId(userId);
      if (orders.length === 0) return [];

      const orderIds = orders.map(o => o.id);
      const allItems = await OrderRepository.findOrderItemsByOrderIds(orderIds);

      // Create a map for faster lookup if list is huge, or just filter. 
      // Filter is fine for reasonable page sizes.
      // Need to cast orders to mutable if they are read-only from Prisma return
      const ordersWithItems = orders.map(order => {
          const orderItems = allItems.filter(i => i.orderId === order.id);
          return {
              ...order,
              totalAmount: Number(order.totalAmount),
              items: orderItems.map(i => ({
                  quantity: i.quantity,
                  price: Number(i.price),
                  productId: i.productId,
                  productName: i.productName || i.name,
                  imageUrl: i.imageUrl
              }))
          };
      });
      return ordersWithItems;
  }

  static async getOrderById(id: string) {
      const order = await OrderRepository.findById(id);
      if (!order) throw new Error('Order not found');
      
      const orderWithItems: any = { ...order, totalAmount: Number(order.totalAmount) };
      const items = await OrderRepository.findOrderItems(id);
      
      orderWithItems.items = items;
      return orderWithItems;
  }

  static async updateStatus(id: string, status: string) {
      const updatedOrder = await prisma.$transaction(async (tx) => {
          const order = await OrderRepository.findById(id);
          if (!order) throw new Error('Order not found');

          if (status === 'Cancelled' && order.status !== 'Cancelled') {
              const items = await OrderRepository.findOrderItems(id);
              for (const item of items) {
                  if (item.productId) {
                      await OrderRepository.updateStock(tx, item.productId, item.quantity);
                  }
              }
          }
          return await OrderRepository.updateStatus(tx, id, status);
      });

      // Send Email Notification
      this.sendStatusUpdateEmail(updatedOrder).catch(console.error);
      
      return updatedOrder;
  }

  static async bulkUpdateStatus(orderIds: string[], status: string) {
      const result = await prisma.$transaction(async (tx) => {
          return await OrderRepository.bulkUpdateStatus(tx, orderIds, status);
      });

      // Send Email Notifications for all affected orders
      // We need to fetch orders to get user IDs for emailing
      // For efficiency, we could fetch before update or just iterate now.
      // Given standard bulk sizes, iterating is fine.
      for (const id of orderIds) {
          OrderRepository.findById(id).then(order => {
              if (order) this.sendStatusUpdateEmail(order).catch(console.error);
          });
      }

      return result;
  }

  static async cancelOrder(id: string, userId: string) {
      return await prisma.$transaction(async (tx) => {
          // Re-fetch inside tx for safety? Or trust optimistic.
          // Prisma findUnique is usually enough if we verify ownership.
          // Using findById (which joins user) from Repo, but need to pass tx?
          // OrderRepository.findById uses `prisma` (global). We should ideally overload it to take tx.
          // But for read, global `prisma` reads committed data. 
          // For strictness, let's query directly or update findById signature.
          // I'll query directly here for simplicity and safety.
          const order = await tx.order.findUnique({ where: { id: Number(id) } });
          if (!order) throw new Error('Order not found');
          
          if (order.userId !== Number(userId)) throw new Error('Unauthorized');
          
          if (!['Pending', 'Processing', 'Awaiting Payment'].includes(order.status)) {
              throw new Error(`Cannot cancel order in ${order.status} state.`);
          }

          const items = await prisma.orderItem.findMany({ where: { orderId: Number(id) } });
          for (const item of items) {
             // Prisma doesn't have `updateStock` helper unless I expose it or duplicate logic.
             // Duplicating logic here is safe:
             await tx.product.update({ where: { id: item.productId! }, data: { stock: { increment: item.quantity } } });
          }

          const cancelledOrder = await tx.order.update({ where: { id: Number(id) }, data: { status: 'Cancelled' } });
          return cancelledOrder;
      });
      // Note: We might want to send email for user-initiated cancellation too, but usually UI feedback is enough.
      // The requirement was specifically for Admin updates.
  }

  private static async sendStatusUpdateEmail(order: any) {
      try {
        const user = await UserRepository.findById(order.userId);
        if (!user) return;

        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
        const trackingUrl = `${frontendUrl}/track-order/${order.id}`;
        
        let statusColor = '#2563eb'; // Default Blue
        if (order.status === 'Delivered') statusColor = '#16a34a'; // Green
        if (order.status === 'Cancelled') statusColor = '#dc2626'; // Red
        if (order.status === 'Shipped' || order.status === 'Out for Delivery') statusColor = '#ea580c'; // Orange

        const html = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
            <div style="background-color: ${statusColor}; padding: 20px; text-align: center;">
              <h1 style="color: white; margin: 0;">Order Status Update</h1>
            </div>
            <div style="padding: 20px; border: 1px solid #ddd; border-top: none;">
              <p>Hi <strong>${user.name}</strong>,</p>
              <p>Your order <strong>#${order.id}</strong> has a new status:</p>
              
              <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
                <span style="font-size: 24px; font-weight: bold; color: ${statusColor};">${order.status}</span>
              </div>

              <p>You can track the live status of your order by clicking the button below:</p>

              <div style="text-align: center; margin-top: 30px;">
                <a href="${trackingUrl}" style="background-color: ${statusColor}; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">Track Order</a>
                <p style="margin-top: 15px; font-size: 12px; color: #888;">Or click here: <a href="${trackingUrl}">${trackingUrl}</a></p>
              </div>
            </div>
            <div style="text-align: center; padding: 20px; color: #888; font-size: 12px;">
              &copy; ${new Date().getFullYear()} Veer Electronics. All rights reserved.
            </div>
          </div>
        `; 
        
        await sendEmail({
            email: user.email,
            subject: `Order Update #${order.id}: ${order.status}`,
            message: html
        });
      } catch (e) {
          console.error('Email sending failed', e);
      }
  }

  private static async sendOrderConfirmationEmail(order: any, userId: string, items: any[]) {
      try {
        const user = await UserRepository.findById(userId);
        if (!user) return;

        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
        const trackingUrl = `${frontendUrl}/track-order/${order.id}`;
        
        // Parse Shipping Address if it's a JSON string
        let addressStr = '';
        try {
             const addr = typeof order.shippingAddress === 'string' ? JSON.parse(order.shippingAddress) : order.shippingAddress;
             if (Array.isArray(addr)) {
                 const def = addr.find((a: any) => a.isDefault) || addr[0];
                 addressStr = `${def.street}, ${def.city}, ${def.state} - ${def.zipCode}, ${def.country}`;
             } else if (addr && addr.street) {
                 addressStr = `${addr.street}, ${addr.city}, ${addr.state} - ${addr.zipCode}, ${addr.country}`;
             } else {
                 addressStr = order.shippingAddress;
             }
        } catch (e) { addressStr = order.shippingAddress; }

        const itemsHtml = items.map(item => `
          <tr style="border-bottom: 1px solid #eee;">
            <td style="padding: 10px;">${item.name || item.productName || 'Product'}</td>
            <td style="padding: 10px; text-align: center;">${item.quantity}</td>
            <td style="padding: 10px; text-align: right;">₹${Math.round(Number(item.price))}</td>
          </tr>
        `).join('');

        const html = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
            <div style="background-color: #2563eb; padding: 20px; text-align: center;">
              <h1 style="color: white; margin: 0;">Order Confirmed!</h1>
            </div>
            <div style="padding: 20px; border: 1px solid #ddd; border-top: none;">
              <p>Hi <strong>${user.name}</strong>,</p>
              <p>Thank you for your order! We have received it and are getting it ready.</p>
              
              <div style="background-color: #f9fafb; padding: 15px; border-radius: 8px; margin: 20px 0;">
                <p style="margin: 5px 0;"><strong>Order ID:</strong> #${order.id}</p>
                <p style="margin: 5px 0;"><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
                <p style="margin: 5px 0;"><strong>Payment Status:</strong> ${(order.paymentType === 'Cash on Delivery' || order.paymentType === 'COD') ? 'Pending (COD)' : (order.status === 'Awaiting Payment' ? 'Pending' : 'Paid')}</p>
              </div>

              <h3>Order Summary</h3>
              <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                <thead>
                  <tr style="background-color: #f3f4f6; text-align: left;">
                    <th style="padding: 10px;">Product</th>
                    <th style="padding: 10px; text-align: center;">Qty</th>
                    <th style="padding: 10px; text-align: right;">Price</th>
                  </tr>
                </thead>
                <tbody>
                  ${itemsHtml}
                </tbody>
                <tfoot>
                  <tr>
                    <td colspan="2" style="padding: 10px; text-align: right; font-weight: bold;">Total:</td>
                    <td style="padding: 10px; text-align: right; font-weight: bold;">₹${Math.round(Number(order.totalAmount))}</td>
                  </tr>
                </tfoot>
              </table>

              <div style="margin-bottom: 20px;">
                <h3>Shipping Address</h3>
                <p style="color: #555;">${addressStr}</p>
              </div>

              <div style="text-align: center; margin-top: 30px;">
                <a href="${trackingUrl}" style="background-color: #2563eb; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">Track Your Order</a>
                <p style="margin-top: 15px; font-size: 12px; color: #888;">Or click here: <a href="${trackingUrl}">${trackingUrl}</a></p>
              </div>
            </div>
            <div style="text-align: center; padding: 20px; color: #888; font-size: 12px;">
              &copy; ${new Date().getFullYear()} Veer Electronics. All rights reserved.
            </div>
          </div>
        `; 
        
        await sendEmail({
            email: user.email,
            subject: `Order Confirmation #${order.id} - Veer Electronics`,
            message: html
        });
      } catch (e) {
          console.error('Email sending failed', e);
      }
  }
}