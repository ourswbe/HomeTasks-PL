import { integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { tasksTable } from "./tasks";
import { usersTable } from "./users";

export const extensionRequestsTable = pgTable("extension_requests", {
  id: serial("id").primaryKey(),
  taskId: integer("task_id")
    .notNull()
    .references(() => tasksTable.id, { onDelete: "cascade" }),
  studentId: integer("student_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  requestedDeadline: timestamp("requested_deadline", { withTimezone: true }).notNull(),
  status: varchar("status", { length: 16 }).notNull().default("pending"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ExtensionRequestRow = typeof extensionRequestsTable.$inferSelect;
export type NewExtensionRequestRow = typeof extensionRequestsTable.$inferInsert;
