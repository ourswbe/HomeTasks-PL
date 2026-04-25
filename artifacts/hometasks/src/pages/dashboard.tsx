import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  useGetAdminStats,
  useListClasses,
  useListTasks,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth-context";
import { formatDateTime, formatRelative } from "@/lib/format";
import {
  GraduationCap,
  BookOpen,
  Users,
  ClipboardList,
  Plus,
  ArrowRight,
  AlarmClock,
  Trophy,
  CheckCircle2,
  Clock3,
  Inbox,
} from "lucide-react";

type RecentItem = {
  id: string;
  kind: string;
  title: string;
  subtitle: string;
  timestamp: string;
};

type StudentTask = {
  id: number;
  title: string;
  deadline: string;
  className: string;
  subject: string;
  mySubmissionStatus: string | null;
  myScore: number | null;
};

type TeacherTask = {
  id: number;
  title: string;
  deadline: string;
  className: string;
  subject: string;
  submissionCount: number;
  gradedCount: number;
};

type ExtensionRequest = {
  id: number;
  taskId: number;
  taskTitle: string;
  studentId: number;
  studentName: string;
  reason: string;
  requestedDeadline: string;
  status: string;
  createdAt: string;
};

const MS_24H = 24 * 60 * 60 * 1000;

function hoursUntil(iso: string): number {
  return (new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60);
}

function isUrgent(iso: string): boolean {
  const ms = new Date(iso).getTime() - Date.now();
  return ms > 0 && ms < MS_24H;
}

function isOverdue(iso: string): boolean {
  return new Date(iso).getTime() < Date.now();
}

function timeLeftLabel(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms < 0) return "Просрочено";
  const h = Math.floor(ms / (1000 * 60 * 60));
  if (h < 1) {
    const m = Math.floor(ms / (1000 * 60));
    return `Осталось ${m} мин`;
  }
  if (h < 24) return `Осталось ${h} ч`;
  const d = Math.floor(h / 24);
  return `Осталось ${d} дн`;
}

async function fetchRecent(): Promise<RecentItem[]> {
  const r = await fetch("/api/my/recent-activity");
  if (!r.ok) throw new Error("Не удалось загрузить активность");
  return r.json();
}

async function fetchExtensionRequests(): Promise<ExtensionRequest[]> {
  const r = await fetch("/api/extension-requests");
  if (!r.ok) return [];
  return r.json();
}

