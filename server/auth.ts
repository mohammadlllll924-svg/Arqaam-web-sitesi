import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.js';
import { findUserById } from './store.js';
import type { Role, User } from './types.js';

export type SafeUser = Omit<User, 'passwordHash'>;
export type AuthRequest = Request & { user?: SafeUser };

export function safeUser(user: User): SafeUser {
  const { passwordHash: _passwordHash, ...rest } = user;
  return rest;
}

export function signToken(user: User) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, config.jwtSecret, { expiresIn: '7d' });
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

function tokenFromRequest(req: Request) {
  const header = req.header('authorization');
  if (header?.startsWith('Bearer ')) return header.slice(7);
  const cookie = req.cookies?.otp_market_session;
  return typeof cookie === 'string' ? cookie : null;
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const token = tokenFromRequest(req);
    if (!token) return res.status(401).json({ error: 'يلزم تسجيل الدخول أولاً' });
    const payload = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    const userId = String(payload.sub || '');
    const user = await findUserById(userId);
    if (!user) return res.status(401).json({ error: 'جلسة غير صالحة' });
    req.user = safeUser(user);
    next();
  } catch {
    return res.status(401).json({ error: 'انتهت الجلسة، سجّل الدخول من جديد' });
  }
}

export function requireRole(role: Role) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || req.user.role !== role) return res.status(403).json({ error: 'ليس لديك صلاحية لهذه العملية' });
    next();
  };
}

export function setSession(res: Response, token: string) {
  res.cookie('otp_market_session', token, {
    httpOnly: true,
    sameSite: 'none',
    secure: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  });
}
