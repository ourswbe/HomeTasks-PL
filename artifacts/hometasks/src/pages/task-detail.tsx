import { useEffect, useState } from "react";
import { Link, useRoute, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetTask,
  useSubmitTask,
  useDeleteTask,
  useListTaskSubmissions,
  useGradeSubmission,
  getGetTaskQueryKey,
  getListTaskSubmissionsQueryKey,
  getListTasksQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { formatDateTime } from "@/lib/format";
import { ArrowLeft, BookOpen, ClipboardCheck, Trash2 } from "lucide-react";

type TestQuestion = {
  id: string;
  prompt: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
};

type ChoiceAnswer = { questionId: string; optionId: string };

type Task = {
  id: number;
  title: string;
  description: string;
  deadline: string;
  type: "text" | "multiple_choice";
  classId: number;
  className: string;
  teacherId: number;
  teacherName: string;
  subject: string;
  questions: TestQuestion[] | null;
  mySubmission: {
    id: number;
    textAnswer: string | null;
    choiceAnswers: ChoiceAnswer[] | null;
    score: number | null;
    maxScore: number | null;
    feedback: string | null;
    status: string;
    submittedAt: string;
    gradedAt: string | null;
  } | null;
};

type Submission = {
  id: number;
  studentId: number;
  studentName: string;
  studentEmail: string;
  textAnswer: string | null;
  choiceAnswers: ChoiceAnswer[] | null;
  score: number | null;
  maxScore: number | null;
  feedback: string | null;
  status: string;
  submittedAt: string;
  gradedAt: string | null;
};

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
}

