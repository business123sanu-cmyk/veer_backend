import { Request, Response } from 'express';
import razorpayInstance from '../config/razorpayConfig';
import pool from '../config/db';

export const getTransactions = async (req: Request, res: Response) => {
  try {
    const transactions = await razorpayInstance.payments.all();
    
    // Create a map of payment IDs to fetch emails for
    const paymentIds = transactions.items.map((t: any) => t.id);
    
    // Fetch emails from our database where the payment ID matches
    // We check both orders table (where we store razorpay_payment_id)
    const dbResult = await pool.query(
        `SELECT o.razorpay_payment_id, u.email 
         FROM orders o 
         JOIN users u ON o.userId = u.id 
         WHERE o.razorpay_payment_id = ANY($1::text[])`,
        [paymentIds]
    );

    const emailMap = new Map();
    dbResult.rows.forEach(row => {
        emailMap.set(row.razorpay_payment_id, row.email);
    });

    // Merge email into transaction objects
    const enrichedTransactions = transactions.items.map((t: any) => ({
        ...t,
        user_email: emailMap.get(t.id) || t.email || 'N/A' // Prefer DB email, fallback to Razorpay email
    }));

    res.json({ items: enrichedTransactions });
  } catch (error) {
    console.error('Error fetching Razorpay transactions:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
