import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useLogout,
  getGetMeQueryKey,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Sparkles, LogOut, LayoutDashboard, BookOpen, Users, GraduationCap, Moon, Sun } from "lucide-react";
import { ROLE_LABELS } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import type { ReactNode } from "react";

function NavLink({
  href,
  active,
  icon,
  label,
}: {
  href: string;
  active: boolean;
  icon: ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      }`}
    >
      <span className="flex h-5 w-5 items-center justify-center">{icon}</span>
      <span>{label}</span>
    </Link>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();
  const qc = useQueryClient();
  const logoutMutation = useLogout();
  const { theme, toggle: toggleTheme } = useTheme();

  if (!user) {
    return <>{children}</>;
  }

  const initials = user.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const navItems: { href: string; icon: ReactNode; label: string; roles: string[] }[] = [
    { href: "/", icon: <LayoutDashboard className="h-4 w-4" />, label: "Главная", roles: ["admin", "teacher", "student"] },
    { href: "/classes", icon: <GraduationCap className="h-4 w-4" />, label: "Классы", roles: ["admin", "teacher", "student"] },
    { href: "/tasks", icon: <BookOpen className="h-4 w-4" />, label: "Задания", roles: ["admin", "teacher", "student"] },
    { href: "/users", icon: <Users className="h-4 w-4" />, label: "Пользователи", roles: ["admin"] },
  ];

  return (
    <div className="flex min-h-screen w-full bg-background">
      <aside className="hidden w-64 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex h-16 items-center gap-2 border-b border-sidebar-border px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="font-semibold text-sidebar-foreground">HomeTasks</div>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems
            .filter((n) => n.roles.includes(user.role))
            .map((n) => (
              <NavLink
                key={n.href}
                href={n.href}
                active={
                  n.href === "/"
                    ? location === "/" || location === ""
                    : location === n.href || location.startsWith(`${n.href}/`)
                }
                icon={n.icon}
                label={n.label}
              />
            ))}
        </nav>
        <div className="border-t border-sidebar-border p-4">
          <div className="mb-3 flex items-center gap-3">
            <Avatar className="h-10 w-10">
              <AvatarFallback className="bg-primary text-primary-foreground">
                {initials || "?"}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-sidebar-foreground">
                {user.fullName}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {ROLE_LABELS[user.role] ?? user.role}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              data-testid="button-logout"
              onClick={async () => {
                await logoutMutation.mutateAsync();
                await qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
                await qc.clear();
                setLocation("/login");
              }}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Выйти
            </Button>
            <Button
              variant="outline"
              size="sm"
              data-testid="button-theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
              title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <div className="flex items-center justify-between border-b border-border bg-card px-6 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <div className="font-semibold">HomeTasks</div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            data-testid="button-theme-toggle-mobile"
            aria-label="Сменить тему"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
        <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-10">
          {children}
        </div>
      </main>
    </div>
  );
}
