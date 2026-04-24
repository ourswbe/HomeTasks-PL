import type { NextFunction, Request, Response } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import type { UserRow } from "@workspace/db";

export type AuthenticatedRequest = Request & { user: UserRow };

export async function loadUser(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const userId = req.session.userId;
  if (!userId) {
    return next();
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  if (user) {
    (req as AuthenticatedRequest).user = user;
  }
  next();
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!(req as AuthenticatedRequest).user) {
    res.status(401).json({ error: "Требуется вход в систему" });
    return;
  }
  next();
}

export function requireRole(...roles: ("admin" | "teacher" | "student")[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      res.status(401).json({ error: "Требуется вход в систему" });
      return;
    }
    if (!roles.includes(user.role as "admin" | "teacher" | "student")) {
      res.status(403).json({ error: "Доступ запрещён" });
      return;
    }
    next();
  };
}

export function userToDto(u: UserRow) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    role: u.role,
    subject: u.subject,
    createdAt: u.createdAt.toISOString(),
  };
}
