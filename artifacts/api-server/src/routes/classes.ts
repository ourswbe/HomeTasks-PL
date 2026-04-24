import { Router, type IRouter } from "express";
import {
  db,
  classesTable,
  classMembersTable,
  classTeachersTable,
  usersTable,
} from "@workspace/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  AddStudentToClassBody,
  AssignTeacherToClassBody,
  CreateClassBody,
} from "@workspace/api-zod";
import {
  loadUser,
  requireAuth,
  requireRole,
  userToDto,
  type AuthenticatedRequest,
} from "../lib/auth";

const router: IRouter = Router();

async function classesScopedToUser(userId: number, role: string) {
  if (role === "admin") {
    return await db.select().from(classesTable);
  }
  if (role === "teacher") {
    const myClassIds = await db
      .selectDistinct({ id: classTeachersTable.classId })
      .from(classTeachersTable)
      .where(eq(classTeachersTable.teacherId, userId));
    const ids = myClassIds.map((c) => c.id);
    if (ids.length === 0) return [];
    return await db.select().from(classesTable).where(inArray(classesTable.id, ids));
  }
  if (role === "student") {
    const myClassIds = await db
      .selectDistinct({ id: classMembersTable.classId })
      .from(classMembersTable)
      .where(eq(classMembersTable.studentId, userId));
    const ids = myClassIds.map((c) => c.id);
    if (ids.length === 0) return [];
    return await db.select().from(classesTable).where(inArray(classesTable.id, ids));
  }
  return [];
}

async function decorateClass(classRow: typeof classesTable.$inferSelect) {
  const studentRows = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(classMembersTable)
    .where(eq(classMembersTable.classId, classRow.id));
  const teacherJoin = await db
    .select({
      teacherId: classTeachersTable.teacherId,
      subject: classTeachersTable.subject,
      teacherName: usersTable.fullName,
      teacherEmail: usersTable.email,
    })
    .from(classTeachersTable)
    .innerJoin(usersTable, eq(usersTable.id, classTeachersTable.teacherId))
    .where(eq(classTeachersTable.classId, classRow.id));
  return {
    id: classRow.id,
    name: classRow.name,
    gradeLevel: classRow.gradeLevel,
    createdAt: classRow.createdAt.toISOString(),
    studentCount: studentRows[0]?.c ?? 0,
    teachers: teacherJoin.map((t) => ({
      teacherId: t.teacherId,
      teacherName: t.teacherName,
      teacherEmail: t.teacherEmail,
      subject: t.subject,
      classId: classRow.id,
    })),
  };
}

router.get("/classes", loadUser, requireAuth, async (req, res) => {
  const user = (req as AuthenticatedRequest).user;
  const rows = await classesScopedToUser(user.id, user.role);
  const decorated = await Promise.all(rows.map(decorateClass));
  res.json(decorated);
});

router.post("/classes", loadUser, requireRole("admin"), async (req, res) => {
  const parsed = CreateClassBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Некорректные данные" });
    return;
  }
  const [created] = await db
    .insert(classesTable)
    .values({
      name: parsed.data.name,
      gradeLevel: parsed.data.gradeLevel ?? null,
    })
    .returning();
  if (!created) {
    res.status(500).json({ error: "Ошибка создания класса" });
    return;
  }
  res.json({
    id: created.id,
    name: created.name,
    gradeLevel: created.gradeLevel,
    createdAt: created.createdAt.toISOString(),
  });
});

router.get("/classes/:classId", loadUser, requireAuth, async (req, res) => {
  const classId = Number(req.params.classId);
  if (!classId) {
    res.status(400).json({ error: "Некорректный идентификатор" });
    return;
  }
  const user = (req as AuthenticatedRequest).user;
  const allowed = await classesScopedToUser(user.id, user.role);
  const found = allowed.find((c) => c.id === classId);
  if (!found) {
    res.status(404).json({ error: "Класс не найден" });
    return;
  }
  res.json(await decorateClass(found));
});

router.delete(
  "/classes/:classId",
  loadUser,
  requireRole("admin"),
  async (req, res) => {
    const classId = Number(req.params.classId);
    if (!classId) {
      res.status(400).json({ error: "Некорректный идентификатор" });
      return;
    }
    await db.delete(classesTable).where(eq(classesTable.id, classId));
    res.json({ ok: true });
  },
);

