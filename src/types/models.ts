import { PrismaClient } from '@prisma/client';

export interface User {
  id?: number | string;
  name: string;
  email: string;
  password?: string;
  role: 'customer' | 'admin';
  mobileNumber?: string;
  address?: string | Address[]; // DB has TEXT, but app logic might parse it
  reset_password_token?: string | null;
  reset_password_expires?: Date | null;
}

export interface Address {
  id?: string;
  street?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  isDefault?: boolean;
}

export interface Product {
  id?: number | string;
  name: string;
  brand?: string;
  description?: string;
  price: number;
  originalPrice?: number;
  stock: number;
  imageUrl?: string;
  image?: string; // Alias often used
  features?: string[];
  inStock?: boolean;
  rating?: number;
  categoryId?: number;
  categoryName?: string; // Added for UI convenience
  is_archived?: boolean; // Keep snake_case if used or alias to isArchived
  isArchived?: boolean;
  reviewCount?: number;
  discount?: number; // Added for discounted products
}

export interface Order {
  id?: number | string;
  userId: number | string;
  totalAmount: number;
  status: string;
  orderDate?: Date;
  paymentType?: string;
  shippingAddress?: string | object;
  razorpay_payment_id?: string;
  items?: OrderItem[];
}

export interface OrderItem {
  id?: number | string;
  orderId?: number | string;
  productId: number | string;
  quantity: number;
  price: number;
  name?: string; 
  image?: string; 
}

export interface Review {
  id?: number | string;
  productId?: number | string;
  userId?: number | string;
  rating: number;
  comment?: string;
  date?: Date;
  userName?: string; 
}

export interface Settings {
  id?: number | string;
  deliveryCharge: number;
  serviceablePincodes: string;
  contactPhone: string;
  contactEmail: string;
}

export interface PaginationParams {
  page?: string | number;
  limit?: string | number;
  searchTerm?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  q?: string;
  category?: string;
  archived?: string | boolean;
  sortBy?: string;
  minPrice?: string | number;
  maxPrice?: string | number;
  minRating?: string | number;
}

export interface QueryOptions {
  limit?: number;
  offset?: number;
  conditions?: string[];
  queryParams?: any[]; // Keep any for SQL params array for now
  orderBy?: string;
}

export type PrismaTx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];
