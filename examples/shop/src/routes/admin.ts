import { Router } from 'express';
import { requireRole, requireUser } from '../auth.ts';
import { orders, products, users } from '../data.ts';

export const admin = Router();
admin.use(requireUser);

admin.get('/customers', requireRole('manager'), (_req, res) => {
  res.json(users.map(({ id, name, email, address }) => ({ id, name, email, address })));
});

admin.get('/sales', requireRole('manager'), (_req, res) => {
  res.json({ orders: orders.length, total: orders.reduce((sum, o) => sum + o.total, 0) });
});

admin.patch('/products/:id', requireRole('manager'), (req, res) => {
  const product = products.find((p) => p.id === req.params.id);
  if (!product) return res.status(404).json({ error: 'No such product' });
  const { price } = req.body;
  if (typeof price !== 'number' || price <= 0) return res.status(400).json({ error: 'A price above 0 is needed' });
  product.price = price;
  res.json(product);
});

admin.delete('/customers/:id', requireRole('manager'), (req, res) => {
  const at = users.findIndex((u) => u.id === req.params.id);
  if (at < 0) return res.status(404).json({ error: 'No such customer' });
  const [gone] = users.splice(at, 1);
  res.json({ removed: gone.name });
});