export default function TaskDetailPage() {
  const [, params] = useRoute("/tasks/:taskId");
  const [, setLocation] = useLocation();
  const taskId = Number(params?.taskId);
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data } = useGetTask(taskId);
  const task = data as Task | undefined;
  const isOverdue = task ? new Date(task.deadline).getTime() < Date.now() : false;

  if (!task) {
    return <div className="text-sm text-muted-foreground">Загрузка...</div>;
  }

  return (
    <div className="space-y-6">
      <Link href="/tasks" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 h-4 w-4" />
        К заданиям
      </Link>
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {task.type === "multiple_choice" ? <ClipboardCheck className="h-6 w-6" /> : <BookOpen className="h-6 w-6" />}
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight" data-testid="text-task-title">{task.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{task.subject}</span>
              <span>·</span>
              <span>{task.className}</span>
              <span>·</span>
              <span>{task.teacherName}</span>
            </div>
          </div>
        </div>
        {user?.role === "teacher" && task.teacherId === user.id && (
          <Button
            variant="outline"
            size="sm"
            data-testid="button-delete-task"
            onClick={async () => {
              if (!confirm(`Удалить задание «${task.title}»?`)) return;
              await deleteTaskWrapper(taskId, qc, toast, setLocation);
            }}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Удалить
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Описание</CardTitle>
          <CardDescription>
            Дедлайн: {formatDateTime(task.deadline)}
            {isOverdue && <Badge className="ml-2" variant="destructive">Просрочено</Badge>}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground" data-testid="text-task-description">
            {task.description}
          </p>
        </CardContent>
      </Card>

      {user?.role === "student" && <StudentSection task={task} isOverdue={isOverdue} />}
      {(user?.role === "teacher" && task.teacherId === user.id) && <TeacherSubmissions task={task} />}
      {(user?.role === "admin") && <TeacherSubmissions task={task} readOnly />}
    </div>
  );
}

async function deleteTaskWrapper(
  taskId: number,
  qc: ReturnType<typeof useQueryClient>,
  toast: ReturnType<typeof useToast>["toast"],
  setLocation: (path: string) => void,
) {
  try {
    const r = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
    if (!r.ok) throw new Error("Не удалось удалить");
    await qc.invalidateQueries({ queryKey: getListTasksQueryKey() });
    setLocation("/tasks");
  } catch (err) {
    toast({
      title: "Ошибка",
      description: err instanceof Error ? err.message : "",
      variant: "destructive",
    });
  }
}

function StudentSection({ task, isOverdue }: { task: Task; isOverdue: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [textAnswer, setTextAnswer] = useState(task.mySubmission?.textAnswer ?? "");
  const [choices, setChoices] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    task.mySubmission?.choiceAnswers?.forEach((c) => (m[c.questionId] = c.optionId));
    return m;
  });
  const submit = useSubmitTask();
  const sub = task.mySubmission;
  const locked = !!sub || isOverdue;

  useEffect(() => {
    setTextAnswer(task.mySubmission?.textAnswer ?? "");
    const m: Record<string, string> = {};
    task.mySubmission?.choiceAnswers?.forEach((c) => (m[c.questionId] = c.optionId));
    setChoices(m);
  }, [task.id, task.mySubmission]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ваш ответ</CardTitle>
        {sub && (
          <CardDescription>
            Отправлено {formatDateTime(sub.submittedAt)}
            {sub.status === "checked" && (
              <>
                {" · "}
                <span className="font-medium text-foreground">
                  Балл: {sub.score ?? 0}
                  {sub.maxScore !== null ? ` из ${sub.maxScore}` : ""}
                </span>
              </>
            )}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {task.type === "text" ? (
          <Textarea
            rows={6}
            disabled={locked}
            value={textAnswer}
            onChange={(e) => setTextAnswer(e.target.value)}
            placeholder="Введите ваш ответ..."
            data-testid="input-text-answer"
          />
        ) : (
          <div className="space-y-4">
            {(task.questions ?? []).map((q, qi) => (
              <div key={q.id} className="space-y-2 rounded-lg border border-border bg-card p-4">
                <div className="font-medium">
                  {qi + 1}. {q.prompt}
                </div>
                <div className="space-y-1">
                  {q.options.map((o) => {
                    const isSelected = choices[q.id] === o.id;
                    const correct = sub?.status === "checked" && q.correctOptionId === o.id;
                    const wrongPicked = sub?.status === "checked" && isSelected && q.correctOptionId !== o.id;
                    return (
                      <label
                        key={o.id}
                        className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors ${
                          correct
                            ? "border-primary/40 bg-primary/10"
                            : wrongPicked
                              ? "border-destructive/40 bg-destructive/10"
                              : isSelected
                                ? "border-primary bg-primary/5"
                                : "border-border hover:bg-accent"
                        } ${locked ? "cursor-default" : ""}`}
                        data-testid={`option-${qi}-${o.id}`}
                      >
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          disabled={locked}
                          checked={isSelected}
                          onChange={() => setChoices({ ...choices, [q.id]: o.id })}
                          className="h-4 w-4 accent-[hsl(var(--primary))]"
                        />
                        <span>{o.text}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
        {sub?.feedback && (
          <div className="rounded-lg border border-border bg-secondary p-3 text-sm">
            <div className="mb-1 font-medium">Комментарий учителя</div>
            <p className="whitespace-pre-wrap text-secondary-foreground">{sub.feedback}</p>
          </div>
        )}
        {!locked && (
          <Button
            disabled={submit.isPending}
            data-testid="button-submit-task"
            onClick={async () => {
              try {
                if (task.type === "text") {
                  if (!textAnswer.trim()) {
                    toast({ title: "Введите ответ", variant: "destructive" });
                    return;
                  }
                  await submit.mutateAsync({
                    taskId: task.id,
                    data: { textAnswer },
                  });
                } else {
                  const choiceAnswers = Object.entries(choices).map(([questionId, optionId]) => ({
                    questionId,
                    optionId,
                  }));
                  if (choiceAnswers.length !== (task.questions ?? []).length) {
                    toast({ title: "Ответьте на все вопросы", variant: "destructive" });
                    return;
                  }
                  await submit.mutateAsync({
                    taskId: task.id,
                    data: { choiceAnswers },
                  });
                }
                await qc.invalidateQueries({ queryKey: getGetTaskQueryKey(task.id) });
                await qc.invalidateQueries({ queryKey: getListTasksQueryKey() });
                toast({ title: "Работа отправлена" });
              } catch (err) {
                toast({
                  title: "Не удалось отправить",
                  description: err instanceof Error ? err.message : "",
                  variant: "destructive",
                });
              }
            }}
          >
            {submit.isPending ? "Отправка..." : "Отправить"}
          </Button>
        )}
        {sub && sub.status === "submitted" && (
          <div className="rounded-md bg-secondary p-3 text-sm text-secondary-foreground">
            Работа на проверке
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TeacherSubmissions({ task, readOnly }: { task: Task; readOnly?: boolean }) {
  const { data } = useListTaskSubmissions(task.id);
  const subs = (data ?? []) as Submission[];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Работы</CardTitle>
        <CardDescription>{subs.length} получено</CardDescription>
      </CardHeader>
      <CardContent>
        {subs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            Пока нет работ
          </div>
        ) : (
          <ul className="space-y-3">
            {subs.map((s) => (
              <SubmissionRow key={s.id} task={task} sub={s} readOnly={readOnly} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function SubmissionRow({ task, sub, readOnly }: { task: Task; sub: Submission; readOnly?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [score, setScore] = useState<string>(sub.score !== null ? String(sub.score) : "");
  const [feedback, setFeedback] = useState<string>(sub.feedback ?? "");
  const grade = useGradeSubmission();

  return (
    <li className="space-y-3 rounded-lg border border-border bg-card p-4" data-testid={`submission-${sub.id}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar className="h-9 w-9">
            <AvatarFallback className="bg-primary/10 text-primary">{initials(sub.studentName)}</AvatarFallback>
          </Avatar>
          <div>
            <div className="text-sm font-medium">{sub.studentName}</div>
            <div className="text-xs text-muted-foreground">Отправлено {formatDateTime(sub.submittedAt)}</div>
          </div>
        </div>
        <Badge variant={sub.status === "checked" ? "secondary" : "default"}>
          {sub.status === "checked"
            ? `${sub.score ?? 0}${sub.maxScore !== null ? `/${sub.maxScore}` : ""}`
            : "На проверке"}
        </Badge>
      </div>
      {task.type === "text" ? (
        <p className="whitespace-pre-wrap rounded-md bg-secondary p-3 text-sm text-secondary-foreground">
          {sub.textAnswer}
        </p>
      ) : (
        <div className="space-y-1 text-sm">
          {(task.questions ?? []).map((q, qi) => {
            const ans = sub.choiceAnswers?.find((a) => a.questionId === q.id);
            const opt = q.options.find((o) => o.id === ans?.optionId);
            const correct = ans?.optionId === q.correctOptionId;
            return (
              <div key={q.id} className="rounded-md border border-border p-2 text-xs">
                <div className="font-medium">{qi + 1}. {q.prompt}</div>
                <div className={correct ? "text-primary" : "text-destructive"}>
                  Ответ: {opt?.text ?? "—"} {correct ? "✓" : "✗"}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {!readOnly && task.type === "text" && (
        <div className="grid gap-2 sm:grid-cols-[120px_1fr_auto] sm:items-end">
          <div className="space-y-1">
            <Label htmlFor={`score-${sub.id}`}>Оценка</Label>
            <Input
              id={`score-${sub.id}`}
              type="number"
              step="0.1"
              value={score}
              onChange={(e) => setScore(e.target.value)}
              data-testid={`input-score-${sub.id}`}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`fb-${sub.id}`}>Комментарий</Label>
            <Input
              id={`fb-${sub.id}`}
              placeholder="Необязательно"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              data-testid={`input-feedback-${sub.id}`}
            />
          </div>
          <Button
            disabled={grade.isPending}
            data-testid={`button-grade-${sub.id}`}
            onClick={async () => {
              const n = Number(score);
              if (!Number.isFinite(n)) {
                toast({ title: "Введите число", variant: "destructive" });
                return;
              }
              try {
                await grade.mutateAsync({
                  submissionId: sub.id,
                  data: { score: n, feedback: feedback || undefined },
                });
                await qc.invalidateQueries({ queryKey: getListTaskSubmissionsQueryKey(task.id) });
                await qc.invalidateQueries({ queryKey: getListTasksQueryKey() });
                toast({ title: "Оценка сохранена" });
              } catch (err) {
                toast({
                  title: "Не удалось сохранить",
                  description: err instanceof Error ? err.message : "",
                  variant: "destructive",
                });
              }
            }}
          >
            {sub.status === "checked" ? "Изменить" : "Поставить"}
          </Button>
        </div>
      )}
    </li>
  );
}