function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
  href,
  testId,
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon: React.ReactNode;
  tone?: "default" | "warning" | "success";
  href?: string;
  testId?: string;
}) {
  const ring =
    tone === "warning"
      ? "bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"
      : tone === "success"
        ? "bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"
        : "bg-primary/10 text-primary";
  const inner = (
    <Card className={tone === "warning" && Number(value) > 0 ? "border-rose-300 dark:border-rose-500/40" : undefined}>
      <CardContent className="flex items-center gap-4 p-5">
        <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${ring}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
          <div className="mt-0.5 text-2xl font-bold text-foreground" data-testid={testId}>{value}</div>
          {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
        </div>
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function TaskListItem({
  task,
  rightSlot,
  showRiskZone,
}: {
  task: { id: number; title: string; deadline: string; className: string; subject?: string };
  rightSlot?: React.ReactNode;
  showRiskZone?: boolean;
}) {
  const overdue = isOverdue(task.deadline);
  const urgent = !overdue && isUrgent(task.deadline);
  const showPulse = showRiskZone && urgent;
  return (
    <Link
      href={`/tasks/${task.id}`}
      className={`flex items-center justify-between rounded-lg border px-4 py-3 transition-colors ${
        showPulse
          ? "risk-zone"
          : overdue
            ? "border-rose-300 bg-rose-50/50 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-rose-500/10"
            : "border-border bg-card hover:bg-accent"
      }`}
      data-testid={`row-task-${task.id}`}
    >
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{task.title}</div>
        <div className="text-xs text-muted-foreground">
          {task.subject ? `${task.subject} · ` : ""}
          {task.className} · до {formatDateTime(task.deadline)}
        </div>
        {(showPulse || overdue) && (
          <div className={`mt-1 text-xs font-medium ${overdue ? "text-rose-600 dark:text-rose-400" : "text-rose-600 dark:text-rose-300"}`}>
            {overdue ? "Просрочено" : timeLeftLabel(task.deadline)}
          </div>
        )}
      </div>
      {rightSlot}
    </Link>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight" data-testid="text-greeting">
          Здравствуйте, {user.fullName.split(/\s+/)[0]}!
        </h1>
        <p className="mt-1 text-muted-foreground">
          {user.role === "admin" && "Управляйте классами, учителями и учениками"}
          {user.role === "teacher" && "Создавайте задания и проверяйте работы"}
          {user.role === "student" && "Просматривайте задания и сдавайте работы"}
        </p>
      </div>

      {user.role === "admin" && <AdminDashboard />}
      {user.role === "teacher" && <TeacherDashboard />}
      {user.role === "student" && <StudentDashboard />}
    </div>
  );
}

function AdminDashboard() {
  const { data: stats } = useGetAdminStats();
  const { data: classes } = useListClasses();
  const { data: recent } = useQuery({ queryKey: ["recent"], queryFn: fetchRecent });
  const s = stats as
    | {
        totalStudents: number;
        totalTeachers: number;
        totalClasses: number;
        unassignedStudents: number;
        unassignedTeachers: number;
      }
    | undefined;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Учеников" value={s?.totalStudents ?? "—"} hint={s ? `${s.unassignedStudents} без класса` : undefined} icon={<GraduationCap className="h-6 w-6" />} />
        <StatCard label="Учителей" value={s?.totalTeachers ?? "—"} hint={s ? `${s.unassignedTeachers} без класса` : undefined} icon={<Users className="h-6 w-6" />} />
        <StatCard label="Классов" value={s?.totalClasses ?? "—"} icon={<BookOpen className="h-6 w-6" />} />
        <StatCard label="Без класса" value={s?.unassignedStudents ?? 0} icon={<ClipboardList className="h-6 w-6" />} tone={s && s.unassignedStudents > 0 ? "warning" : "default"} href="/users" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Классы</CardTitle>
              <CardDescription>Все классы платформы</CardDescription>
            </div>
            <Link href="/classes">
              <Button variant="outline" size="sm" data-testid="link-all-classes">
                Все классы
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {!classes || classes.length === 0 ? (
              <EmptyHint label="Нет классов" />
            ) : (
              <div className="space-y-2">
                {(classes as Array<{
                  id: number;
                  name: string;
                  gradeLevel: string | null;
                  studentCount: number;
                  teachers: { teacherName: string; subject: string }[];
                }>)
                  .slice(0, 5)
                  .map((c) => (
                    <Link
                      key={c.id}
                      href={`/classes/${c.id}`}
                      className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:bg-accent"
                      data-testid={`row-class-${c.id}`}
                    >
                      <div>
                        <div className="font-medium">{c.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {c.studentCount} учеников · {c.teachers.length} учителей
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </Link>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>
        <RecentActivityCard items={recent ?? []} />
      </div>
    </>
  );
}

function TeacherDashboard() {
  const { data: classes } = useListClasses();
  const { data: tasks } = useListTasks();
  const { data: recent } = useQuery({ queryKey: ["recent"], queryFn: fetchRecent });
  const { data: extensions } = useQuery({
    queryKey: ["extension-requests"],
    queryFn: fetchExtensionRequests,
  });

  const myClasses = (classes ?? []) as Array<{
    id: number;
    name: string;
    studentCount: number;
  }>;
  const myTasks = (tasks ?? []) as TeacherTask[];
  const ungraded = myTasks.reduce((n, t) => n + (t.submissionCount - t.gradedCount), 0);
  const upcoming = [...myTasks]
    .filter((t) => !isOverdue(t.deadline))
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
    .slice(0, 5);
  const pendingExtensions = extensions ?? [];

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Мои классы" value={myClasses.length} icon={<GraduationCap className="h-6 w-6" />} />
        <StatCard label="Заданий" value={myTasks.length} icon={<BookOpen className="h-6 w-6" />} />
        <StatCard
          label="На проверке"
          value={ungraded}
          hint={ungraded > 0 ? "ждут вашей оценки" : "всё проверено"}
          icon={<Inbox className="h-6 w-6" />}
          tone={ungraded > 0 ? "warning" : "success"}
          testId="stat-ungraded"
        />
        <StatCard
          label="Запросы продления"
          value={pendingExtensions.length}
          hint={pendingExtensions.length > 0 ? "новых запросов" : "новых нет"}
          icon={<AlarmClock className="h-6 w-6" />}
          tone={pendingExtensions.length > 0 ? "warning" : "default"}
          testId="stat-extensions"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Ближайшие дедлайны</CardTitle>
              <CardDescription>Активные задания, отсортированные по сроку</CardDescription>
            </div>
            <Link href="/tasks/new">
              <Button size="sm" data-testid="button-new-task">
                <Plus className="mr-2 h-4 w-4" />
                Новое задание
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? (
              <EmptyHint label="Нет активных заданий" />
            ) : (
              <div className="space-y-2">
                {upcoming.map((t) => (
                  <TaskListItem
                    key={t.id}
                    task={t}
                    rightSlot={
                      <Badge variant={t.submissionCount === t.gradedCount ? "secondary" : "default"}>
                        {t.gradedCount}/{t.submissionCount}
                      </Badge>
                    }
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Запросы продления</CardTitle>
            <CardDescription>Ученики просят больше времени</CardDescription>
          </CardHeader>
          <CardContent>
            {pendingExtensions.length === 0 ? (
              <EmptyHint label="Нет новых запросов" />
            ) : (
              <ul className="space-y-3">
                {pendingExtensions.slice(0, 5).map((r) => (
                  <li key={r.id} className="rounded-lg border border-border bg-card p-3" data-testid={`row-extension-${r.id}`}>
                    <Link href={`/tasks/${r.taskId}`} className="block">
                      <div className="text-sm font-medium">{r.taskTitle}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.studentName} · до {formatDateTime(r.requestedDeadline)}
                      </div>
                      <div className="mt-1 line-clamp-2 text-xs">{r.reason}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <RecentActivityCard items={recent ?? []} fullWidth />
    </>
  );
}

function StudentDashboard() {
  const { data: classes } = useListClasses();
  const { data: tasks } = useListTasks();
  const { data: recent } = useQuery({ queryKey: ["recent"], queryFn: fetchRecent });

  const myClasses = (classes ?? []) as Array<{ id: number; name: string }>;
  const myTasks = (tasks ?? []) as StudentTask[];

  const todo = myTasks.filter(
    (t) => t.mySubmissionStatus === "not_submitted" || t.mySubmissionStatus === "draft",
  );
  const urgent = todo
    .filter((t) => isUrgent(t.deadline) || (isOverdue(t.deadline) && t.mySubmissionStatus !== "checked"))
    .sort((a, b) => hoursUntil(a.deadline) - hoursUntil(b.deadline));

  const upcoming = [...todo]
    .filter((t) => !isOverdue(t.deadline))
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime())
    .slice(0, 6);

  const recentGrades = myTasks
    .filter((t) => t.mySubmissionStatus === "checked" && t.myScore !== null)
    .slice(0, 5);

  const drafts = myTasks.filter((t) => t.mySubmissionStatus === "draft").length;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Мои классы" value={myClasses.length} icon={<GraduationCap className="h-6 w-6" />} />
        <StatCard label="Заданий всего" value={myTasks.length} icon={<BookOpen className="h-6 w-6" />} />
        <StatCard
          label="К выполнению"
          value={todo.length}
          hint={drafts > 0 ? `${drafts} в черновиках` : undefined}
          icon={<ClipboardList className="h-6 w-6" />}
        />
        <StatCard
          label="Срочно"
          value={urgent.length}
          hint={urgent.length > 0 ? "до дедлайна < 24ч" : "всё под контролем"}
          icon={<AlarmClock className="h-6 w-6" />}
          tone={urgent.length > 0 ? "warning" : "success"}
          testId="stat-urgent"
        />
      </div>

      {urgent.length > 0 && (
        <Card className="border-rose-300 dark:border-rose-500/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
              <AlarmClock className="h-5 w-5" />
              Срочные дедлайны
            </CardTitle>
            <CardDescription>До дедлайна осталось меньше 24 часов</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {urgent.slice(0, 5).map((t) => (
                <TaskListItem
                  key={t.id}
                  task={t}
                  showRiskZone
                  rightSlot={<Badge variant="destructive">К сдаче</Badge>}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Задания к выполнению</CardTitle>
              <CardDescription>Не сданные работы и черновики</CardDescription>
            </div>
            <Link href="/tasks">
              <Button variant="outline" size="sm" data-testid="link-all-tasks">
                Все задания
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? (
              <EmptyHint label="Все задания выполнены — отлично!" />
            ) : (
              <div className="space-y-2">
                {upcoming.map((t) => (
                  <TaskListItem
                    key={t.id}
                    task={t}
                    showRiskZone
                    rightSlot={
                      t.mySubmissionStatus === "draft" ? (
                        <Badge variant="secondary">
                          <Clock3 className="mr-1 h-3 w-3" />
                          Черновик
                        </Badge>
                      ) : (
                        <Badge>К сдаче</Badge>
                      )
                    }
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-primary" />
              Последние оценки
            </CardTitle>
            <CardDescription>Ваши недавние результаты</CardDescription>
          </CardHeader>
          <CardContent>
            {recentGrades.length === 0 ? (
              <EmptyHint label="Пока нет оценок" />
            ) : (
              <ul className="space-y-3">
                {recentGrades.map((t) => (
                  <li key={t.id} data-testid={`row-grade-${t.id}`}>
                    <Link
                      href={`/tasks/${t.id}`}
                      className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 transition-colors hover:bg-accent"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{t.title}</div>
                        <div className="text-xs text-muted-foreground">{t.subject}</div>
                      </div>
                      <Badge variant="default" className="ml-2 flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        {t.myScore}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <RecentActivityCard items={recent ?? []} fullWidth />
    </>
  );
}

function RecentActivityCard({ items, fullWidth }: { items: RecentItem[]; fullWidth?: boolean }) {
  return (
    <Card className={fullWidth ? "" : ""}>
      <CardHeader>
        <CardTitle>Активность</CardTitle>
        <CardDescription>Последние события</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyHint label="Пока нет событий" />
        ) : (
          <ul className="space-y-3">
            {items.slice(0, 8).map((it) => (
              <li key={it.id} className="flex flex-col gap-0.5 border-l-2 border-primary/40 pl-3" data-testid={`row-activity-${it.id}`}>
                <div className="text-sm font-medium">{it.title}</div>
                <div className="text-xs text-muted-foreground">{it.subtitle}</div>
                <div className="text-xs text-muted-foreground">{formatRelative(it.timestamp)}</div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyHint({ label }: { label: string }) {
  return <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{label}</div>;
}
