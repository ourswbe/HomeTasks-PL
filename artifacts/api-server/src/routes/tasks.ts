import { Router, type IRouter } from "express";
import {
  db,
  tasksTable,
  classesTable,
  classTeachersTable,
  classMembersTable,
  submissionsTable,
  usersTable,
} from "@workspace/db";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  CreateTaskBody,
  GradeSubmissionBody,
  SubmitTaskBody,
  UpdateTaskBody,
} from "@workspace/api-zod";
import {
  loadUser,
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from "../lib/auth";
import type { TestQuestion } from "@workspace/db";

const router: IRouter = Router();

async function classIdsForUser(userId: number, role: string): Promise<number[]> {
  if (role === "admin") {
    const all = await db.select({ id: classesTable.id }).from(classesTable);
    return all.map((c) => c.id);
  }
  if (role === "teacher") {
    const rows = await db
      .selectDistinct({ id: classTeachersTable.classId })
      .from(classTeachersTable)
      .where(eq(classTeachersTable.teacherId, userId));
    return rows.map((r) => r.id);
  }
  if (role === "student") {
    const rows = await db
      .selectDistinct({ id: classMembersTable.classId })
      .from(classMembersTable)
      .where(eq(classMembersTable.studentId, userId));
    return rows.map((r) => r.id);
  }
  return [];
}

router.get("/tasks", loadUser, requireAuth, async (req, res) => {
  const user = (req as AuthenticatedRequest).user;
  const filterClassId = req.query["classId"]
    ? Number(req.query["classId"])
    : undefined;

  let taskRows: (typeof tasksTable.$inferSelect)[] = [];
  if (user.role === "admin") {
    taskRows = filterClassId
      ? await db.select().from(tasksTable).where(eq(tasksTable.classId, filterClassId)).orderBy(desc(tasksTable.deadline))
      : await db.select().from(tasksTable).orderBy(desc(tasksTable.deadline));
  } else if (user.role === "teacher") {
    const cond = filterClassId
      ? and(eq(tasksTable.teacherId, user.id), eq(tasksTable.classId, filterClassId))
      : eq(tasksTable.teacherId, user.id);
    taskRows = await db.select().from(tasksTable).where(cond).orderBy(desc(tasksTable.deadline));
  } else {
    const myClassIds = await classIdsForUser(user.id, user.role);
    if (myClassIds.length === 0) {
      res.json([]);
      return;
    }
    const cond = filterClassId && myClassIds.includes(filterClassId)
      ? eq(tasksTable.classId, filterClassId)
      : inArray(tasksTable.classId, myClassIds);
    taskRows = await db.select().from(tasksTable).where(cond).orderBy(desc(tasksTable.deadline));
  }

  if (taskRows.length === 0) {
    res.json([]);
    return;
  }

  const taskIds = taskRows.map((t) => t.id);
  const classIds = Array.from(new Set(taskRows.map((t) => t.classId)));
  const teacherIds = Array.from(new Set(taskRows.map((t) => t.teacherId)));

  const classes = await db.select().from(classesTable).where(inArray(classesTable.id, classIds));
  const teachers = await db
    .select({ id: usersTable.id, fullName: usersTable.fullName })
    .from(usersTable)
    .where(inArray(usersTable.id, teacherIds));

  const classMap = new Map(classes.map((c) => [c.id, c]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  const submissionAgg = await db
    .select({
      taskId: submissionsTable.taskId,
      total: sql<number>`count(*)::int`,
      graded: sql<number>`sum(case when ${submissionsTable.status} = 'checked' then 1 else 0 end)::int`,
    })
    .from(submissionsTable)
    .where(inArray(submissionsTable.taskId, taskIds))
    .groupBy(submissionsTable.taskId);
  const aggMap = new Map(submissionAgg.map((a) => [a.taskId, a]));

  let mySubsMap = new Map<number, typeof submissionsTable.$inferSelect>();
  if (user.role === "student") {
    const mySubs = await db
      .select()
      .from(submissionsTable)
      .where(
        and(
          inArray(submissionsTable.taskId, taskIds),
          eq(submissionsTable.studentId, user.id),
        ),
      );
    mySubsMap = new Map(mySubs.map((s) => [s.taskId, s]));
  }

  const result = taskRows.map((t) => {
    const cls = classMap.get(t.classId);
    const tch = teacherMap.get(t.teacherId);
    const agg = aggMap.get(t.id);
    const mySub = mySubsMap.get(t.id);
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      deadline: t.deadline.toISOString(),
      type: t.type,
      classId: t.classId,
      className: cls?.name ?? "",
      teacherId: t.teacherId,
      teacherName: tch?.fullName ?? "",
      subject: t.subject,
      createdAt: t.createdAt.toISOString(),
      submissionCount: agg?.total ?? 0,
      gradedCount: agg?.graded ?? 0,
      mySubmissionStatus: user.role === "student"
        ? (mySub ? mySub.status : "not_submitted")
        : null,
      myScore: user.role === "student" && mySub ? mySub.score ?? null : null,
    };
  });
  res.json(result);
});

router.post("/tasks", loadUser, requireRole("teacher"), async (req, res) => {
  const parsed = CreateTaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Некорректные данные" });
    return;
  }
  const user = (req as AuthenticatedRequest).user;
  const data = parsed.data;
  const deadline = new Date(data.deadline);
  if (Number.isNaN(deadline.getTime())) {
    res.status(400).json({ error: "Неверная дата" });
    return;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (deadline < today) {
    res.status(400).json({ error: "Дедлайн не может быть в прошлом" });
    return;
  }
  const [assignment] = await db
    .select()
    .from(classTeachersTable)
    .where(
      and(
        eq(classTeachersTable.teacherId, user.id),
        eq(classTeachersTable.classId, data.classId),
      ),
    )
    .limit(1);
  if (!assignment) {
    res.status(403).json({ error: "Вы не привязаны к этому классу" });
    return;
  }
  const questions =
    data.type === "multiple_choice" && data.questions
      ? (data.questions as TestQuestion[])
      : null;
  if (data.type === "multiple_choice" && (!questions || questions.length === 0)) {
    res.status(400).json({ error: "Тест должен содержать хотя бы один вопрос" });
    return;
  }
  const [task] = await db
    .insert(tasksTable)
    .values({
      title: data.title,
      description: data.description,
      deadline,
      type: data.type,
      classId: data.classId,
      teacherId: user.id,
      subject: data.subject,
      questions,
    })
    .returning();
  if (!task) {
    res.status(500).json({ error: "Ошибка создания" });
    return;
  }
  res.json({
    id: task.id,
    title: task.title,
    description: task.description,
    deadline: task.deadline.toISOString(),
    type: task.type,
    classId: task.classId,
    teacherId: task.teacherId,
    subject: task.subject,
    questions: task.questions,
    createdAt: task.createdAt.toISOString(),
  });
});

router.get("/tasks/:taskId", loadUser, requireAuth, async (req, res) => {
  const taskId = Number(req.params.taskId);
  if (!taskId) {
    res.status(400).json({ error: "Некорректный идентификатор" });
    return;
  }
  const user = (req as AuthenticatedRequest).user;
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, taskId)).limit(1);
  if (!task) {
    res.status(404).json({ error: "Задание не найдено" });
    return;
  }
  const myClassIds = await classIdsForUser(user.id, user.role);
  if (user.role !== "admin" && !myClassIds.includes(task.classId)) {
    res.status(403).json({ error: "Доступ запрещён" });
    return;
  }
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, task.classId)).limit(1);
  const [tch] = await db
    .select({ id: usersTable.id, fullName: usersTable.fullName })
    .from(usersTable)
    .where(eq(usersTable.id, task.teacherId))
    .limit(1);
  let mySubmission = null;
  if (user.role === "student") {
    const [sub] = await db
      .select()
      .from(submissionsTable)
      .where(
        and(
          eq(submissionsTable.taskId, taskId),
          eq(submissionsTable.studentId, user.id),
        ),
      )
      .limit(1);
    if (sub) {
      mySubmission = {
        id: sub.id,
        taskId: sub.taskId,
        studentId: sub.studentId,
        textAnswer: sub.textAnswer,
        choiceAnswers: sub.choiceAnswers,
        score: sub.score,
        maxScore: sub.maxScore,
        feedback: sub.feedback,
        status: sub.status,
        submittedAt: sub.submittedAt.toISOString(),
        gradedAt: sub.gradedAt ? sub.gradedAt.toISOString() : null,
      };
    }
  }
  res.json({
    id: task.id,
    title: task.title,
    description: task.description,
    deadline: task.deadline.toISOString(),
    type: task.type,
    classId: task.classId,
    className: cls?.name ?? "",
    teacherId: task.teacherId,
    teacherName: tch?.fullName ?? "",
    subject: task.subject,
    questions: task.questions,
    createdAt: task.createdAt.toISOString(),
    mySubmission,
  });
});

