import prisma from '../config/prisma';
import { Category } from '@prisma/client';

export class CategoryRepository {
  static async findAll(): Promise<Category[]> {
    return await prisma.category.findMany({
      orderBy: { id: 'asc' }
    });
  }

  static async findByName(name: string): Promise<Category | null> {
    return await prisma.category.findUnique({
      where: { name },
    });
  }

  static async findById(id: string | number): Promise<Category | null> {
    return await prisma.category.findUnique({
      where: { id: Number(id) },
    });
  }

  static async create(name: string, icon?: string): Promise<Category> {
    return await prisma.category.create({
      data: {
        name,
        icon: icon || null,
      },
    });
  }

  static async update(id: string | number, name: string, icon?: string): Promise<Category> {
    return await prisma.category.update({
      where: { id: Number(id) },
      data: {
        name,
        icon: icon || null,
      },
    });
  }

  static async delete(id: string | number): Promise<Category> {
    return await prisma.category.delete({
      where: { id: Number(id) },
    });
  }
}
