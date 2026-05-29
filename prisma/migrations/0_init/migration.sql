-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "role" VARCHAR(50) NOT NULL DEFAULT 'customer',
    "mobilenumber" VARCHAR(255),
    "address" TEXT,
    "reset_password_token" VARCHAR(255),
    "reset_password_expires" TIMESTAMPTZ,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "icon" VARCHAR(255),

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "brand" VARCHAR(255),
    "description" TEXT,
    "price" DECIMAL(10,2) NOT NULL,
    "originalprice" DECIMAL(10,2),
    "stock" INTEGER NOT NULL DEFAULT 0,
    "imageurl" VARCHAR(255),
    "features" TEXT[],
    "instock" BOOLEAN DEFAULT true,
    "rating" DECIMAL(2,1) DEFAULT 0,
    "categoryid" INTEGER,
    "is_archived" BOOLEAN DEFAULT false,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_images" (
    "id" SERIAL NOT NULL,
    "productid" INTEGER,
    "imageurl" VARCHAR(255) NOT NULL,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" SERIAL NOT NULL,
    "userid" INTEGER NOT NULL,
    "totalamount" DECIMAL(10,2) NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'Pending',
    "orderdate" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    "paymenttype" VARCHAR(50),
    "shippingaddress" TEXT,
    "razorpay_payment_id" VARCHAR(255),

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" SERIAL NOT NULL,
    "orderid" INTEGER,
    "productid" INTEGER,
    "quantity" INTEGER NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" SERIAL NOT NULL,
    "productid" INTEGER,
    "userid" INTEGER,
    "rating" DECIMAL(2,1) NOT NULL,
    "comment" TEXT,
    "date" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_items" (
    "id" SERIAL NOT NULL,
    "userid" INTEGER,
    "productid" INTEGER,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" SERIAL NOT NULL,
    "deliverycharge" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "serviceablepincodes" TEXT NOT NULL DEFAULT '',
    "contactphone" VARCHAR(255) NOT NULL DEFAULT '',
    "contactemail" VARCHAR(255) NOT NULL DEFAULT '',

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- CreateIndex
CREATE INDEX "products_categoryid_idx" ON "products"("categoryid");

-- CreateIndex
CREATE INDEX "product_images_productid_idx" ON "product_images"("productid");

-- CreateIndex
CREATE INDEX "orders_userid_idx" ON "orders"("userid");

-- CreateIndex
CREATE INDEX "order_items_orderid_idx" ON "order_items"("orderid");

-- CreateIndex
CREATE INDEX "order_items_productid_idx" ON "order_items"("productid");

-- CreateIndex
CREATE INDEX "reviews_productid_idx" ON "reviews"("productid");

-- CreateIndex
CREATE INDEX "reviews_userid_idx" ON "reviews"("userid");

-- CreateIndex
CREATE INDEX "cart_items_userid_idx" ON "cart_items"("userid");

-- CreateIndex
CREATE INDEX "cart_items_productid_idx" ON "cart_items"("productid");

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_categoryid_fkey" FOREIGN KEY ("categoryid") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_productid_fkey" FOREIGN KEY ("productid") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_userid_fkey" FOREIGN KEY ("userid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_orderid_fkey" FOREIGN KEY ("orderid") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_productid_fkey" FOREIGN KEY ("productid") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_productid_fkey" FOREIGN KEY ("productid") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_userid_fkey" FOREIGN KEY ("userid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_userid_fkey" FOREIGN KEY ("userid") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_productid_fkey" FOREIGN KEY ("productid") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