router.put("/tasks/:taskId", loadUser, requireRole("teacher"), async (req, res) => {
  const taskId = Number(req.params.taskId);
  if (!taskId) {
    res.status(400).json({ error: "Некорректный идентификатор" });
    return;
  }
  const parsed = UpdateTaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Некорректные данные" });
    return;
  }
  const user = (req as AuthenticatedRequest).user;
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, taskId)).limit(1);
  if (!task) {
    res.status(404).json({ error: "Задание не найдено" });
    return;
  }
  if (task.teacherId !== user.id) {
    res.status(403).json({ error: "Доступ запрещён" });
    return;
  }
  const deadline = new Date(parsed.data.deadline);
  if (Number.isNaN(deadline.getTime())) {
    res.status(400).json({ error: "Неверная дата" });
    return;
  }
  const questions = parsed.data.questions ? (parsed.data.questions as TestQuestion[]) : task.questions;
  const [updated] = await db
    .update(tasksTable)
    .set({
      title: parsed.data.title,
      description: parsed.data.description,
      deadline,
      questions,
    })
    .where(eq(tasksTable.id, taskId))
    .returning();
  if (!updated) {
    res.status(500).json({ error: "Ошибка обновления" });
    return;
  }
  res.json({
    id: updated.id,
    title: updated.title,
    description: updated.description,
    deadline: updated.deadline.toISOString(),
    type: updated.type,
    classId: updated.classId,
    teacherId: updated.teacherId,
    subject: updated.subject,
    questions: updated.questions,
    createdAt: updated.createdAt.toISOString(),
  });
});

