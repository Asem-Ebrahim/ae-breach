import express, { type NextFunction, type Request, type Response } from 'express';
import { requireUser, signIn } from './auth.ts';
import { products, reset } from './data.ts';
import { atMost } from './limit.ts';
import { admin } from './routes/admin.ts';
import { invoices } from './routes/invoices.ts';
import { me } from './routes/me.ts';
import { orders } from './routes/orders.ts';

export function createApp() {
  reset();
  const app = express();
  app.use(express.json());

  app.get('/products', (_req, res) => { res.json(products); });
  app.post('/login', atMost(8), signIn);
  app.use('/me', me);
  app.use('/orders', requireUser, orders);
  app.use('/invoices', invoices);
  app.use('/admin', admin);

  app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Something went wrong' });
  });
  return app;
}
