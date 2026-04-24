import { Router, type IRouter } from "express";
import { db, usersTable, classMembersTable, classesTable } from "@workspace/db";
import { and, count, eq, notInArray, sql } from "drizzle-orm";
import { loadUser, requireRole, userToDto } from "../lib/auth";

const router: IRouter = Router();

router.get(
  "/admin/users",
  loadUser,
  requireRole("admin"),
  async (req, res) => {
    const role = req.query["role"] as string | undefined;
    const rows = role
      ? await db.select().from(usersTable).where(eq(usersTable.role, role))
      : await db.select().from(usersTable);
    res.json(rows.map(userToDto));
  },
);

router.get(
  "/admin/stats",
  loadUser,
  requireRole("admin"),
  async (_req, res) => {
    const [students] = await db
      .select({ c: count() })
      .from(usersTable)
      .where(eq(usersTable.role, "student"));
    const [teachers] = await db
      .select({ c: count() })
      .from(usersTable)
      .where(eq(usersTable.role, "teacher"));
    const [classes] = await db.select({ c: count() }).from(classesTable);

    const assignedStudentIds = await db
      .selectDistinct({ id: classMembersTable.studentId })
      .from(classMembersTable);
    const totalStudentsCount = students?.c ?? 0;
    const unassignedStudents =
      totalStudentsCount - assignedStudentIds.length;

    const assignedTeachersRows = await db.execute(
      sql`select count(distinct teacher_id)::int as c from class_teachers`,
    );
    const assignedTeachers = Number(
      (assignedTeachersRows.rows[0] as { c: number } | undefined)?.c ?? 0,
    );
    const unassignedTeachers = (teachers?.c ?? 0) - assignedTeachers;

    res.json({
      totalStudents: students?.c ?? 0,
      totalTeachers: teachers?.c ?? 0,
      totalClasses: classes?.c ?? 0,
      unassignedStudents: Math.max(0, unassignedStudents),
      unassignedTeachers: Math.max(0, unassignedTeachers),
    });
  },
);

router.get(
  "/admin/unassigned-students",
  loadUser,
  requireRole("admin"),
  async (_req, res) => {
    const assigned = await db
      .selectDistinct({ id: classMembersTable.studentId })
      .from(classMembersTable);
    const assignedIds = assigned.map((a) => a.id);
    const rows = assignedIds.length
      ? await db
          .select()
          .from(usersTable)
          .where(
            and(
              eq(usersTable.role, "student"),
              notInArray(usersTable.id, assignedIds),
            ),
          )
      : await db
          .select()
          .from(usersTable)
          .where(eq(usersTable.role, "student"));
    res.json(rows.map(userToDto));
  },
);

export default router;
