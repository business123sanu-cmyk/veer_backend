import { ReviewRepository } from '../repositories/reviewRepository';

export class ReviewService {
  static async submitReview(userId: string, productId: string, rating: number, comment: string) {
    if (!rating) throw new Error('Rating is required');

    const existingReview = await ReviewRepository.findByProductAndUser(productId, userId);
    if (existingReview) throw new Error('You have already reviewed this product');

    await ReviewRepository.create({ 
        productId: Number(productId), 
        userId: Number(userId), 
        rating, 
        comment 
    });

    // Update Product Average Rating
    const avgRating = await ReviewRepository.getAverageRating(productId);
    // avgRating is number now
    await ReviewRepository.updateProductRating(productId, avgRating);
  }
}
