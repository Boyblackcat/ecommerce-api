const express = require('express');
const router = express.Router();
const pool = require('../db');

// GET /api/orders - Get all orders with customer info
router.get('/', async (req, res) => {
  try {
    const [orders] = await pool.query(`
      SELECT 
        o.id, o.total, o.status, o.created_at,
        c.id as customer_id, c.name as customer_name, c.email as customer_email
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      ORDER BY o.created_at DESC
    `);

    // Attach items to each order
    const ordersWithItems = await Promise.all(
      orders.map(async (order) => {
        const [items] = await pool.query(`
          SELECT 
            oi.id, oi.quantity, oi.price,
            p.id as product_id, p.name as product_name
          FROM order_items oi
          JOIN products p ON oi.product_id = p.id
          WHERE oi.order_id = ?
        `, [order.id]);
        return { ...order, items };
      })
    );

    res.json(ordersWithItems);
  } catch (err) {
    console.error('GET /orders error:', err);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// GET /api/orders/:id - Get order by ID
router.get('/:id', async (req, res) => {
  try {
    const [orders] = await pool.query(`
      SELECT 
        o.id, o.total, o.status, o.created_at,
        c.id as customer_id, c.name as customer_name, c.email as customer_email
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      WHERE o.id = ?
    `, [req.params.id]);

    if (orders.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const [items] = await pool.query(`
      SELECT 
        oi.id, oi.quantity, oi.price,
        p.id as product_id, p.name as product_name
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      WHERE oi.order_id = ?
    `, [req.params.id]);

    res.json({ ...orders[0], items });
  } catch (err) {
    console.error('GET /orders/:id error:', err);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

// POST /api/orders - Create new order (with transaction)
router.post('/', async (req, res) => {
  const { customer_id, items } = req.body;

  // Validation
  if (!customer_id) {
    return res.status(400).json({ error: 'customer_id is required' });
  }
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items must be a non-empty array' });
  }
  for (const item of items) {
    if (!item.product_id || !item.quantity || item.quantity < 1) {
      return res.status(400).json({ error: 'Each item must have product_id and quantity >= 1' });
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Verify customer exists
    const [customer] = await conn.query('SELECT id FROM customers WHERE id = ?', [customer_id]);
    if (customer.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Customer not found' });
    }

    let total = 0;
    const orderItems = [];

    // Validate stock and calculate total
    for (const item of items) {
      const [products] = await conn.query(
        'SELECT id, name, price, stock FROM products WHERE id = ? FOR UPDATE',
        [item.product_id]
      );
      if (products.length === 0) {
        await conn.rollback();
        return res.status(404).json({ error: `Product ID ${item.product_id} not found` });
      }
      const product = products[0];
      if (product.stock < item.quantity) {
        await conn.rollback();
        return res.status(400).json({
          error: `Insufficient stock for "${product.name}". Available: ${product.stock}, Requested: ${item.quantity}`
        });
      }
      const itemTotal = parseFloat(product.price) * item.quantity;
      total += itemTotal;
      orderItems.push({ product, quantity: item.quantity, price: product.price });
    }

    // Create order
    const [orderResult] = await conn.query(
      'INSERT INTO orders (customer_id, total, status) VALUES (?, ?, ?)',
      [customer_id, total.toFixed(2), 'pending']
    );
    const orderId = orderResult.insertId;

    // Insert order items and decrease stock
    for (const item of orderItems) {
      await conn.query(
        'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)',
        [orderId, item.product.id, item.quantity, item.price]
      );
      await conn.query(
        'UPDATE products SET stock = stock - ? WHERE id = ?',
        [item.quantity, item.product.id]
      );
    }

    await conn.commit();

    // Return created order
    const [newOrder] = await conn.query(`
      SELECT o.id, o.total, o.status, o.created_at,
        c.id as customer_id, c.name as customer_name, c.email as customer_email
      FROM orders o JOIN customers c ON o.customer_id = c.id
      WHERE o.id = ?
    `, [orderId]);

    const [newItems] = await conn.query(`
      SELECT oi.id, oi.quantity, oi.price, p.id as product_id, p.name as product_name
      FROM order_items oi JOIN products p ON oi.product_id = p.id
      WHERE oi.order_id = ?
    `, [orderId]);

    res.status(201).json({ ...newOrder[0], items: newItems });
  } catch (err) {
    await conn.rollback();
    console.error('POST /orders error:', err);
    res.status(500).json({ error: 'Failed to create order' });
  } finally {
    conn.release();
  }
});

// DELETE /api/orders/:id - Delete order
router.delete('/:id', async (req, res) => {
  try {
    const [existing] = await pool.query('SELECT id FROM orders WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }
    await pool.query('DELETE FROM orders WHERE id = ?', [req.params.id]);
    res.json({ message: 'Order deleted successfully', id: parseInt(req.params.id) });
  } catch (err) {
    console.error('DELETE /orders/:id error:', err);
    res.status(500).json({ error: 'Failed to delete order' });
  }
});

module.exports = router;