router.delete("/tasks/:taskId", loadUser, requireRole("teacher"), async (req, res) => {
  const taskId = Number(req.params.taskId);
  if (!taskId) {
    res.status(400).json({ error: "Некорректный идентификатор" });
    return;
  }
  const user = (req as AuthenticatedRequest).user;
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, taskId)).limit(1);
  if (!task) {
    res.status(404).json({ error: "Задание не найдено" });
    return;
  }
  if (task.teacherId !== user.id) {
    res.status(403).json({ error: "Доступ запрещён" });
    return;
  }
  await db.delete(tasksTable).where(eq(tasksTable.id, taskId));
  res.json({ ok: true });
});

router.post("/tasks/:taskId/submit", loadUser, requireRole("student"), async (req, res) => {
  const taskId = Number(req.params.taskId);
  if (!taskId) {
    res.status(400).json({ error: "Некорректный идентификатор" });
    return;
  }
  const parsed = SubmitTaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Некорректные данные" });
    return;
  }
  const user = (req as AuthenticatedRequest).user;
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, taskId)).limit(1);
  if (!task) {
    res.status(404).json({ error: "Задание не найдено" });
    return;
  }
  const myClassIds = await classIdsForUser(user.id, user.role);
  if (!myClassIds.includes(task.classId)) {
    res.status(403).json({ error: "Доступ запрещён" });
    return;
  }
  if (task.deadline.getTime() < Date.now()) {
    res.status(400).json({ error: "Срок сдачи задания истёк" });
    return;
  }

  let score: number | null = null;
  let maxScore: number | null = null;
  let status: "submitted" | "checked" = "submitted";
  let textAnswer: string | null = null;
  let choiceAnswers: { questionId: string; optionId: string }[] | null = null;

  if (task.type === "multiple_choice") {
    if (!parsed.data.choiceAnswers) {
      res.status(400).json({ error: "Не выбраны ответы" });
      return;
    }
    choiceAnswers = parsed.data.choiceAnswers;
    const questions = task.questions ?? [];
    maxScore = questions.length;
    score = 0;
    for (const q of questions) {
      const ans = choiceAnswers.find((a) => a.questionId === q.id);
      if (ans && ans.optionId === q.correctOptionId) {
        score += 1;
      }
    }
    status = "checked";
  } else {
    if (!parsed.data.textAnswer || !parsed.data.textAnswer.trim()) {
      res.status(400).json({ error: "Введите ответ" });
      return;
    }
    textAnswer = parsed.data.textAnswer;
  }

  const now = new Date();
  const [created] = await db
    .insert(submissionsTable)
    .values({
      taskId,
      studentId: user.id,
      textAnswer,
      choiceAnswers,
      score,
      maxScore,
      status,
      submittedAt: now,
      gradedAt: status === "checked" ? now : null,
    })
    .onConflictDoUpdate({
      target: [submissionsTable.taskId, submissionsTable.studentId],
      set: {
        textAnswer,
        choiceAnswers,
        score,
        maxScore,
        status,
        submittedAt: now,
        gradedAt: status === "checked" ? now : null,
        feedback: null,
      },
    })
    .returning();
  if (!created) {
    res.status(500).json({ error: "Ошибка отправки" });
    return;
  }
  res.json({
    id: created.id,
    taskId: created.taskId,
    studentId: created.studentId,
    textAnswer: created.textAnswer,
    choiceAnswers: created.choiceAnswers,
    score: created.score,
    maxScore: created.maxScore,
    feedback: created.feedback,
    status: created.status,
    submittedAt: created.submittedAt.toISOString(),
    gradedAt: created.gradedAt ? created.gradedAt.toISOString() : null,
  });
});

