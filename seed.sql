USE ecommerce;

-- Seed customers
INSERT INTO customers (name, email) VALUES
  ('สมชาย ใจดี', 'somchai@example.com'),
  ('สมหญิง รักเรียน', 'somying@example.com'),
  ('Karn Yong', 'karn@example.com'),
  ('John Doe', 'john@example.com'),
  ('Jane Smith', 'jane@example.com');

-- Seed products
INSERT INTO products (name, price, stock) VALUES
  ('iPhone 15 Pro', 45900.00, 50),
  ('Samsung Galaxy S24', 32900.00, 30),
  ('AirPods Pro', 8990.00, 100),
  ('iPad Air', 21900.00, 20),
  ('MacBook Air M3', 42900.00, 15),
  ('Wireless Charger', 1290.00, 200),
  ('Phone Case', 490.00, 500),
  ('USB-C Hub', 2490.00, 75);

-- Seed orders (optional - comment out if you want to test order creation manually)
-- INSERT INTO orders (customer_id, total, status) VALUES (1, 45900.00, 'completed');
-- INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (1, 1, 1, 45900.00);
