import { Router, type IRouter } from "express";
import {
  db,
  tasksTable,
  classesTable,
  classMembersTable,
  classTeachersTable,
  submissionsTable,
  extensionRequestsTable,
  usersTable,
  type ChoiceAnswer,
} from "@workspace/db";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  loadUser,
  requireRole,
  type AuthenticatedRequest,
} from "../lib/auth";

const router: IRouter = Router();

type DraftBody = {
  textAnswer: string | null;
  choiceAnswers: ChoiceAnswer[] | null;
};

function parseDraftBody(body: unknown): DraftBody | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  let textAnswer: string | null = null;
  if (b.textAnswer != null) {
    if (typeof b.textAnswer !== "string") return null;
    textAnswer = b.textAnswer;
  }
  let choiceAnswers: ChoiceAnswer[] | null = null;
  if (b.choiceAnswers != null) {
    if (!Array.isArray(b.choiceAnswers)) return null;
    const out: ChoiceAnswer[] = [];
    for (const c of b.choiceAnswers) {
      if (!c || typeof c !== "object") return null;
      const o = c as Record<string, unknown>;
      if (typeof o.questionId !== "string" || typeof o.optionId !== "string") return null;
      out.push({ questionId: o.questionId, optionId: o.optionId });
    }
    choiceAnswers = out;
  }
  return { textAnswer, choiceAnswers };
}

function parseExtensionBody(body: unknown): { reason: string; requestedDeadline: string } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (typeof b.reason !== "string" || b.reason.trim().length === 0 || b.reason.length > 500) return null;
  if (typeof b.requestedDeadline !== "string") return null;
  return { reason: b.reason.trim(), requestedDeadline: b.requestedDeadline };
}

function parseDecideBody(body: unknown): { approve: boolean } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (typeof b.approve !== "boolean") return null;
  return { approve: b.approve };
}

router.post(
  "/tasks/:taskId/draft",
  loadUser,
  requireRole("student"),
  async (req, res) => {
    const taskId = Number(req.params.taskId);
    if (!taskId) {
      res.status(400).json({ error: "Некорректный идентификатор" });
      return;
    }
    const parsed = parseDraftBody(req.body);
    if (!parsed) {
      res.status(400).json({ error: "Некорректные данные" });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const [task] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, taskId))
      .limit(1);
    if (!task) {
      res.status(404).json({ error: "Задание не найдено" });
      return;
    }
    const [member] = await db
      .select()
      .from(classMembersTable)
      .where(
        and(
          eq(classMembersTable.classId, task.classId),
          eq(classMembersTable.studentId, user.id),
        ),
      )
      .limit(1);
    if (!member) {
      res.status(403).json({ error: "Доступ запрещён" });
      return;
    }
    const [existing] = await db
      .select()
      .from(submissionsTable)
      .where(
        and(
          eq(submissionsTable.taskId, taskId),
          eq(submissionsTable.studentId, user.id),
        ),
      )
      .limit(1);
    if (existing && existing.status === "checked") {
      res.status(400).json({ error: "Работа уже проверена" });
      return;
    }
    const now = new Date();
    const textAnswer = parsed.textAnswer;
    const choiceAnswers: ChoiceAnswer[] | null = parsed.choiceAnswers;
    const [saved] = await db
      .insert(submissionsTable)
      .values({
        taskId,
        studentId: user.id,
        textAnswer,
        choiceAnswers,
        status: "draft",
        submittedAt: now,
      })
      .onConflictDoUpdate({
        target: [submissionsTable.taskId, submissionsTable.studentId],
        set: {
          textAnswer,
          choiceAnswers,
          status: "draft",
          submittedAt: now,
        },
      })
      .returning();
    if (!saved) {
      res.status(500).json({ error: "Ошибка сохранения" });
      return;
    }
    res.json({
      id: saved.id,
      taskId: saved.taskId,
      studentId: saved.studentId,
      textAnswer: saved.textAnswer,
      choiceAnswers: saved.choiceAnswers,
      status: saved.status,
      submittedAt: saved.submittedAt.toISOString(),
    });
  },
);

