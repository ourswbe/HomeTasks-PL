import { useState } from "react";
import { Link, useRoute, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useGetClass,
  useListClassStudents,
  useListClassTeachers,
  useAddStudentToClass,
  useRemoveStudentFromClass,
  useAssignTeacherToClass,
  useRemoveTeacherFromClass,
  useDeleteClass,
  useListUnassignedStudents,
  useListUsers,
  getGetClassQueryKey,
  getListClassStudentsQueryKey,
  getListClassTeachersQueryKey,
  getListClassesQueryKey,
  getListUnassignedStudentsQueryKey,
  getGetAdminStatsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, GraduationCap, Plus, Trash2, X } from "lucide-react";

async function fetchSubjects(): Promise<string[]> {
  const r = await fetch("/api/subjects");
  if (!r.ok) throw new Error("Не удалось загрузить предметы");
  return r.json();
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default function ClassDetailPage() {
  const [, params] = useRoute("/classes/:classId");
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const classId = Number(params?.classId);
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data: classData } = useGetClass(classId);
  const { data: students } = useListClassStudents(classId);
  const { data: teachers } = useListClassTeachers(classId);

  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [addTeacherOpen, setAddTeacherOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState("");
  const [selectedTeacher, setSelectedTeacher] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");

  const { data: unassigned } = useListUnassignedStudents({
    query: { enabled: addStudentOpen && user?.role === "admin" },
  });
  const { data: allTeachers } = useListUsers(
    { role: "teacher" },
    { query: { enabled: addTeacherOpen && user?.role === "admin" } },
  );
  const { data: subjectList } = useQuery({
    queryKey: ["subjects"],
    queryFn: fetchSubjects,
    enabled: addTeacherOpen && user?.role === "admin",
  });

  const addStudentMutation = useAddStudentToClass();
  const removeStudentMutation = useRemoveStudentFromClass();
  const assignTeacherMutation = useAssignTeacherToClass();
  const removeTeacherMutation = useRemoveTeacherFromClass();
  const deleteMutation = useDeleteClass();

  const cls = classData as
    | { id: number; name: string; gradeLevel: string | null; studentCount: number }
    | undefined;

  const studentRows = (students ?? []) as Array<{
    id: number;
    fullName: string;
    email: string;
  }>;
  const teacherRows = (teachers ?? []) as Array<{
    teacherId: number;
    teacherName: string;
    teacherEmail: string;
    subject: string;
  }>;

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: getGetClassQueryKey(classId) }),
      qc.invalidateQueries({ queryKey: getListClassStudentsQueryKey(classId) }),
      qc.invalidateQueries({ queryKey: getListClassTeachersQueryKey(classId) }),
      qc.invalidateQueries({ queryKey: getListClassesQueryKey() }),
      qc.invalidateQueries({ queryKey: getListUnassignedStudentsQueryKey() }),
      qc.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() }),
    ]);
  };

  if (!cls) {
    return <div className="text-sm text-muted-foreground">Загрузка...</div>;
  }

  const isAdmin = user?.role === "admin";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/classes" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="mr-1 h-4 w-4" />
          Все классы
        </Link>
      </div>
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <GraduationCap className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{cls.name}</h1>
              {cls.gradeLevel && (
                <p className="text-sm text-muted-foreground">Параллель {cls.gradeLevel}</p>
              )}
            </div>
          </div>
        </div>
        {isAdmin && (
          <Button
            variant="outline"
            size="sm"
            data-testid="button-delete-class"
            onClick={async () => {
              if (!confirm(`Удалить класс «${cls.name}»? Все задания будут удалены.`)) return;
              try {
                await deleteMutation.mutateAsync({ classId });
                await refresh();
                setLocation("/classes");
              } catch (err) {
                toast({
                  title: "Не удалось удалить",
                  description: err instanceof Error ? err.message : "",
                  variant: "destructive",
                });
              }
            }}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Удалить класс
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Учителя</CardTitle>
              <CardDescription>{teacherRows.length} прикреплено</CardDescription>
            </div>
            {isAdmin && (
              <Dialog open={addTeacherOpen} onOpenChange={setAddTeacherOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" data-testid="button-add-teacher">
                    <Plus className="mr-2 h-4 w-4" />
                    Добавить
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Прикрепить учителя</DialogTitle>
                    <DialogDescription>Выберите учителя и предмет</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <Select value={selectedTeacher} onValueChange={setSelectedTeacher}>
                      <SelectTrigger data-testid="select-teacher">
                        <SelectValue placeholder="Выберите учителя" />
                      </SelectTrigger>
                      <SelectContent>
                        {((allTeachers ?? []) as Array<{ id: number; fullName: string; subject: string | null }>).map(
                          (t) => (
                            <SelectItem key={t.id} value={String(t.id)}>
                              {t.fullName}
                              {t.subject ? ` · ${t.subject}` : ""}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                    <Select value={selectedSubject} onValueChange={setSelectedSubject}>
                      <SelectTrigger data-testid="select-teacher-subject">
                        <SelectValue placeholder="Выберите предмет" />
                      </SelectTrigger>
                      <SelectContent>
                        {(subjectList ?? []).map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <DialogFooter>
                    <Button
                      onClick={async () => {
                        if (!selectedTeacher || !selectedSubject) return;
                        try {
                          await assignTeacherMutation.mutateAsync({
                            classId,
                            data: { teacherId: Number(selectedTeacher), subject: selectedSubject },
                          });
                          await refresh();
                          setAddTeacherOpen(false);
                          setSelectedTeacher("");
                          setSelectedSubject("");
                        } catch (err) {
                          toast({
                            title: "Не удалось прикрепить",
                            description: err instanceof Error ? err.message : "",
                            variant: "destructive",
                          });
                        }
                      }}
                      data-testid="button-confirm-assign-teacher"
                    >
                      Прикрепить
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </CardHeader>
          <CardContent>
            {teacherRows.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                Учителей пока нет
              </div>
            ) : (
              <ul className="space-y-2">
                {teacherRows.map((t) => (
                  <li
                    key={t.teacherId}
                    className="flex items-center justify-between rounded-lg border border-border bg-card p-3"
                    data-testid={`row-teacher-${t.teacherId}`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="h-9 w-9">
                        <AvatarFallback className="bg-primary/10 text-primary">
                          {initials(t.teacherName)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{t.teacherName}</div>
                        <div className="truncate text-xs text-muted-foreground">{t.teacherEmail}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge>{t.subject}</Badge>
                      {isAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          data-testid={`button-remove-teacher-${t.teacherId}`}
                          onClick={async () => {
                            try {
                              await removeTeacherMutation.mutateAsync({
                                classId,
                                teacherId: t.teacherId,
                              });
                              await refresh();
                            } catch (err) {
                              toast({
                                title: "Не удалось убрать",
                                description: err instanceof Error ? err.message : "",
                                variant: "destructive",
                              });
                            }
                          }}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Ученики</CardTitle>
              <CardDescription>{studentRows.length} в классе</CardDescription>
            </div>
            {isAdmin && (
              <Dialog open={addStudentOpen} onOpenChange={setAddStudentOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" data-testid="button-add-student">
                    <Plus className="mr-2 h-4 w-4" />
                    Добавить
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Добавить ученика</DialogTitle>
                    <DialogDescription>Только ученики без класса</DialogDescription>
                  </DialogHeader>
                  <Select value={selectedStudent} onValueChange={setSelectedStudent}>
                    <SelectTrigger data-testid="select-student">
                      <SelectValue placeholder="Выберите ученика" />
                    </SelectTrigger>
                    <SelectContent>
                      {((unassigned ?? []) as Array<{ id: number; fullName: string; email: string }>).length === 0 ? (
                        <div className="px-3 py-4 text-center text-sm text-muted-foreground">
                          Нет учеников без класса
                        </div>
                      ) : (
                        ((unassigned ?? []) as Array<{ id: number; fullName: string; email: string }>).map((s) => (
                          <SelectItem key={s.id} value={String(s.id)}>
                            {s.fullName} · {s.email}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <DialogFooter>
                    <Button
                      onClick={async () => {
                        if (!selectedStudent) return;
                        try {
                          await addStudentMutation.mutateAsync({
                            classId,
                            data: { studentId: Number(selectedStudent) },
                          });
                          await refresh();
                          setAddStudentOpen(false);
                          setSelectedStudent("");
                        } catch (err) {
                          toast({
                            title: "Не удалось добавить",
                            description: err instanceof Error ? err.message : "",
                            variant: "destructive",
                          });
                        }
                      }}
                      data-testid="button-confirm-add-student"
                    >
                      Добавить
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </CardHeader>
          <CardContent>
            {studentRows.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                Учеников пока нет
              </div>
            ) : (
              <ul className="space-y-2">
                {studentRows.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-card p-3"
                    data-testid={`row-student-${s.id}`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="h-9 w-9">
                        <AvatarFallback className="bg-secondary text-secondary-foreground">
                          {initials(s.fullName)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{s.fullName}</div>
                        <div className="truncate text-xs text-muted-foreground">{s.email}</div>
                      </div>
                    </div>
                    {isAdmin && (
                      <Button
                        variant="ghost"
                        size="icon"
                        data-testid={`button-remove-student-${s.id}`}
                        onClick={async () => {
                          try {
                            await removeStudentMutation.mutateAsync({
                              classId,
                              studentId: s.id,
                            });
                            await refresh();
                          } catch (err) {
                            toast({
                              title: "Не удалось убрать",
                              description: err instanceof Error ? err.message : "",
                              variant: "destructive",
                            });
                          }
                        }}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
