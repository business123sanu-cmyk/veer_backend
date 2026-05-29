import { Request, Response } from 'express';
import { UserService } from '../services/userService';
import { OrderService } from '../services/orderService'; // Re-use for getUserOrders

interface AuthRequest extends Request {
  user?: { id: string; role: string };
}

export const getUsers = async (req: AuthRequest, res: Response) => {
  try {
    const result = await UserService.getUsers(req.query);
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getUserById = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  if (req.user?.id !== id && req.user?.role !== 'admin') {
    return res.status(403).json({ message: 'Not authorized' });
  }

  try {
    const user = await UserService.getUserById(id);
    res.json(user);
  } catch (error: any) {
    if (error.message === 'User not found') return res.status(404).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getUserOrders = async (req: AuthRequest, res: Response) => {
  try {
    // Re-use OrderService logic
    const orders = await OrderService.getUserOrders(req.params.id);
    res.json(orders);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const addAddress = async (req: AuthRequest, res: Response) => {
  if (req.user?.id !== req.params.id) return res.status(403).json({ message: 'Not authorized' });
  try {
    const address = await UserService.addAddress(req.params.id, req.body);
    res.status(201).json(address);
  } catch (error: any) {
    if (error.message.includes('Delivery not available')) return res.status(400).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateAddress = async (req: AuthRequest, res: Response) => {
  if (req.user?.id !== req.params.id) return res.status(403).json({ message: 'Not authorized' });
  try {
    const address = await UserService.updateAddress(req.params.id, req.params.addressId, req.body);
    res.json(address);
  } catch (error: any) {
    if (error.message === 'Address not found') return res.status(404).json({ message: error.message });
    if (error.message.includes('Delivery not available')) return res.status(400).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const deleteAddress = async (req: AuthRequest, res: Response) => {
  if (req.user?.id !== req.params.id) return res.status(403).json({ message: 'Not authorized' });
  try {
    await UserService.deleteAddress(req.params.id, req.params.addressId);
    res.status(204).send();
  } catch (error: any) {
    if (error.message === 'Address not found') return res.status(404).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const setDefaultAddress = async (req: AuthRequest, res: Response) => {
  if (req.user?.id !== req.params.id) return res.status(403).json({ message: 'Not authorized' });
  try {
    const address = await UserService.setDefaultAddress(req.params.id, req.params.addressId);
    res.json(address);
  } catch (error: any) {
    if (error.message === 'Address not found') return res.status(404).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateUser = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  if (req.user?.id !== id && req.user?.role !== 'admin') return res.status(403).json({ message: 'Not authorized' });

  try {
    // Only allow role update if admin
    const updateData = { ...req.body };
    if (req.user?.role !== 'admin') delete updateData.role;

    const user = await UserService.updateUser(id, updateData);
    res.json(user);
  } catch (error: any) {
    if (error.message === 'User not found') return res.status(404).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const deleteUser = async (req: AuthRequest, res: Response) => {
  if (req.user?.role !== 'admin') return res.status(403).json({ message: 'Not authorized' });
  try {
    await UserService.deleteUser(req.params.id);
    res.status(200).json({ message: 'User deleted successfully' });
  } catch (error: any) {
    if (error.message === 'User not found') return res.status(404).json({ message: error.message });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