router.post(
  "/tasks/:taskId/extension-requests",
  loadUser,
  requireRole("student"),
  async (req, res) => {
    const taskId = Number(req.params.taskId);
    if (!taskId) {
      res.status(400).json({ error: "Некорректный идентификатор" });
      return;
    }
    const parsed = parseExtensionBody(req.body);
    if (!parsed) {
      res.status(400).json({ error: "Некорректные данные" });
      return;
    }
    const requested = new Date(parsed.requestedDeadline);
    if (Number.isNaN(requested.getTime())) {
      res.status(400).json({ error: "Неверная дата" });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const [task] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, taskId))
      .limit(1);
    if (!task) {
      res.status(404).json({ error: "Задание не найдено" });
      return;
    }
    if (requested.getTime() <= task.deadline.getTime()) {
      res.status(400).json({
        error: "Новая дата должна быть позже текущего дедлайна",
      });
      return;
    }
    const [member] = await db
      .select()
      .from(classMembersTable)
      .where(
        and(
          eq(classMembersTable.classId, task.classId),
          eq(classMembersTable.studentId, user.id),
        ),
      )
      .limit(1);
    if (!member) {
      res.status(403).json({ error: "Доступ запрещён" });
      return;
    }
    const [existingPending] = await db
      .select()
      .from(extensionRequestsTable)
      .where(
        and(
          eq(extensionRequestsTable.taskId, taskId),
          eq(extensionRequestsTable.studentId, user.id),
          eq(extensionRequestsTable.status, "pending"),
        ),
      )
      .limit(1);
    if (existingPending) {
      res.status(400).json({ error: "У вас уже есть активный запрос" });
      return;
    }
    const [created] = await db
      .insert(extensionRequestsTable)
      .values({
        taskId,
        studentId: user.id,
        reason: parsed.reason,
        requestedDeadline: requested,
        status: "pending",
      })
      .returning();
    res.json({
      id: created!.id,
      taskId: created!.taskId,
      studentId: created!.studentId,
      reason: created!.reason,
      requestedDeadline: created!.requestedDeadline.toISOString(),
      status: created!.status,
      createdAt: created!.createdAt.toISOString(),
    });
  },
);

