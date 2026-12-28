import { Router } from 'express';
import { requireUser } from '../auth.ts';
import { atMost } from '../limit.ts';

export const me = Router();
me.use(requireUser);

me.get('/', (req, res) => {
  const { name, email, address, credit } = req.user!;
  res.json({ name, email, address, credit });
});

me.patch('/address', (req, res) => {
  const { address } = req.body;
  if (typeof address !== 'string' || address.trim() === '') return res.status(400).json({ error: 'An address is needed' });
  if (address.length > 200) return res.status(400).json({ error: 'This address is too long' });
  req.user!.address = address;
  res.json({ address });
});

me.post('/voucher', atMost(5), (req, res) => {
  if (req.body.code !== 'WELCOME10') return res.status(404).json({ error: 'No such voucher' });
  req.user!.credit = 10;
  res.json({ credit: req.user!.credit });
});
