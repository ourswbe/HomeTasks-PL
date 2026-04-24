import { useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import {
  useListClasses,
  useCreateTask,
  getListTasksQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { Link } from "wouter";

type TestQuestion = {
  id: string;
  prompt: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
};

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function emptyQuestion(): TestQuestion {
  const o1 = { id: uid(), text: "" };
  const o2 = { id: uid(), text: "" };
  return {
    id: uid(),
    prompt: "",
    options: [o1, o2, { id: uid(), text: "" }, { id: uid(), text: "" }],
    correctOptionId: o1.id,
  };
}

export default function TaskNewPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: classes } = useListClasses();
  const myClasses = ((classes ?? []) as Array<{
    id: number;
    name: string;
    teachers: { teacherId: number; subject: string }[];
  }>).filter((c) => c.teachers.some((t) => t.teacherId === user?.id));

  const [classId, setClassId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [type, setType] = useState<"text" | "multiple_choice">("text");
  const [questions, setQuestions] = useState<TestQuestion[]>([emptyQuestion()]);

  const createMutation = useCreateTask();

  const selectedClass = myClasses.find((c) => String(c.id) === classId);
  const subjectForClass = selectedClass?.teachers.find((t) => t.teacherId === user?.id)?.subject ?? null;

  if (user?.role !== "teacher") {
    return (
      <div className="text-sm text-muted-foreground">Только учителя могут создавать задания.</div>
    );
  }

  return (
    <div className="space-y-6">
      <Link href="/tasks" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 h-4 w-4" />
        К заданиям
      </Link>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Новое задание</h1>
        <p className="text-sm text-muted-foreground">Заполните форму, чтобы выдать задание классу</p>
      </div>

      <form
        className="space-y-6"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!classId) {
            toast({ title: "Выберите класс", variant: "destructive" });
            return;
          }
          if (!subjectForClass) {
            toast({ title: "У вас нет предмета в этом классе", variant: "destructive" });
            return;
          }
          if (type === "multiple_choice") {
            for (const q of questions) {
              if (!q.prompt.trim()) {
                toast({ title: "Заполните формулировки всех вопросов", variant: "destructive" });
                return;
              }
              if (q.options.filter((o) => o.text.trim()).length < 2) {
                toast({ title: "Каждый вопрос должен иметь минимум 2 варианта", variant: "destructive" });
                return;
              }
              if (!q.options.find((o) => o.id === q.correctOptionId && o.text.trim())) {
                toast({ title: "Выберите правильный ответ для каждого вопроса", variant: "destructive" });
                return;
              }
            }
          }
          try {
            const cleanedQuestions = type === "multiple_choice"
              ? questions.map((q) => ({
                  id: q.id,
                  prompt: q.prompt,
                  options: q.options.filter((o) => o.text.trim()),
                  correctOptionId: q.correctOptionId,
                }))
              : undefined;
            await createMutation.mutateAsync({
              data: {
                title,
                description,
                deadline: new Date(deadline).toISOString(),
                type,
                classId: Number(classId),
                subject: subjectForClass,
                questions: cleanedQuestions,
              },
            });
            await qc.invalidateQueries({ queryKey: getListTasksQueryKey() });
            setLocation("/tasks");
          } catch (err) {
            toast({
              title: "Не удалось создать",
              description: err instanceof Error ? err.message : "",
              variant: "destructive",
            });
          }
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle>Основное</CardTitle>
            <CardDescription>Класс, название, описание и срок сдачи</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Класс</Label>
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger data-testid="select-task-class">
                  <SelectValue placeholder="Выберите класс" />
                </SelectTrigger>
                <SelectContent>
                  {myClasses.length === 0 ? (
                    <div className="px-3 py-4 text-center text-sm text-muted-foreground">
                      Вы не прикреплены к классам
                    </div>
                  ) : (
                    myClasses.map((c) => {
                      const subj = c.teachers.find((t) => t.teacherId === user.id)?.subject;
                      return (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.name} {subj ? `· ${subj}` : ""}
                        </SelectItem>
                      );
                    })
                  )}
                </SelectContent>
              </Select>
              {subjectForClass && (
                <div className="pt-1">
                  <Badge variant="secondary">Предмет: {subjectForClass}</Badge>
                </div>
              )}
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="title">Название</Label>
              <Input
                id="title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                data-testid="input-task-title"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="description">Описание</Label>
              <Textarea
                id="description"
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                data-testid="input-task-description"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="deadline">Дедлайн</Label>
              <Input
                id="deadline"
                type="datetime-local"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                data-testid="input-task-deadline"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Тип задания</CardTitle>
            <CardDescription>Текстовый ответ или тест с вариантами</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={type} onValueChange={(v) => setType(v as typeof type)}>
              <TabsList>
                <TabsTrigger value="text" data-testid="tab-type-text">Текстовый ответ</TabsTrigger>
                <TabsTrigger value="multiple_choice" data-testid="tab-type-test">Тест</TabsTrigger>
              </TabsList>
              <TabsContent value="text" className="pt-4">
                <p className="text-sm text-muted-foreground">
                  Ученики прикрепят свой ответ текстом. Вы поставите оценку вручную.
                </p>
              </TabsContent>
              <TabsContent value="multiple_choice" className="space-y-4 pt-4">
                <p className="text-sm text-muted-foreground">
                  Тест проверяется автоматически: 1 балл за каждый правильный ответ.
                </p>
                {questions.map((q, qi) => (
                  <div key={q.id} className="space-y-3 rounded-lg border border-border bg-card p-4" data-testid={`block-question-${qi}`}>
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-medium">Вопрос {qi + 1}</div>
                      {questions.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          data-testid={`button-remove-question-${qi}`}
                          onClick={() => setQuestions(questions.filter((_, i) => i !== qi))}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                    <Input
                      placeholder="Формулировка вопроса"
                      value={q.prompt}
                      onChange={(e) => {
                        const next = [...questions];
                        next[qi] = { ...q, prompt: e.target.value };
                        setQuestions(next);
                      }}
                      data-testid={`input-question-prompt-${qi}`}
                    />
                    <div className="space-y-2">
                      {q.options.map((o, oi) => (
                        <div key={o.id} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correct-${q.id}`}
                            checked={q.correctOptionId === o.id}
                            onChange={() => {
                              const next = [...questions];
                              next[qi] = { ...q, correctOptionId: o.id };
                              setQuestions(next);
                            }}
                            className="h-4 w-4 accent-[hsl(var(--primary))]"
                            data-testid={`radio-correct-${qi}-${oi}`}
                          />
                          <Input
                            placeholder={`Вариант ${oi + 1}`}
                            value={o.text}
                            onChange={(e) => {
                              const next = [...questions];
                              const opts = [...q.options];
                              opts[oi] = { ...o, text: e.target.value };
                              next[qi] = { ...q, options: opts };
                              setQuestions(next);
                            }}
                            data-testid={`input-option-${qi}-${oi}`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="button-add-question"
                  onClick={() => setQuestions([...questions, emptyQuestion()])}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Добавить вопрос
                </Button>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setLocation("/tasks")}>
            Отмена
          </Button>
          <Button type="submit" disabled={createMutation.isPending} data-testid="button-create-task">
            {createMutation.isPending ? "Создание..." : "Создать задание"}
          </Button>
        </div>
      </form>
    </div>
  );
}
