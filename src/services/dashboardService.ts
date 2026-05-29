import { DashboardRepository } from '../repositories/dashboardRepository';

export class DashboardService {
  static async getStats() {
    const [totalRevenue, totalOrders, totalProducts, totalCustomers, recentOrders, lowStockProducts, revenueStats] = await Promise.all([
        DashboardRepository.getTotalRevenue(),
        DashboardRepository.getTotalOrders(),
        DashboardRepository.getTotalProducts(),
        DashboardRepository.getTotalCustomers(),
        DashboardRepository.getRecentOrders(5),
        DashboardRepository.getLowStockProducts(10),
        DashboardRepository.getRevenueStats()
    ]);

    // Format revenue stats for chart
    const formattedRevenueStats = revenueStats.map((stat: any) => ({
        name: stat.name,
        total: Number(stat.total)
    }));

    return {
        totalRevenue: Number(totalRevenue),
        totalOrders: Number(totalOrders),
        totalProducts: Number(totalProducts),
        totalCustomers: Number(totalCustomers),
        recentOrders: recentOrders.map((o: any) => ({ ...o, totalAmount: Number(o.totalAmount) })),
        lowStockProducts,
        revenueStats: formattedRevenueStats
    };
  }
}
