import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import compression from 'compression';
import swaggerUi from 'swagger-ui-express';
import authRouter from './routes/auth';
import productRouter from './routes/products';
import categoryRouter from './routes/categories';
import cartRouter from './routes/cart';
import orderRouter from './routes/orders';
import dashboardRouter from './routes/dashboard';
import userRouter from './routes/users';
import settingsRouter from './routes/settings';
import bulkUploadRouter from './routes/bulkUpload';
import reviewsRouter from './routes/reviews';
import paymentRouter from './routes/payment';
import transactionRouter from './routes/transactions';
import { notFound, errorHandler } from './middleware/errorMiddleware';
import swaggerSpec from './config/swagger';
import logger from './utils/logger';
import { config } from './config/env';

const app = express();

app.use(cors({
  origin: (origin, callback) => {
    const allowedOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173', config.FRONTEND_URL];
    if (!origin || allowedOrigins.includes(origin) || origin.startsWith('http://192.168.') || origin.startsWith('http://10.') || origin.startsWith('http://172.')) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));
app.use(cookieParser());

// Security Headers
app.use(helmet());

// Performance: Compression
app.use(compression());

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // Limit each IP to 300 requests per windowMs
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
});
app.use(limiter);

app.use(express.json());

// API Documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use('/api/auth', authRouter);
app.use('/api/products', productRouter);
app.use('/api/categories', categoryRouter);
app.use('/api/cart', cartRouter);
app.use('/api/orders', orderRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/users', userRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/bulk-upload', bulkUploadRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/payment', paymentRouter);
app.use('/api/transactions', transactionRouter);

app.get('/', (req, res) => {
  res.send('Hello, Veer Electronics!');
});

app.use(notFound);
app.use(errorHandler);

export default app;