router.get(
  "/classes/:classId/students",
  loadUser,
  requireAuth,
  async (req, res) => {
    const classId = Number(req.params.classId);
    if (!classId) {
      res.status(400).json({ error: "Некорректный идентификатор" });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const allowed = await classesScopedToUser(user.id, user.role);
    if (!allowed.some((c) => c.id === classId)) {
      res.status(403).json({ error: "Доступ запрещён" });
      return;
    }
    const rows = await db
      .select({
        id: usersTable.id,
        email: usersTable.email,
        fullName: usersTable.fullName,
        role: usersTable.role,
        subject: usersTable.subject,
        passwordHash: usersTable.passwordHash,
        createdAt: usersTable.createdAt,
      })
      .from(classMembersTable)
      .innerJoin(usersTable, eq(usersTable.id, classMembersTable.studentId))
      .where(eq(classMembersTable.classId, classId));
    res.json(rows.map(userToDto));
  },
);

router.post(
  "/classes/:classId/students",
  loadUser,
  requireRole("admin"),
  async (req, res) => {
    const classId = Number(req.params.classId);
    if (!classId) {
      res.status(400).json({ error: "Некорректный идентификатор" });
      return;
    }
    const parsed = AddStudentToClassBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Некорректные данные" });
      return;
    }
    const [student] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, parsed.data.studentId))
      .limit(1);
    if (!student || student.role !== "student") {
      res.status(400).json({ error: "Пользователь не является учеником" });
      return;
    }
    await db
      .insert(classMembersTable)
      .values({ classId, studentId: parsed.data.studentId })
      .onConflictDoNothing();
    res.json({ ok: true });
  },
);

router.delete(
  "/classes/:classId/students/:studentId",
  loadUser,
  requireRole("admin"),
  async (req, res) => {
    const classId = Number(req.params.classId);
    const studentId = Number(req.params.studentId);
    if (!classId || !studentId) {
      res.status(400).json({ error: "Некорректные данные" });
      return;
    }
    await db
      .delete(classMembersTable)
      .where(
        and(
          eq(classMembersTable.classId, classId),
          eq(classMembersTable.studentId, studentId),
        ),
      );
    res.json({ ok: true });
  },
);

router.get(
  "/classes/:classId/teachers",
  loadUser,
  requireAuth,
  async (req, res) => {
    const classId = Number(req.params.classId);
    if (!classId) {
      res.status(400).json({ error: "Некорректный идентификатор" });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const allowed = await classesScopedToUser(user.id, user.role);
    if (!allowed.some((c) => c.id === classId)) {
      res.status(403).json({ error: "Доступ запрещён" });
      return;
    }
    const rows = await db
      .select({
        teacherId: classTeachersTable.teacherId,
        subject: classTeachersTable.subject,
        teacherName: usersTable.fullName,
        teacherEmail: usersTable.email,
      })
      .from(classTeachersTable)
      .innerJoin(usersTable, eq(usersTable.id, classTeachersTable.teacherId))
      .where(eq(classTeachersTable.classId, classId));
    res.json(
      rows.map((r) => ({
        teacherId: r.teacherId,
        teacherName: r.teacherName,
        teacherEmail: r.teacherEmail,
        subject: r.subject,
        classId,
      })),
    );
  },
);

router.post(
  "/classes/:classId/teachers",
  loadUser,
  requireRole("admin"),
  async (req, res) => {
    const classId = Number(req.params.classId);
    if (!classId) {
      res.status(400).json({ error: "Некорректный идентификатор" });
      return;
    }
    const parsed = AssignTeacherToClassBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Некорректные данные" });
      return;
    }
    const [teacher] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, parsed.data.teacherId))
      .limit(1);
    if (!teacher || teacher.role !== "teacher") {
      res.status(400).json({ error: "Пользователь не является учителем" });
      return;
    }
    await db
      .insert(classTeachersTable)
      .values({
        classId,
        teacherId: parsed.data.teacherId,
        subject: parsed.data.subject,
      })
      .onConflictDoUpdate({
        target: [classTeachersTable.classId, classTeachersTable.teacherId],
        set: { subject: parsed.data.subject },
      });
    res.json({
      teacherId: teacher.id,
      teacherName: teacher.fullName,
      teacherEmail: teacher.email,
      subject: parsed.data.subject,
      classId,
    });
  },
);

router.delete(
  "/classes/:classId/teachers/:teacherId",
  loadUser,
  requireRole("admin"),
  async (req, res) => {
    const classId = Number(req.params.classId);
    const teacherId = Number(req.params.teacherId);
    if (!classId || !teacherId) {
      res.status(400).json({ error: "Некорректные данные" });
      return;
    }
    await db
      .delete(classTeachersTable)
      .where(
        and(
          eq(classTeachersTable.classId, classId),
          eq(classTeachersTable.teacherId, teacherId),
        ),
      );
    res.json({ ok: true });
  },
);

export default router;
