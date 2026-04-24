import { createContext, useContext, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMe,
  getGetMeQueryKey,
} from "@workspace/api-client-react";

export type AuthUser = {
  id: number;
  email: string;
  fullName: string;
  role: "admin" | "teacher" | "student";
  subject: string | null;
  createdAt: string;
};

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  invalidate: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { data, isLoading } = useGetMe<AuthUser, Error>({
    query: { queryKey: getGetMeQueryKey() },
  });
  const user = (data as AuthUser | undefined) ?? null;
  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        invalidate: async () => {
          await qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
