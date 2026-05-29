
-- Create the users table
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'customer',
  mobileNumber VARCHAR(255),
  address TEXT,
  reset_password_token VARCHAR(255),
  reset_password_expires TIMESTAMPTZ
);

-- Create the categories table
CREATE TABLE categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) UNIQUE NOT NULL,
  icon VARCHAR(255)
);

-- Insert the categories
INSERT INTO categories (name) VALUES
('Smartphones'),
('Laptops'),
('Audio'),
('Cameras'),
('Accessories'),
('Home-Appliances'),
('Gaming'),
('Smart-Home'),
('Wearables');


-- Create the products table
CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  brand VARCHAR(255),
  description TEXT,
  price NUMERIC(10, 2) NOT NULL,
  originalPrice NUMERIC(10, 2),
  stock INTEGER NOT NULL DEFAULT 0,
  imageUrl VARCHAR(255),
  features TEXT[],
  inStock BOOLEAN DEFAULT true,
  rating NUMERIC(2, 1) DEFAULT 0,
  categoryId INTEGER REFERENCES categories(id),
is_archived BOOLEAN DEFAULT FALSE
);

-- Create the product_images table
CREATE TABLE product_images (
  id SERIAL PRIMARY KEY,
  productId INTEGER REFERENCES products(id) ON DELETE CASCADE,
  imageUrl VARCHAR(255) NOT NULL
);

-- Create the orders table
CREATE TABLE orders (
    id SERIAL PRIMARY KEY,
    userId INT NOT NULL,
    totalAmount DECIMAL(10, 2) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Pending',
    orderDate TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    paymentType VARCHAR(50),
    shippingAddress TEXT,
    razorpay_payment_id VARCHAR(255),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);

-- Create the order_items table
CREATE TABLE order_items (
  id SERIAL PRIMARY KEY,
  orderId INTEGER REFERENCES orders(id) ON DELETE CASCADE,
  productId INTEGER REFERENCES products(id),
  quantity INTEGER NOT NULL,
  price NUMERIC(10, 2) NOT NULL
);

-- Create the reviews table
CREATE TABLE reviews (
  id SERIAL PRIMARY KEY,
  productId INTEGER REFERENCES products(id) ON DELETE CASCADE,
  userId INTEGER REFERENCES users(id) ON DELETE CASCADE,
  rating NUMERIC(2, 1) NOT NULL,
  comment TEXT,
  date TIMESTAMPTZ DEFAULT NOW()
);

-- Create the cart_items table
CREATE TABLE cart_items (
  id SERIAL PRIMARY KEY,
  userId INTEGER REFERENCES users(id) ON DELETE CASCADE,
  productId INTEGER REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL
);

-- Create the settings table
CREATE TABLE settings (
  id SERIAL PRIMARY KEY,
  deliveryCharge NUMERIC(10, 2) NOT NULL DEFAULT 0,
  serviceablePincodes TEXT NOT NULL DEFAULT '',
  contactPhone VARCHAR(255) NOT NULL DEFAULT '',
  contactEmail VARCHAR(255) NOT NULL DEFAULT ''
);

-- Add indexes for performance
CREATE INDEX idx_products_categoryId ON products(categoryId);
CREATE INDEX idx_product_images_productId ON product_images(productId);
CREATE INDEX idx_orders_userId ON orders(userId);
CREATE INDEX idx_order_items_orderId ON order_items(orderId);
CREATE INDEX idx_order_items_productId ON order_items(productId);
CREATE INDEX idx_reviews_productId ON reviews(productId);
CREATE INDEX idx_reviews_userId ON reviews(userId);
CREATE INDEX idx_cart_items_userId ON cart_items(userId);
CREATE INDEX idx_cart_items_productId ON cart_items(productId);
