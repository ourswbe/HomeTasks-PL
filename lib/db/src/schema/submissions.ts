import {
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/pg-core";
import { tasksTable } from "./tasks";
import { usersTable } from "./users";

export type ChoiceAnswer = {
  questionId: string;
  optionId: string;
};

export const submissionsTable = pgTable(
  "submissions",
  {
    id: serial("id").primaryKey(),
    taskId: integer("task_id")
      .notNull()
      .references(() => tasksTable.id, { onDelete: "cascade" }),
    studentId: integer("student_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    textAnswer: text("text_answer"),
    choiceAnswers: jsonb("choice_answers").$type<ChoiceAnswer[] | null>(),
    score: real("score"),
    maxScore: real("max_score"),
    feedback: text("feedback"),
    status: varchar("status", { length: 16 }).notNull().default("submitted"),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    gradedAt: timestamp("graded_at", { withTimezone: true }),
  },
  (table) => [unique().on(table.taskId, table.studentId)],
);

export type SubmissionRow = typeof submissionsTable.$inferSelect;
export type NewSubmissionRow = typeof submissionsTable.$inferInsert;
