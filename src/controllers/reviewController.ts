import { Request, Response } from 'express';
import { ReviewService } from '../services/reviewService';

interface AuthRequest extends Request {
  user?: { id: string; role: string };
}

export const submitReview = async (req: AuthRequest, res: Response) => {
  const { productId } = req.params;
  const { rating, comment } = req.body;
  const userId = req.user?.id;

  if (!userId) return res.status(401).json({ message: 'Not authenticated' });

  try {
    await ReviewService.submitReview(userId, productId, rating, comment);
    res.status(201).json({ message: 'Review submitted successfully' });
  } catch (error: any) {
    if (error.message === 'You have already reviewed this product' || error.message.includes('required')) {
        return res.status(400).json({ message: error.message });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};
