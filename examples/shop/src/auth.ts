import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { sessions, users, type User } from './data.ts';

declare global {
  namespace Express { interface Request { user?: User } }
}

export function signIn(req: Request, res: Response) {
  const user = users.find((u) => u.email === req.body?.email);
  if (!user) return res.status(401).json({ error: 'Wrong email or password' });
  if (user.password !== req.body.password) return res.status(401).json({ error: 'Wrong email or password' });
  const token = randomUUID();
  sessions.set(token, user.id);
  res.json({ token, name: user.name });
}

/** Lets only signed-in people through. */
export function requireUser(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  req.user = users.find((u) => u.id === sessions.get(token ?? ''));
  if (!req.user) return res.status(401).json({ error: 'Please sign in' });
  next();
}

/** Lets only people with a certain role through. */
export function requireRole(role: User['role']) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.user?.role !== role) return res.status(403).json({ error: 'Not allowed' });
    next();
  };
}
