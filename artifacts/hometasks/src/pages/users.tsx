import { useState } from "react";
import { useListUsers } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { ROLE_LABELS, formatDate } from "@/lib/format";
import { Search } from "lucide-react";

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

type UserRow = {
  id: number;
  email: string;
  fullName: string;
  role: "admin" | "teacher" | "student";
  subject: string | null;
  createdAt: string;
};

export default function UsersPage() {
  const [tab, setTab] = useState<"all" | "teacher" | "student">("all");
  const [query, setQuery] = useState("");

  const { data } = useListUsers(tab === "all" ? undefined : { role: tab });
  const rows = ((data ?? []) as UserRow[]).filter((u) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.subject ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Пользователи</h1>
        <p className="text-sm text-muted-foreground">Все зарегистрированные пользователи</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Список</CardTitle>
          <CardDescription>Фильтруйте по роли или ищите по имени/email</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
              <TabsList>
                <TabsTrigger value="all" data-testid="tab-all">Все</TabsTrigger>
                <TabsTrigger value="teacher" data-testid="tab-teachers">Учителя</TabsTrigger>
                <TabsTrigger value="student" data-testid="tab-students">Ученики</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Поиск..."
                className="pl-9"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                data-testid="input-user-search"
              />
            </div>
          </div>
          {rows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Пользователи не найдены
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {rows.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-3 p-3" data-testid={`row-user-${u.id}`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar className="h-10 w-10">
                      <AvatarFallback className="bg-primary/10 text-primary">{initials(u.fullName)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{u.fullName}</div>
                      <div className="truncate text-xs text-muted-foreground">{u.email}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {u.role === "teacher" && u.subject && <Badge variant="secondary">{u.subject}</Badge>}
                    <Badge>{ROLE_LABELS[u.role] ?? u.role}</Badge>
                    <div className="hidden text-xs text-muted-foreground sm:block">{formatDate(u.createdAt)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
