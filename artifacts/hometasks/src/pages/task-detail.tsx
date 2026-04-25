import { useEffect, useState } from "react";
import { Link, useRoute, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useGetTask,
  useSubmitTask,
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
import {
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  Trash2,
  Save,
  AlarmClock,
  Send,
  Check,
  X,
  Hourglass,
} from "lucide-react";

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

type ExtensionRequest = {
  id: number;
  taskId: number;
  studentId: number;
  studentName: string | null;
  reason: string;
  requestedDeadline: string;
  status: string;
  decidedAt: string | null;
  createdAt: string;
};

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
}

function timeLeftLabel(iso: string): { label: string; danger: boolean; overdue: boolean } {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms < 0) return { label: "Просрочено", danger: true, overdue: true };
  const h = Math.floor(ms / (1000 * 60 * 60));
  const danger = h < 24;
  if (h < 1) {
    const m = Math.floor(ms / (1000 * 60));
    return { label: `Осталось ${m} мин`, danger: true, overdue: false };
  }
  if (h < 24) return { label: `Осталось ${h} ч`, danger, overdue: false };
  const d = Math.floor(h / 24);
  return { label: `Осталось ${d} дн`, danger: false, overdue: false };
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
  const tl = task ? timeLeftLabel(task.deadline) : null;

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

      <Card className={tl?.danger && !isOverdue ? "border-rose-300 dark:border-rose-500/40" : undefined}>
        <CardHeader>
          <CardTitle>Описание</CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-2">
            <span>Дедлайн: {formatDateTime(task.deadline)}</span>
            {tl && (
              <Badge variant={tl.overdue ? "destructive" : tl.danger ? "destructive" : "secondary"}>
                {tl.danger && !tl.overdue && <AlarmClock className="mr-1 h-3 w-3" />}
                {tl.label}
              </Badge>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground" data-testid="text-task-description">
            {task.description}
          </p>
        </CardContent>
      </Card>

      {user?.role === "student" && <StudentSection task={task} isOverdue={isOverdue} />}
      {user?.role === "student" && <StudentExtensionSection task={task} isOverdue={isOverdue} />}
      {user?.role === "teacher" && task.teacherId === user.id && <TeacherExtensionSection task={task} />}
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
  const [savingDraft, setSavingDraft] = useState(false);
  const submit = useSubmitTask();
  const sub = task.mySubmission;
  const isDraft = sub?.status === "draft";
  const isChecked = sub?.status === "checked";
  const isSubmittedOnly = sub?.status === "submitted";
  const locked = isChecked || isSubmittedOnly || isOverdue;

  useEffect(() => {
    setTextAnswer(task.mySubmission?.textAnswer ?? "");
    const m: Record<string, string> = {};
    task.mySubmission?.choiceAnswers?.forEach((c) => (m[c.questionId] = c.optionId));
    setChoices(m);
  }, [task.id, task.mySubmission]);

  async function saveDraft() {
    if (locked) return;
    setSavingDraft(true);
    try {
      const body: { textAnswer?: string | null; choiceAnswers?: ChoiceAnswer[] | null } =
        task.type === "text"
          ? { textAnswer: textAnswer || null }
          : {
              choiceAnswers: Object.entries(choices).map(([questionId, optionId]) => ({
                questionId,
                optionId,
              })),
            };
      const r = await fetch(`/api/tasks/${task.id}/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error || "Не удалось сохранить");
      }
      await qc.invalidateQueries({ queryKey: getGetTaskQueryKey(task.id) });
      await qc.invalidateQueries({ queryKey: getListTasksQueryKey() });
      toast({ title: "Черновик сохранён" });
    } catch (err) {
      toast({
        title: "Не удалось сохранить",
        description: err instanceof Error ? err.message : "",
        variant: "destructive",
      });
    } finally {
      setSavingDraft(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Ваш ответ
          {isDraft && (
            <Badge variant="secondary">
              <Hourglass className="mr-1 h-3 w-3" />
              Черновик
            </Badge>
          )}
        </CardTitle>
        {sub && (
          <CardDescription>
            {isDraft ? "Сохранено" : "Отправлено"} {formatDateTime(sub.submittedAt)}
            {isChecked && (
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
                    const correct = isChecked && q.correctOptionId === o.id;
                    const wrongPicked = isChecked && isSelected && q.correctOptionId !== o.id;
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
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
            <div className="mb-1 font-medium text-primary">Комментарий учителя</div>
            <p className="whitespace-pre-wrap text-foreground">{sub.feedback}</p>
          </div>
        )}
        {!locked && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={savingDraft}
              data-testid="button-save-draft"
              onClick={saveDraft}
            >
              <Save className="mr-2 h-4 w-4" />
              {savingDraft ? "Сохраняем..." : "Сохранить черновик"}
            </Button>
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
              <Send className="mr-2 h-4 w-4" />
              {submit.isPending ? "Отправка..." : "Отправить"}
            </Button>
          </div>
        )}
        {isSubmittedOnly && (
          <div className="rounded-md bg-secondary p-3 text-sm text-secondary-foreground">
            Работа отправлена и ждёт проверки
          </div>
        )}
        {isOverdue && !sub && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            Срок сдачи истёк. Можно попросить у учителя продление ниже.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function StudentExtensionSection({ task, isOverdue }: { task: Task; isOverdue: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [requestedDate, setRequestedDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const sub = task.mySubmission;
  const finished = sub?.status === "checked";

  const { data } = useQuery<ExtensionRequest[]>({
    queryKey: ["extensions", task.id],
    queryFn: async () => {
      const r = await fetch(`/api/tasks/${task.id}/extension-requests`);
      if (!r.ok) return [];
      return r.json();
    },
  });
  const requests = data ?? [];
  const pending = requests.find((r) => r.status === "pending");

  if (finished) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlarmClock className="h-5 w-5 text-primary" />
          Попросить продление
        </CardTitle>
        <CardDescription>
          Если не успеваете — отправьте запрос учителю. Он может одобрить или отказать.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {requests.length > 0 && (
          <ul className="space-y-2">
            {requests.map((r) => (
              <li
                key={r.id}
                className="rounded-md border border-border bg-card p-3 text-sm"
                data-testid={`row-my-extension-${r.id}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-muted-foreground">
                    Запрошено до {formatDateTime(r.requestedDeadline)}
                  </div>
                  <Badge
                    variant={
                      r.status === "approved"
                        ? "default"
                        : r.status === "denied"
                          ? "destructive"
                          : "secondary"
                    }
                  >
                    {r.status === "approved"
                      ? "Одобрено"
                      : r.status === "denied"
                        ? "Отказано"
                        : "На рассмотрении"}
                  </Badge>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm">{r.reason}</p>
              </li>
            ))}
          </ul>
        )}
        {!pending && (sub?.status !== "submitted") && (
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="ext-reason">Причина</Label>
              <Textarea
                id="ext-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Например: заболел, нужна ещё пара дней"
                data-testid="input-extension-reason"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ext-date">Желаемый дедлайн</Label>
              <Input
                id="ext-date"
                type="datetime-local"
                value={requestedDate}
                onChange={(e) => setRequestedDate(e.target.value)}
                data-testid="input-extension-date"
              />
              <p className="text-xs text-muted-foreground">
                Должно быть позже текущего дедлайна {formatDateTime(task.deadline)}
                {isOverdue ? " (уже просрочен)" : ""}
              </p>
            </div>
            <Button
              disabled={submitting}
              data-testid="button-request-extension"
              onClick={async () => {
                if (!reason.trim()) {
                  toast({ title: "Опишите причину", variant: "destructive" });
                  return;
                }
                if (!requestedDate) {
                  toast({ title: "Укажите желаемую дату", variant: "destructive" });
                  return;
                }
                setSubmitting(true);
                try {
                  const r = await fetch(`/api/tasks/${task.id}/extension-requests`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      reason,
                      requestedDeadline: new Date(requestedDate).toISOString(),
                    }),
                  });
                  if (!r.ok) {
                    const j = await r.json().catch(() => ({}));
                    throw new Error(j.error || "Не удалось отправить");
                  }
                  setReason("");
                  setRequestedDate("");
                  await qc.invalidateQueries({ queryKey: ["extensions", task.id] });
                  toast({ title: "Запрос отправлен учителю" });
                } catch (err) {
                  toast({
                    title: "Ошибка",
                    description: err instanceof Error ? err.message : "",
                    variant: "destructive",
                  });
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {submitting ? "Отправляем..." : "Отправить запрос"}
            </Button>
          </div>
        )}
        {pending && (
          <div className="rounded-md bg-secondary p-3 text-sm text-secondary-foreground">
            Запрос отправлен и ждёт ответа учителя.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TeacherExtensionSection({ task }: { task: Task }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [busyId, setBusyId] = useState<number | null>(null);
  const { data } = useQuery<ExtensionRequest[]>({
    queryKey: ["extensions", task.id],
    queryFn: async () => {
      const r = await fetch(`/api/tasks/${task.id}/extension-requests`);
      if (!r.ok) return [];
      return r.json();
    },
  });
  const requests = data ?? [];
  if (requests.length === 0) return null;

  async function decide(id: number, approve: boolean) {
    setBusyId(id);
    try {
      const r = await fetch(`/api/extension-requests/${id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approve }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error || "Не удалось");
      }
      await qc.invalidateQueries({ queryKey: ["extensions", task.id] });
      await qc.invalidateQueries({ queryKey: getGetTaskQueryKey(task.id) });
      await qc.invalidateQueries({ queryKey: getListTasksQueryKey() });
      await qc.invalidateQueries({ queryKey: ["extension-requests"] });
      toast({ title: approve ? "Дедлайн продлён" : "Запрос отклонён" });
    } catch (err) {
      toast({
        title: "Ошибка",
        description: err instanceof Error ? err.message : "",
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlarmClock className="h-5 w-5 text-primary" />
          Запросы на продление
        </CardTitle>
        <CardDescription>{requests.filter((r) => r.status === "pending").length} ожидают вашего решения</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {requests.map((r) => (
            <li
              key={r.id}
              className="space-y-2 rounded-lg border border-border bg-card p-3"
              data-testid={`row-extension-${r.id}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <div className="font-medium">{r.studentName ?? "Ученик"}</div>
                  <div className="text-xs text-muted-foreground">
                    Просит до {formatDateTime(r.requestedDeadline)}
                  </div>
                </div>
                <Badge
                  variant={
                    r.status === "approved"
                      ? "default"
                      : r.status === "denied"
                        ? "destructive"
                        : "secondary"
                  }
                >
                  {r.status === "approved"
                    ? "Одобрено"
                    : r.status === "denied"
                      ? "Отказано"
                      : "Новый"}
                </Badge>
              </div>
              <p className="whitespace-pre-wrap text-sm text-foreground">{r.reason}</p>
              {r.status === "pending" && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={busyId === r.id}
                    onClick={() => decide(r.id, true)}
                    data-testid={`button-approve-${r.id}`}
                  >
                    <Check className="mr-1 h-4 w-4" />
                    Одобрить
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === r.id}
                    onClick={() => decide(r.id, false)}
                    data-testid={`button-deny-${r.id}`}
                  >
                    <X className="mr-1 h-4 w-4" />
                    Отказать
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function TeacherSubmissions({ task, readOnly }: { task: Task; readOnly?: boolean }) {
  const { data } = useListTaskSubmissions(task.id);
  const subs = ((data ?? []) as Submission[]).filter((s) => s.status !== "draft");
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
              placeholder="Что исправить или похвалить"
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
