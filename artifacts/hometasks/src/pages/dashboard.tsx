import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  useGetAdminStats,
  useListClasses,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth-context";
import { formatDateTime, formatRelative } from "@/lib/format";
import { GraduationCap, BookOpen, Users, ClipboardList, Plus, ArrowRight } from "lucide-react";
import { useListTasks } from "@workspace/api-client-react";

type RecentItem = {
  id: string;
  kind: string;
  title: string;
  subtitle: string;
  timestamp: string;
};

async function fetchRecent(): Promise<RecentItem[]> {
  const r = await fetch("/api/my/recent-activity");
  if (!r.ok) throw new Error("Не удалось загрузить активность");
  return r.json();
}

function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
          <div className="mt-0.5 text-2xl font-bold text-foreground">{value}</div>
          {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
        </div>
      </CardContent>
    </Card>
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
        <StatCard label="Действия" value="" icon={<ClipboardList className="h-6 w-6" />} />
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

  const myClasses = (classes ?? []) as Array<{
    id: number;
    name: string;
    studentCount: number;
  }>;
  const myTasks = (tasks ?? []) as Array<{
    id: number;
    title: string;
    deadline: string;
    className: string;
    submissionCount: number;
    gradedCount: number;
  }>;
  const ungraded = myTasks.reduce((n, t) => n + (t.submissionCount - t.gradedCount), 0);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Мои классы" value={myClasses.length} icon={<GraduationCap className="h-6 w-6" />} />
        <StatCard label="Задания" value={myTasks.length} icon={<BookOpen className="h-6 w-6" />} />
        <StatCard label="Ждут проверки" value={ungraded} icon={<ClipboardList className="h-6 w-6" />} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Мои задания</CardTitle>
              <CardDescription>Последние созданные задания</CardDescription>
            </div>
            <Link href="/tasks/new">
              <Button size="sm" data-testid="button-new-task">
                <Plus className="mr-2 h-4 w-4" />
                Новое задание
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {myTasks.length === 0 ? (
              <EmptyHint label="Нет заданий" />
            ) : (
              <div className="space-y-2">
                {myTasks.slice(0, 5).map((t) => (
                  <Link
                    key={t.id}
                    href={`/tasks/${t.id}`}
                    className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:bg-accent"
                    data-testid={`row-task-${t.id}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{t.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {t.className} · до {formatDateTime(t.deadline)}
                      </div>
                    </div>
                    <Badge variant={t.submissionCount === t.gradedCount ? "secondary" : "default"}>
                      {t.gradedCount}/{t.submissionCount}
                    </Badge>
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

function StudentDashboard() {
  const { data: classes } = useListClasses();
  const { data: tasks } = useListTasks();
  const { data: recent } = useQuery({ queryKey: ["recent"], queryFn: fetchRecent });

  const myClasses = (classes ?? []) as Array<{ id: number; name: string }>;
  const myTasks = (tasks ?? []) as Array<{
    id: number;
    title: string;
    deadline: string;
    className: string;
    subject: string;
    mySubmissionStatus: string | null;
    myScore: number | null;
  }>;
  const pending = myTasks.filter((t) => t.mySubmissionStatus === "not_submitted");

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Мои классы" value={myClasses.length} icon={<GraduationCap className="h-6 w-6" />} />
        <StatCard label="Заданий всего" value={myTasks.length} icon={<BookOpen className="h-6 w-6" />} />
        <StatCard label="Не сдано" value={pending.length} icon={<ClipboardList className="h-6 w-6" />} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Активные задания</CardTitle>
              <CardDescription>Не сданные работы</CardDescription>
            </div>
            <Link href="/tasks">
              <Button variant="outline" size="sm" data-testid="link-all-tasks">
                Все задания
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {pending.length === 0 ? (
              <EmptyHint label="Все задания выполнены" />
            ) : (
              <div className="space-y-2">
                {pending.slice(0, 6).map((t) => (
                  <Link
                    key={t.id}
                    href={`/tasks/${t.id}`}
                    className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:bg-accent"
                    data-testid={`row-task-${t.id}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{t.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {t.subject} · {t.className} · до {formatDateTime(t.deadline)}
                      </div>
                    </div>
                    <Badge>К сдаче</Badge>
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

function RecentActivityCard({ items }: { items: RecentItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Активность</CardTitle>
        <CardDescription>Последние события</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyHint label="Пока нет событий" />
        ) : (
          <ul className="space-y-3">
            {items.map((it) => (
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
