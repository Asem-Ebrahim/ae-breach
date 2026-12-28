import { Router } from 'express';
import { requireUser } from '../auth.ts';
import { invoices as all } from '../data.ts';

export const invoices = Router();

invoices.get('/', requireUser, (req, res) => {
  res.json(all.filter((i) => i.userId === req.user!.id));
});

// Every signed-in customer can open every invoice here. AE Breach is meant to find that.
invoices.get('/:id', requireUser, (req, res) => {
  const invoice = all.find((i) => i.id === req.params.id);
  if (!invoice) return res.status(404).json({ error: 'No such invoice' });
  res.json(invoice);
});
