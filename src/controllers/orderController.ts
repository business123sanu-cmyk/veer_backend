import { Request, Response } from 'express';
import { OrderService } from '../services/orderService';

interface AuthRequest extends Request {
  user?: { id: string; role: string };
}

export const createOrder = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const order = await OrderService.createOrder(userId, req.body);
    res.status(201).json(order);
  } catch (error: any) {
    console.error(error);
    res.status(400).json({ message: error.message || 'Server error' });
  }
};

export const createPendingOrder = async (req: AuthRequest, res: Response) => {
    // Re-use createOrder logic but force paymentType to 'Online' if needed
    // Actually, createOrder service handles 'Online' payment type logic internally
    return createOrder(req, res);
};

export const getOrders = async (req: AuthRequest, res: Response) => {
  try {
    const result = await OrderService.getOrders(req.query);
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getUserOrders = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const orders = await OrderService.getUserOrders(userId);
    res.json(orders);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getOrderById = async (req: AuthRequest, res: Response) => {
  try {
    const order = await OrderService.getOrderById(req.params.id);
    res.json(order);
  } catch (error: any) {
    if (error.message === 'Order not found') return res.status(404).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getUserOrderById = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const order = await OrderService.getOrderById(req.params.id);
    
    // Explicitly cast to string for comparison to avoid type issues (though typically number)
    if (String(order.userId) !== String(userId)) {
        return res.status(403).json({ message: 'Not authorized to view this order' });
    }

    res.json(order);
  } catch (error: any) {
    if (error.message === 'Order not found') return res.status(404).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateOrderStatus = async (req: AuthRequest, res: Response) => {
  try {
    const order = await OrderService.updateStatus(req.params.id, req.body.status);
    res.json(order);
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

export const bulkUpdateOrderStatus = async (req: AuthRequest, res: Response) => {
  try {
    const result = await OrderService.bulkUpdateStatus(req.body.orderIds, req.body.status);
    res.json(result);
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

export const cancelOrder = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const order = await OrderService.cancelOrder(req.params.id, userId);
    res.json(order);
  } catch (error: any) {
    console.error(error);
    res.status(400).json({ message: error.message });
  }
};
