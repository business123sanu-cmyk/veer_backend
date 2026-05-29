import { z } from 'zod';

export const registerSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(50),
    email: z.string().email(),
    password: z.string().min(6),
    mobileNumber: z.string().regex(/^[0-9]{10,15}$/, 'Mobile number must be between 10 and 15 digits.').optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(1, 'Password is required'),
  }),
});

export const productSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required'),
    brand: z.string().optional().nullable(),
    description: z.string().optional().nullable(),
    price: z.preprocess((val) => Number(val), z.number().min(0)),
    originalPrice: z.preprocess((val) => (val ? Number(val) : null), z.number().min(0).optional().nullable()),
    stock: z.preprocess((val) => Number(val), z.number().min(0)),
    categoryName: z.string().min(1, 'Category Name is required'),
    features: z.preprocess((val) => (typeof val === 'string' ? val.split(',') : val), z.array(z.string()).optional()),
    inStock: z.preprocess((val) => val === 'true' || val === true, z.boolean().optional()),
  }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    oldPassword: z.string().min(1, 'Old password is required'),
    newPassword: z.string().min(6, 'New password must be at least 6 characters'),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email address'),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string().min(6, 'Confirm password must be at least 6 characters'),
  }).refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  }),
});
