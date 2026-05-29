import { Request, Response } from 'express';
import { UserService } from '../services/userService';
import logger from '../utils/logger';

interface AuthRequest extends Request {
  user?: { id: string; role: string };
}

interface RegisterBody {
  name: string;
  email: string;
  password: string;
  mobileNumber?: string;
}

interface LoginBody {
  email: string;
  password: string;
}

interface ChangePasswordBody {
  oldPassword: string;
  newPassword: string;
}

interface ForgotPasswordBody {
  email: string;
}

interface ResetPasswordBody {
  password: string;
  confirmPassword: string;
}

export const register = async (req: Request<{}, {}, RegisterBody>, res: Response) => {
  try {
    const newUser = await UserService.register(req.body);
    res.status(201).json(newUser);
  } catch (error: unknown) {
    if (error instanceof Error) {
        if (error.message === 'User already exists') {
            return res.status(400).json({ message: error.message });
        }
        logger.error(`Register Error: ${error.message}`);
    }
    res.status(500).json({ message: 'Server error' });
  }
};

export const login = async (req: Request<{}, {}, LoginBody>, res: Response) => {
  try {
    const result = await UserService.login(req.body);
    
    // Set HTTP-only cookie
    res.cookie('token', result.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production', // Use secure in production
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', // 'none' for cross-site (if needed) or 'lax' for local
      maxAge: 15 * 24 * 60 * 60 * 1000 // 15 days
    });

    res.json(result);
  } catch (error: unknown) {
    if (error instanceof Error) {
        if (error.message === 'Invalid credentials') {
            return res.status(400).json({ message: error.message });
        }
        logger.error(`Login Error: ${error.message}`);
    }
    res.status(500).json({ message: 'Server error' });
  }
};

export const getMe = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: 'Not authorized' });

    const user = await UserService.getUserById(userId);
    res.json(user);
  } catch (error: unknown) {
    logger.error(`Get Me Error: ${error instanceof Error ? error.message : 'Unknown'}`);
    res.status(500).json({ message: 'Server error' });
  }
};

export const logout = (req: Request, res: Response) => {
  res.clearCookie('token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax'
  });
  res.status(200).json({ message: 'Logged out successfully' });
};

export const changePassword = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const body = req.body as ChangePasswordBody;
    await UserService.changePassword(userId, body.oldPassword, body.newPassword);
    res.json({ message: 'Password updated successfully' });
  } catch (error: unknown) {
    if (error instanceof Error) {
        if (error.message === 'User not found' || error.message === 'Incorrect old password') {
            return res.status(400).json({ message: error.message });
        }
        logger.error(`Change Password Error: ${error.message}`);
    }
    res.status(500).json({ message: 'Server error' });
  }
};

export const forgotPassword = async (req: Request<{}, {}, ForgotPasswordBody>, res: Response) => {
  try {
    await UserService.forgotPassword(req.body.email);
    res.status(200).json({ status: 'success', message: 'Token sent to email!' });
  } catch (error: unknown) {
    if (error instanceof Error) {
        if (error.message === 'User with that email does not exist') {
            return res.status(404).json({ message: error.message });
        }
        logger.error(`Forgot Password Error: ${error.message}`);
    }
    res.status(500).json({ message: 'Server error' });
  }
};

export const resetPassword = async (req: Request<{ token: string }, {}, ResetPasswordBody>, res: Response) => {
  try {
    const { token } = req.params;
    const { password, confirmPassword } = req.body;
    await UserService.resetPassword(token, password, confirmPassword);
    res.status(200).json({ message: 'Password reset successful!' });
  } catch (error: unknown) {
    if (error instanceof Error) {
        if (error.message === 'Passwords do not match' || error.message === 'Token is invalid or has expired') {
            return res.status(400).json({ message: error.message });
        }
        logger.error(`Reset Password Error: ${error.message}`);
    }
    res.status(500).json({ message: 'Server error' });
  }
};

