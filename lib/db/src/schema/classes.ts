import { pgTable, serial, timestamp, varchar } from "drizzle-orm/pg-core";

export const classesTable = pgTable("classes", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  gradeLevel: varchar("grade_level", { length: 64 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ClassRow = typeof classesTable.$inferSelect;
export type NewClassRow = typeof classesTable.$inferInsert;
