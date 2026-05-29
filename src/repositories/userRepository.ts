import prisma from '../config/prisma';
import { User, QueryOptions } from '../types/models';
import { Prisma } from '@prisma/client';

export class UserRepository {
  static async findAll({ limit, offset, searchTerm }: { limit: number; offset: number; searchTerm?: string }) {
    const where: Prisma.UserWhereInput = searchTerm
      ? {
          OR: [
            { name: { contains: searchTerm, mode: 'insensitive' } },
            { email: { contains: searchTerm, mode: 'insensitive' } },
          ],
        }
      : {};

    const users = await prisma.user.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { orders: true },
        },
      },
    });

    // Map to match the raw SQL result shape expected by Service (User interface + totalOrders)
    return users.map((u) => ({
      ...u,
      totalOrders: u._count.orders, // Extract count
      address: u.address, // already string/json
    }));
  }

  static async count({ searchTerm }: { searchTerm?: string }) {
    const where: Prisma.UserWhereInput = searchTerm
      ? {
          OR: [
            { name: { contains: searchTerm, mode: 'insensitive' } },
            { email: { contains: searchTerm, mode: 'insensitive' } },
          ],
        }
      : {};
      
    return await prisma.user.count({ where });
  }

  static async findByEmail(email: string): Promise<User | null> {
    const user = await prisma.user.findUnique({ where: { email } });
    return user as User | null;
  }

  static async findById(id: string | number): Promise<User | null> {
    const user = await prisma.user.findUnique({ where: { id: Number(id) } });
    return user as User | null;
  }

  static async create(user: User): Promise<User> {
    const { name, email, password, mobileNumber, role = 'customer' } = user;
    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: password!,
        role,
        mobileNumber,
      },
    });
    return newUser as User;
  }

  static async updatePassword(id: string | number, hashedPassword: string): Promise<void> {
    await prisma.user.update({
      where: { id: Number(id) },
      data: { password: hashedPassword },
    });
  }

  static async setResetToken(email: string, token: string, expires: Date): Promise<void> {
    await prisma.user.update({
      where: { email },
      data: {
        resetPasswordToken: token,
        resetPasswordExpires: expires,
      },
    });
  }

  static async findByResetToken(hashedToken: string): Promise<User | null> {
    const user = await prisma.user.findFirst({
      where: {
        resetPasswordToken: hashedToken,
        resetPasswordExpires: { gt: new Date() },
      },
    });
    return user as User | null;
  }

  static async clearResetToken(id: string | number): Promise<void> {
    await prisma.user.update({
      where: { id: Number(id) },
      data: {
        resetPasswordToken: null,
        resetPasswordExpires: null,
      },
    });
  }

  static async updateAddress(userId: string | number, addressJson: string): Promise<void> {
    await prisma.user.update({
      where: { id: Number(userId) },
      data: { address: addressJson },
    });
  }

  static async update(userId: string | number, data: Partial<User>): Promise<User | null> {
    const updateData: any = {
      name: data.name,
      mobileNumber: data.mobileNumber,
    };
    if (data.role) updateData.role = data.role;

    const updatedUser = await prisma.user.update({
      where: { id: Number(userId) },
      data: updateData,
    });
    return updatedUser as User;
  }

  static async delete(userId: string | number): Promise<User | null> {
    const deletedUser = await prisma.user.delete({
      where: { id: Number(userId) },
    });
    return deletedUser as User;
  }
}