router.get(
  "/tasks/:taskId/extension-requests",
  loadUser,
  async (req, res) => {
    const taskId = Number(req.params.taskId);
    if (!taskId) {
      res.status(400).json({ error: "Некорректный идентификатор" });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const [task] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, taskId))
      .limit(1);
    if (!task) {
      res.status(404).json({ error: "Задание не найдено" });
      return;
    }
    if (user.role === "student") {
      const rows = await db
        .select()
        .from(extensionRequestsTable)
        .where(
          and(
            eq(extensionRequestsTable.taskId, taskId),
            eq(extensionRequestsTable.studentId, user.id),
          ),
        )
        .orderBy(desc(extensionRequestsTable.createdAt));
      res.json(
        rows.map((r) => ({
          id: r.id,
          taskId: r.taskId,
          studentId: r.studentId,
          studentName: null as string | null,
          reason: r.reason,
          requestedDeadline: r.requestedDeadline.toISOString(),
          status: r.status,
          decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        })),
      );
      return;
    }
    if (user.role === "teacher" && task.teacherId !== user.id) {
      res.status(403).json({ error: "Доступ запрещён" });
      return;
    }
    const rows = await db
      .select({
        id: extensionRequestsTable.id,
        taskId: extensionRequestsTable.taskId,
        studentId: extensionRequestsTable.studentId,
        studentName: usersTable.fullName,
        reason: extensionRequestsTable.reason,
        requestedDeadline: extensionRequestsTable.requestedDeadline,
        status: extensionRequestsTable.status,
        decidedAt: extensionRequestsTable.decidedAt,
        createdAt: extensionRequestsTable.createdAt,
      })
      .from(extensionRequestsTable)
      .innerJoin(usersTable, eq(usersTable.id, extensionRequestsTable.studentId))
      .where(eq(extensionRequestsTable.taskId, taskId))
      .orderBy(desc(extensionRequestsTable.createdAt));
    res.json(
      rows.map((r) => ({
        id: r.id,
        taskId: r.taskId,
        studentId: r.studentId,
        studentName: r.studentName,
        reason: r.reason,
        requestedDeadline: r.requestedDeadline.toISOString(),
        status: r.status,
        decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
    );
  },
);

router.get(
  "/extension-requests",
  loadUser,
  requireRole("teacher"),
  async (req, res) => {
    const user = (req as AuthenticatedRequest).user;
    const myTaskRows = await db
      .select({ id: tasksTable.id, title: tasksTable.title })
      .from(tasksTable)
      .where(eq(tasksTable.teacherId, user.id));
    const taskIds = myTaskRows.map((t) => t.id);
    if (taskIds.length === 0) {
      res.json([]);
      return;
    }
    const titleById = new Map(myTaskRows.map((t) => [t.id, t.title]));
    const rows = await db
      .select({
        id: extensionRequestsTable.id,
        taskId: extensionRequestsTable.taskId,
        studentId: extensionRequestsTable.studentId,
        studentName: usersTable.fullName,
        reason: extensionRequestsTable.reason,
        requestedDeadline: extensionRequestsTable.requestedDeadline,
        status: extensionRequestsTable.status,
        decidedAt: extensionRequestsTable.decidedAt,
        createdAt: extensionRequestsTable.createdAt,
      })
      .from(extensionRequestsTable)
      .innerJoin(usersTable, eq(usersTable.id, extensionRequestsTable.studentId))
      .where(
        and(
          inArray(extensionRequestsTable.taskId, taskIds),
          eq(extensionRequestsTable.status, "pending"),
        ),
      )
      .orderBy(desc(extensionRequestsTable.createdAt));
    res.json(
      rows.map((r) => ({
        id: r.id,
        taskId: r.taskId,
        taskTitle: titleById.get(r.taskId) ?? "",
        studentId: r.studentId,
        studentName: r.studentName,
        reason: r.reason,
        requestedDeadline: r.requestedDeadline.toISOString(),
        status: r.status,
        decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
    );
  },
);

router.post(
  "/extension-requests/:id/decide",
  loadUser,
  requireRole("teacher"),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Некорректный идентификатор" });
      return;
    }
    const parsed = parseDecideBody(req.body);
    if (!parsed) {
      res.status(400).json({ error: "Некорректные данные" });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const [request] = await db
      .select()
      .from(extensionRequestsTable)
      .where(eq(extensionRequestsTable.id, id))
      .limit(1);
    if (!request) {
      res.status(404).json({ error: "Запрос не найден" });
      return;
    }
    if (request.status !== "pending") {
      res.status(400).json({ error: "Запрос уже обработан" });
      return;
    }
    const [task] = await db
      .select()
      .from(tasksTable)
      .where(eq(tasksTable.id, request.taskId))
      .limit(1);
    if (!task || task.teacherId !== user.id) {
      res.status(403).json({ error: "Доступ запрещён" });
      return;
    }
    const newStatus = parsed.approve ? "approved" : "denied";
    const now = new Date();
    await db
      .update(extensionRequestsTable)
      .set({ status: newStatus, decidedAt: now })
      .where(eq(extensionRequestsTable.id, id));
    if (parsed.approve) {
      await db
        .update(tasksTable)
        .set({ deadline: request.requestedDeadline })
        .where(eq(tasksTable.id, task.id));
    }
    res.json({
      id,
      status: newStatus,
      decidedAt: now.toISOString(),
      newDeadline: parsed.approve
        ? request.requestedDeadline.toISOString()
        : null,
    });
  },
);

void classesTable;
void classTeachersTable;

export default router;
