import { Link } from "wouter";
import { useListTasks } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth-context";
import { formatDateTime } from "@/lib/format";
import { BookOpen, ClipboardCheck, Plus } from "lucide-react";

type TaskRow = {
  id: number;
  title: string;
  description: string;
  deadline: string;
  type: string;
  classId: number;
  className: string;
  teacherId: number;
  teacherName: string;
  subject: string;
  submissionCount: number;
  gradedCount: number;
  mySubmissionStatus: string | null;
  myScore: number | null;
};

function statusBadge(t: TaskRow, role: string) {
  if (role === "student") {
    if (t.mySubmissionStatus === "checked")
      return <Badge variant="secondary">Проверено{t.myScore !== null ? `: ${t.myScore}` : ""}</Badge>;
    if (t.mySubmissionStatus === "submitted") return <Badge>Отправлено</Badge>;
    if (new Date(t.deadline).getTime() < Date.now()) return <Badge variant="destructive">Просрочено</Badge>;
    return <Badge>К сдаче</Badge>;
  }
  if (role === "teacher" || role === "admin") {
    return (
      <Badge variant={t.gradedCount === t.submissionCount ? "secondary" : "default"}>
        {t.gradedCount}/{t.submissionCount}
      </Badge>
    );
  }
  return null;
}

export default function TasksPage() {
  const { user } = useAuth();
  const { data, isLoading } = useListTasks();
  const tasks = (data ?? []) as TaskRow[];

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Задания</h1>
          <p className="text-sm text-muted-foreground">
            {user?.role === "teacher" && "Ваши задания"}
            {user?.role === "student" && "Все задания ваших классов"}
            {user?.role === "admin" && "Все задания на платформе"}
          </p>
        </div>
        {user?.role === "teacher" && (
          <Link href="/tasks/new">
            <Button data-testid="button-new-task">
              <Plus className="mr-2 h-4 w-4" />
              Новое задание
            </Button>
          </Link>
        )}
      </div>

      {isLoading ? (
        <div className="text-sm text-muted-foreground">Загрузка...</div>
      ) : tasks.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <div className="font-medium">Заданий пока нет</div>
              <div className="text-sm text-muted-foreground">
                {user?.role === "teacher" ? "Создайте первое задание" : "Они появятся, когда учитель добавит их"}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {tasks.map((t) => (
            <Link key={t.id} href={`/tasks/${t.id}`}>
              <Card className="cursor-pointer transition-shadow hover:shadow-md" data-testid={`card-task-${t.id}`}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <CardTitle className="flex items-center gap-2 text-base">
                        {t.type === "multiple_choice" && (
                          <ClipboardCheck className="h-4 w-4 text-primary" />
                        )}
                        <span className="truncate">{t.title}</span>
                      </CardTitle>
                      <CardDescription className="mt-1">
                        {t.subject} · {t.className} · {t.teacherName}
                      </CardDescription>
                    </div>
                    {user && statusBadge(t, user.role)}
                  </div>
                </CardHeader>
                <CardContent className="pb-4 pt-0">
                  <div className="text-xs text-muted-foreground">
                    Дедлайн: {formatDateTime(t.deadline)}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
