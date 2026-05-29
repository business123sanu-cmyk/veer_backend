import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { UserRepository } from '../repositories/userRepository';
import { OrderRepository } from '../repositories/orderRepository';
import { SettingsRepository } from '../repositories/settingsRepository';
import { sendEmail } from '../utils/email';
import { v4 as uuidv4 } from 'uuid';
import { User, Address, PaginationParams } from '../types/models';

export class UserService {
  
  static async register(userData: Pick<User, 'name' | 'email' | 'password' | 'mobileNumber'>) {
    const { email, password } = userData;
    const existingUser = await UserRepository.findByEmail(email);
    if (existingUser) throw new Error('User already exists');

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password!, salt);

    // Default role to customer
    return await UserRepository.create({ ...userData, password: hashedPassword, role: 'customer' });
  }

  static async login(loginData: Pick<User, 'email' | 'password'>) {
    const { email, password } = loginData;
    const user = await UserRepository.findByEmail(email);
    if (!user) throw new Error('Invalid credentials');

    const isMatch = await bcrypt.compare(password!, user.password!);
    if (!isMatch) throw new Error('Invalid credentials');

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not defined');
    }
    const token = jwt.sign(
      { user: { id: user.id, role: user.role } },
      process.env.JWT_SECRET,
      { expiresIn: '15d' }
    );
    return { token, user };
  }

  static async changePassword(userId: string, oldPassword: string, newPassword: string) {
    const user = await UserRepository.findById(userId);
    if (!user) throw new Error('User not found');

    const isMatch = await bcrypt.compare(oldPassword, user.password!);
    if (!isMatch) throw new Error('Incorrect old password');

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    await UserRepository.updatePassword(userId, hashedPassword);
  }

  static async forgotPassword(email: string) {
    const user = await UserRepository.findByEmail(email);
    if (!user) throw new Error('User with that email does not exist');

    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    const expires = new Date(Date.now() + 10 * 60 * 1000);

    await UserRepository.setResetToken(email, hashedToken, expires);

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const resetUrl = `${frontendUrl}/reset-password/${resetToken}`;
    const message = `Forgot your password? Submit a PATCH request to: ${resetUrl}`;

    await sendEmail({ email: user.email, subject: 'Password Reset', message });
  }

  static async resetPassword(token: string, password: string, confirmPassword: string) {
    if (password !== confirmPassword) throw new Error('Passwords do not match');
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const user = await UserRepository.findByResetToken(hashedToken);
    if (!user) throw new Error('Token is invalid or has expired');

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    await UserRepository.updatePassword(user.id as string, hashedPassword);
    await UserRepository.clearResetToken(user.id as string);
  }

  // --- User Profile Methods ---

  static async getUsers({ page = '1', limit = '15', searchTerm }: PaginationParams) {
      const pageNum = parseInt(page as string);
      const limitNum = parseInt(limit as string);
      const offset = (pageNum - 1) * limitNum;

      const users = await UserRepository.findAll({ limit: limitNum, offset, searchTerm });
      const totalCount = await UserRepository.count({ searchTerm });

      const formattedUsers = users.map((user) => {
          let parsedAddresses: Address[] = [];
          if (typeof user.address === 'string') {
             try { parsedAddresses = JSON.parse(user.address); } catch (e) { parsedAddresses = []; }
          }
          return { ...user, addresses: parsedAddresses };
      });

      return { users: formattedUsers, totalCount };
  }

  static async getUserById(id: string) {
      const user = await UserRepository.findById(id);
      if (!user) throw new Error('User not found');
      
      let addresses: Address[] = [];
      if (typeof user.address === 'string') {
          try { addresses = JSON.parse(user.address); } catch (e) { addresses = []; }
      }
      
      const totalOrders = await OrderRepository.count({ userId: id });
      
      return { ...user, addresses, totalOrders };
  }

  static async addAddress(userId: string, addressData: Address) {
      const settings = await SettingsRepository.find();
      const allowed = settings?.serviceablePincodes?.split(',').map((p:string) => p.trim()) || [];
      if (allowed.length > 0 && addressData.zipCode && !allowed.includes(addressData.zipCode)) {
          throw new Error(`Delivery not available for pincode ${addressData.zipCode}`);
      }

      const user = await UserRepository.findById(userId);
      let addresses: Address[] = [];
      try { addresses = JSON.parse((user?.address as string) || '[]'); } catch (e) {}

      const newAddress: Address = { id: uuidv4(), ...addressData, isDefault: addresses.length === 0 };
      addresses.push(newAddress);

      await UserRepository.updateAddress(userId, JSON.stringify(addresses));
      return newAddress;
  }

  static async updateAddress(userId: string, addressId: string, addressData: Address) {
      const settings = await SettingsRepository.find();
      const allowed = settings?.serviceablePincodes?.split(',').map((p:string) => p.trim()) || [];
      if (allowed.length > 0 && addressData.zipCode && !allowed.includes(addressData.zipCode)) {
          throw new Error(`Delivery not available for pincode ${addressData.zipCode}`);
      }

      const user = await UserRepository.findById(userId);
      let addresses: Address[] = [];
      try { addresses = JSON.parse((user?.address as string) || '[]'); } catch (e) {}

      const index = addresses.findIndex((a) => a.id === addressId);
      if (index === -1) throw new Error('Address not found');

      addresses[index] = { ...addresses[index], ...addressData };
      await UserRepository.updateAddress(userId, JSON.stringify(addresses));
      return addresses[index];
  }

  static async deleteAddress(userId: string, addressId: string) {
      const user = await UserRepository.findById(userId);
      let addresses: Address[] = [];
      try { addresses = JSON.parse((user?.address as string) || '[]'); } catch (e) {}

      const newAddresses = addresses.filter((a) => a.id !== addressId);
      if (newAddresses.length === addresses.length) throw new Error('Address not found');

      if (!newAddresses.some((a) => a.isDefault) && newAddresses.length > 0) {
          newAddresses[0].isDefault = true;
      }

      await UserRepository.updateAddress(userId, JSON.stringify(newAddresses));
  }

  static async setDefaultAddress(userId: string, addressId: string) {
      const user = await UserRepository.findById(userId);
      let addresses: Address[] = [];
      try { addresses = JSON.parse((user?.address as string) || '[]'); } catch (e) {}

      let found = false;
      addresses = addresses.map((a) => {
          if (a.id === addressId) { found = true; return { ...a, isDefault: true }; }
          return { ...a, isDefault: false };
      });

      if (!found) throw new Error('Address not found');
      await UserRepository.updateAddress(userId, JSON.stringify(addresses));
      return addresses.find((a) => a.id === addressId);
  }

  static async updateUser(userId: string, updateData: Partial<User>) {
      const updatedUser = await UserRepository.update(userId, updateData);
      if (!updatedUser) throw new Error('User not found');
      
      let addresses: Address[] = [];
      if (typeof updatedUser.address === 'string') {
          try { addresses = JSON.parse(updatedUser.address); } catch (e) { addresses = []; }
      }
      return { ...updatedUser, addresses };
  }

  static async deleteUser(userId: string) {
      const result = await UserRepository.delete(userId);
      if (!result) throw new Error('User not found');
  }
}