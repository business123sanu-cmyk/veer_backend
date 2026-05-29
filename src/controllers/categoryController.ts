
import { Request, Response } from 'express';
import { CategoryRepository } from '../repositories/categoryRepository';

export const getCategories = async (req: Request, res: Response) => {
  try {
    const categories = await CategoryRepository.findAll();
    res.json(categories);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};
