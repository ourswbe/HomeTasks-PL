import { useState } from "react";
import { Link } from "wouter";
import {
  useListClasses,
  useCreateClass,
  getListClassesQueryKey,
  getGetAdminStatsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { GraduationCap, Plus, Users } from "lucide-react";

type ClassRow = {
  id: number;
  name: string;
  gradeLevel: string | null;
  studentCount: number;
  teachers: { teacherId: number; teacherName: string; subject: string }[];
};

export default function ClassesPage() {
  const { user } = useAuth();
  const { data, isLoading } = useListClasses();
  const classes = (data ?? []) as ClassRow[];
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("");
  const qc = useQueryClient();
  const { toast } = useToast();
  const createMutation = useCreateClass();

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Классы</h1>
          <p className="text-sm text-muted-foreground">
            {user?.role === "admin"
              ? "Управляйте классами, учениками и учителями"
              : "Список ваших классов"}
          </p>
        </div>
        {user?.role === "admin" && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-new-class">
                <Plus className="mr-2 h-4 w-4" />
                Новый класс
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Создать класс</DialogTitle>
                <DialogDescription>Например: 5А, 7Б, 11В</DialogDescription>
              </DialogHeader>
              <form
                className="space-y-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await createMutation.mutateAsync({
                      data: { name, gradeLevel: grade || undefined },
                    });
                    await qc.invalidateQueries({ queryKey: getListClassesQueryKey() });
                    await qc.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
                    setOpen(false);
                    setName("");
                    setGrade("");
                  } catch (err) {
                    toast({
                      title: "Не удалось создать",
                      description: err instanceof Error ? err.message : "",
                      variant: "destructive",
                    });
                  }
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="class-name">Название</Label>
                  <Input
                    id="class-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    data-testid="input-class-name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="class-grade">Параллель (необязательно)</Label>
                  <Input
                    id="class-grade"
                    placeholder="5, 9, 11..."
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    data-testid="input-class-grade"
                  />
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={createMutation.isPending} data-testid="button-create-class">
                    {createMutation.isPending ? "Создание..." : "Создать"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {isLoading ? (
        <div className="text-sm text-muted-foreground">Загрузка...</div>
      ) : classes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <div className="font-medium">Классов пока нет</div>
              <div className="text-sm text-muted-foreground">
                {user?.role === "admin" ? "Создайте первый класс" : "Дождитесь, когда администратор добавит вас"}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {classes.map((c) => (
            <Link key={c.id} href={`/classes/${c.id}`}>
              <Card className="cursor-pointer transition-shadow hover:shadow-md" data-testid={`card-class-${c.id}`}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <GraduationCap className="h-4 w-4" />
                    </span>
                    {c.name}
                  </CardTitle>
                  {c.gradeLevel && <CardDescription>Параллель {c.gradeLevel}</CardDescription>}
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Users className="h-4 w-4" />
                    <span>{c.studentCount} учеников</span>
                  </div>
                  {c.teachers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {c.teachers.map((t) => (
                        <Badge key={t.teacherId} variant="secondary">
                          {t.subject} · {t.teacherName.split(/\s+/)[0]}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
