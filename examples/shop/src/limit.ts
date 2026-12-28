import type { NextFunction, Request, Response } from 'express';

/** At most `most` requests in a minute from one address. */
export function atMost(most: number) {
  const seen = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const recent = (seen.get(req.ip ?? '') ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= most) return res.status(429).json({ error: 'Too many attempts. Try again in a minute.' });
    seen.set(req.ip ?? '', [...recent, now]);
    next();
  };
}
