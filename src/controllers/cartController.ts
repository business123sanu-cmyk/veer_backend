
import { Request, Response } from 'express';
import pool from '../config/db';

interface AuthRequest extends Request {
  user?: { id: string };
}

export const getCart = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    const cart = await pool.query('SELECT * FROM cart_items WHERE userId = $1', [userId]);
    res.json(cart.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const addToCart = async (req: AuthRequest, res: Response) => {
  const { productId, quantity } = req.body;
  const userId = req.user?.id;

  try {
    const existingItem = await pool.query(
      'SELECT * FROM cart_items WHERE userId = $1 AND productId = $2',
      [userId, productId]
    );

    if (existingItem.rows.length > 0) {
      const newQuantity = existingItem.rows[0].quantity + quantity;
      const updatedItem = await pool.query(
        'UPDATE cart_items SET quantity = $1 WHERE userId = $2 AND productId = $3 RETURNING *',
        [newQuantity, userId, productId]
      );
      res.json(updatedItem.rows[0]);
    } else {
      const newItem = await pool.query(
        'INSERT INTO cart_items (userId, productId, quantity) VALUES ($1, $2, $3) RETURNING *',
        [userId, productId, quantity]
      );
      res.status(201).json(newItem.rows[0]);
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};
