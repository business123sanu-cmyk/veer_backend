import { Request, Response } from 'express';
import razorpayInstance from '../config/razorpayConfig';
import crypto from 'crypto';
import pool from '../config/db';

interface AuthRequest extends Request {
    user?: { id: string; role: string };
}

export const createRazorpayOrder = async (req: AuthRequest, res: Response) => {
    try {
        const { amount, dbOrderId } = req.body; // Accept optional dbOrderId

        if (!amount || isNaN(amount)) {
            return res.status(400).json({ message: 'A valid amount is required' });
        }

        // --- Safety Check: If retrying an existing order, verify status ---
        if (dbOrderId) {
            const orderResult = await pool.query('SELECT status FROM orders WHERE id = $1', [dbOrderId]);
            if (orderResult.rows.length > 0) {
                const status = orderResult.rows[0].status;
                // If order is already paid or finalized, reject the request
                if (status !== 'Awaiting Payment' && status !== 'Pending') {
                     return res.status(400).json({ 
                         message: `Order is already in '${status}' status. Payment cannot be initiated.` 
                     });
                }
            }
        }
        // --- End Safety Check ---

        const options = {
            amount: amount * 100, // amount in the smallest currency unit (paise)
            currency: 'INR',
            receipt: `receipt_order_${new Date().getTime()}`,
        };

        const order = await razorpayInstance.orders.create(options);

        if (!order) {
            return res.status(500).json({ message: 'Failed to create Razorpay order' });
        }

        res.json(order);
    } catch (error) {
        console.error('Error creating Razorpay order:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

export const getRazorpayKey = async (req: Request, res: Response) => {
    res.json({ keyId: process.env.RAZORPAY_KEY_ID });
};

export const verifyRazorpayPayment = async (req: AuthRequest, res: Response) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, order_id } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !order_id) {
        return res.status(400).json({ message: 'Missing required payment verification data' });
    }

    const shasum = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!);
    shasum.update(`${razorpay_order_id}|${razorpay_payment_id}`);
    const digest = shasum.digest('hex');

    if (digest === razorpay_signature) {
        // Payment is authentic
        try {
            // Update order status in the database
            await pool.query(
                "UPDATE orders SET status = 'Paid', paymentType = 'Online', razorpay_payment_id = $1 WHERE id = $2",
                [razorpay_payment_id, order_id]
            );

            res.json({ status: 'success', orderId: razorpay_order_id });
        } catch (dbError) {
            console.error('Database error after payment verification:', dbError);
            res.status(500).json({ message: 'Error updating order status' });
        }
    } else {
        res.status(400).json({ status: 'failure', message: 'Invalid signature' });
    }
};