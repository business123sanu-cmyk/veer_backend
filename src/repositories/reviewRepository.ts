import prisma from '../config/prisma';

export class ReviewRepository {
  static async findByProductAndUser(productId: string | number, userId: string | number) {
    return await prisma.review.findFirst({
      where: {
        productId: Number(productId),
        userId: Number(userId),
      },
      select: { id: true },
    });
  }

  static async create(reviewData: { productId: number; userId: number; rating: number; comment: string }) {
    const { productId, userId, rating, comment } = reviewData;
    await prisma.review.create({
      data: {
        productId: Number(productId),
        userId: Number(userId),
        rating: rating,
        comment,
      },
    });
  }

  static async getAverageRating(productId: string | number) {
    const aggregate = await prisma.review.aggregate({
      _avg: {
        rating: true,
      },
      where: {
        productId: Number(productId),
      },
    });
    // aggregate._avg.rating is Decimal | null. Convert to number for compatibility.
    return Number(aggregate._avg.rating || 0);
  }

  static async updateProductRating(productId: string | number, averageRating: number) {
    await prisma.product.update({
      where: { id: Number(productId) },
      data: {
        rating: averageRating,
      },
    });
  }
}