router.get("/tasks/:taskId/submissions", loadUser, requireRole("teacher"), async (req, res) => {
  const taskId = Number(req.params.taskId);
  if (!taskId) {
    res.status(400).json({ error: "Некорректный идентификатор" });
    return;
  }
  const user = (req as AuthenticatedRequest).user;
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, taskId)).limit(1);
  if (!task) {
    res.status(404).json({ error: "Задание не найдено" });
    return;
  }
  if (task.teacherId !== user.id) {
    res.status(403).json({ error: "Доступ запрещён" });
    return;
  }
  const rows = await db
    .select({
      id: submissionsTable.id,
      taskId: submissionsTable.taskId,
      studentId: submissionsTable.studentId,
      studentName: usersTable.fullName,
      studentEmail: usersTable.email,
      textAnswer: submissionsTable.textAnswer,
      choiceAnswers: submissionsTable.choiceAnswers,
      score: submissionsTable.score,
      maxScore: submissionsTable.maxScore,
      feedback: submissionsTable.feedback,
      status: submissionsTable.status,
      submittedAt: submissionsTable.submittedAt,
      gradedAt: submissionsTable.gradedAt,
    })
    .from(submissionsTable)
    .innerJoin(usersTable, eq(usersTable.id, submissionsTable.studentId))
    .where(eq(submissionsTable.taskId, taskId))
    .orderBy(desc(submissionsTable.submittedAt));
  res.json(
    rows.map((r) => ({
      id: r.id,
      taskId: r.taskId,
      studentId: r.studentId,
      studentName: r.studentName,
      studentEmail: r.studentEmail,
      textAnswer: r.textAnswer,
      choiceAnswers: r.choiceAnswers,
      score: r.score,
      maxScore: r.maxScore,
      feedback: r.feedback,
      status: r.status,
      submittedAt: r.submittedAt.toISOString(),
      gradedAt: r.gradedAt ? r.gradedAt.toISOString() : null,
    })),
  );
});

router.post("/submissions/:submissionId/grade", loadUser, requireRole("teacher"), async (req, res) => {
  const submissionId = Number(req.params.submissionId);
  if (!submissionId) {
    res.status(400).json({ error: "Некорректный идентификатор" });
    return;
  }
  const parsed = GradeSubmissionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Некорректные данные" });
    return;
  }
  const user = (req as AuthenticatedRequest).user;
  const [sub] = await db
    .select()
    .from(submissionsTable)
    .where(eq(submissionsTable.id, submissionId))
    .limit(1);
  if (!sub) {
    res.status(404).json({ error: "Работа не найдена" });
    return;
  }
  const [task] = await db
    .select()
    .from(tasksTable)
    .where(eq(tasksTable.id, sub.taskId))
    .limit(1);
  if (!task || task.teacherId !== user.id) {
    res.status(403).json({ error: "Доступ запрещён" });
    return;
  }
  const now = new Date();
  const [updated] = await db
    .update(submissionsTable)
    .set({
      score: parsed.data.score,
      feedback: parsed.data.feedback ?? null,
      status: "checked",
      gradedAt: now,
    })
    .where(eq(submissionsTable.id, submissionId))
    .returning();
  if (!updated) {
    res.status(500).json({ error: "Ошибка сохранения" });
    return;
  }
  res.json({
    id: updated.id,
    taskId: updated.taskId,
    studentId: updated.studentId,
    textAnswer: updated.textAnswer,
    choiceAnswers: updated.choiceAnswers,
    score: updated.score,
    maxScore: updated.maxScore,
    feedback: updated.feedback,
    status: updated.status,
    submittedAt: updated.submittedAt.toISOString(),
    gradedAt: updated.gradedAt ? updated.gradedAt.toISOString() : null,
  });
});

