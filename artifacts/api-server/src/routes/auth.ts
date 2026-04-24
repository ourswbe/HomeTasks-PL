import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { LoginBody, RegisterBody } from "@workspace/api-zod";
import {
  loadUser,
  requireAuth,
  userToDto,
  type AuthenticatedRequest,
} from "../lib/auth";

const router: IRouter = Router();

router.post("/auth/register", async (req, res) => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Некорректные данные" });
    return;
  }
  const { email, password, fullName, role, subject } = parsed.data;
  const existing = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);
  if (existing.length > 0) {
    res.status(400).json({ error: "Пользователь с таким email уже существует" });
    return;
  }
  if (role === "teacher" && !subject) {
    res.status(400).json({ error: "Учитель должен выбрать предмет" });
    return;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const [user] = await db
    .insert(usersTable)
    .values({
      email,
      passwordHash,
      fullName,
      role,
      subject: role === "teacher" ? subject ?? null : null,
    })
    .returning();
  if (!user) {
    res.status(500).json({ error: "Ошибка создания пользователя" });
    return;
  }
  req.session.userId = user.id;
  res.json(userToDto(user));
});

router.post("/auth/login", async (req, res) => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Некорректные данные" });
    return;
  }
  const { email, password } = parsed.data;
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);
  if (!user) {
    res.status(401).json({ error: "Неверный email или пароль" });
    return;
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: "Неверный email или пароль" });
    return;
  }
  req.session.userId = user.id;
  res.json(userToDto(user));
});

router.post("/auth/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

router.get("/auth/me", loadUser, requireAuth, (req, res) => {
  const user = (req as AuthenticatedRequest).user;
  res.json(userToDto(user));
});

export default router;
