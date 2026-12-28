import { Router } from 'express';
import { orders as all, products } from '../data.ts';

export const orders = Router();

orders.get('/', (req, res) => {
  res.json(all.filter((o) => o.userId === req.user!.id));
});

orders.get('/:id', (req, res) => {
  const order = all.find((o) => o.id === req.params.id);
  if (!order || order.userId !== req.user!.id) return res.status(404).json({ error: 'No such order' });
  res.json(order);
});

orders.post('/', (req, res) => {
  const { productId, quantity } = req.body;
  const product = products.find((p) => p.id === productId);
  if (!product) return res.status(400).json({ error: 'No such product' });
  if (!Number.isInteger(quantity) || quantity < 1) return res.status(400).json({ error: 'Quantity must be at least 1' });
  const order = { id: `o${101 + all.length}`, userId: req.user!.id, productId, quantity, total: product.price * quantity };
  all.push(order);
  res.status(201).json(order);
});

orders.delete('/:id', (req, res) => {
  const at = all.findIndex((o) => o.id === req.params.id);
  if (at < 0) return res.status(404).json({ error: 'No such order' });
  if (all[at].userId !== req.user!.id) return res.status(403).json({ error: 'This is not your order' });
  const [gone] = all.splice(at, 1);
  res.json({ cancelled: gone.id });
});