router.get("/my/recent-activity", loadUser, requireAuth, async (req, res) => {
  const user = (req as AuthenticatedRequest).user;
  const items: { id: string; kind: string; title: string; subtitle: string; timestamp: string }[] = [];

  if (user.role === "admin") {
    const recentSubs = await db
      .select({
        id: submissionsTable.id,
        submittedAt: submissionsTable.submittedAt,
        studentName: usersTable.fullName,
        taskTitle: tasksTable.title,
      })
      .from(submissionsTable)
      .innerJoin(usersTable, eq(usersTable.id, submissionsTable.studentId))
      .innerJoin(tasksTable, eq(tasksTable.id, submissionsTable.taskId))
      .orderBy(desc(submissionsTable.submittedAt))
      .limit(8);
    recentSubs.forEach((s) => {
      items.push({
        id: `sub_${s.id}`,
        kind: "submission_received",
        title: `${s.studentName} отправил работу`,
        subtitle: s.taskTitle,
        timestamp: s.submittedAt.toISOString(),
      });
    });
  } else if (user.role === "teacher") {
    const recent = await db
      .select({
        id: submissionsTable.id,
        submittedAt: submissionsTable.submittedAt,
        studentName: usersTable.fullName,
        taskTitle: tasksTable.title,
      })
      .from(submissionsTable)
      .innerJoin(usersTable, eq(usersTable.id, submissionsTable.studentId))
      .innerJoin(tasksTable, eq(tasksTable.id, submissionsTable.taskId))
      .where(eq(tasksTable.teacherId, user.id))
      .orderBy(desc(submissionsTable.submittedAt))
      .limit(8);
    recent.forEach((s) => {
      items.push({
        id: `sub_${s.id}`,
        kind: "submission_received",
        title: `${s.studentName} отправил работу`,
        subtitle: s.taskTitle,
        timestamp: s.submittedAt.toISOString(),
      });
    });
  } else {
    const myClassIds = await classIdsForUser(user.id, user.role);
    if (myClassIds.length > 0) {
      const recentTasks = await db
        .select({
          id: tasksTable.id,
          createdAt: tasksTable.createdAt,
          title: tasksTable.title,
          subject: tasksTable.subject,
        })
        .from(tasksTable)
        .where(inArray(tasksTable.classId, myClassIds))
        .orderBy(desc(tasksTable.createdAt))
        .limit(8);
      recentTasks.forEach((t) => {
        items.push({
          id: `task_${t.id}`,
          kind: "task_created",
          title: `Новое задание: ${t.title}`,
          subtitle: t.subject,
          timestamp: t.createdAt.toISOString(),
        });
      });
    }
    const myGraded = await db
      .select({
        id: submissionsTable.id,
        gradedAt: submissionsTable.gradedAt,
        score: submissionsTable.score,
        maxScore: submissionsTable.maxScore,
        taskTitle: tasksTable.title,
      })
      .from(submissionsTable)
      .innerJoin(tasksTable, eq(tasksTable.id, submissionsTable.taskId))
      .where(
        and(
          eq(submissionsTable.studentId, user.id),
          eq(submissionsTable.status, "checked"),
        ),
      )
      .orderBy(desc(submissionsTable.gradedAt))
      .limit(8);
    myGraded.forEach((s) => {
      const ts = s.gradedAt ? s.gradedAt : new Date();
      items.push({
        id: `graded_${s.id}`,
        kind: "submission_graded",
        title: `Проверено: ${s.taskTitle}`,
        subtitle:
          s.score !== null && s.maxScore !== null
            ? `Балл: ${s.score} из ${s.maxScore}`
            : s.score !== null
              ? `Балл: ${s.score}`
              : "Проверено",
        timestamp: ts.toISOString(),
      });
    });
  }
  items.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  res.json(items.slice(0, 12));
});

export default router;
