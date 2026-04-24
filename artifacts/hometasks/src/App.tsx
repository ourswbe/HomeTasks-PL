import { Switch, Route, Router as WouterRouter, useLocation, Redirect } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { queryClient } from "@/lib/queryClient";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import AppShell from "@/components/AppShell";
import LoginPage from "@/pages/login";
import RegisterPage from "@/pages/register";
import DashboardPage from "@/pages/dashboard";
import ClassesPage from "@/pages/classes";
import ClassDetailPage from "@/pages/class-detail";
import UsersPage from "@/pages/users";
import TasksPage from "@/pages/tasks";
import TaskNewPage from "@/pages/task-new";
import TaskDetailPage from "@/pages/task-detail";
import NotFound from "@/pages/not-found";
import type { ReactNode } from "react";

function Protected({ children, roles }: { children: ReactNode; roles?: string[] }) {
  const { user, isLoading } = useAuth();
  const [location] = useLocation();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Загрузка...</div>
      </div>
    );
  }
  if (!user) {
    return <Redirect to={`/login`} />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Redirect to="/" />;
  }
  void location;
  return <AppShell>{children}</AppShell>;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Загрузка...</div>
      </div>
    );
  }
  if (user) return <Redirect to="/" />;
  return <>{children}</>;
}

function AppRouter() {
  return (
    <Switch>
      <Route path="/login">
        <PublicOnly>
          <LoginPage />
        </PublicOnly>
      </Route>
      <Route path="/register">
        <PublicOnly>
          <RegisterPage />
        </PublicOnly>
      </Route>
      <Route path="/">
        <Protected>
          <DashboardPage />
        </Protected>
      </Route>
      <Route path="/classes">
        <Protected>
          <ClassesPage />
        </Protected>
      </Route>
      <Route path="/classes/:classId">
        <Protected>
          <ClassDetailPage />
        </Protected>
      </Route>
      <Route path="/users">
        <Protected roles={["admin"]}>
          <UsersPage />
        </Protected>
      </Route>
      <Route path="/tasks">
        <Protected>
          <TasksPage />
        </Protected>
      </Route>
      <Route path="/tasks/new">
        <Protected roles={["teacher"]}>
          <TaskNewPage />
        </Protected>
      </Route>
      <Route path="/tasks/:taskId">
        <Protected>
          <TaskDetailPage />
        </Protected>
      </Route>
      <Route>
        <NotFound />
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <AppRouter />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
