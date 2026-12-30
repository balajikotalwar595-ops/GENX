"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { auth, getFirebaseAnalytics } from "@/lib/firebase";

export type ServerUserRole = "CITIZEN" | "OFFICER" | null;

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  sessionReady: boolean;
  serverRole: ServerUserRole;
  syncServerSession: (currentUser: User | null) => Promise<ServerUserRole>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  sessionReady: false,
  serverRole: null,
  syncServerSession: async () => null,
  logout: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [sessionReady, setSessionReady] = useState<boolean>(false);
  const [serverRole, setServerRole] = useState<ServerUserRole>(null);

  const syncServerSession = useCallback(async (currentUser: User | null): Promise<ServerUserRole> => {
    try {
      if (!currentUser) {
        await fetch("/api/auth/session", { method: "DELETE", cache: "no-store" });
        setServerRole(null);
        setSessionReady(true);
        return null;
      }
      const idToken = await currentUser.getIdToken();
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
        cache: "no-store",
      });
      if (!res.ok) {
        setServerRole(null);
        setSessionReady(true);
        return null;
      }
      const data = (await res.json()) as {
        user?: { role?: "CITIZEN" | "OFFICER" };
      };
      const role: ServerUserRole =
        data.user?.role === "OFFICER" ? "OFFICER" : "CITIZEN";
      setServerRole(role);
      setSessionReady(true);
      return role;
    } catch {
      setServerRole(null);
      setSessionReady(true);
      return null;
    }
  }, []);

  useEffect(() => {
    void getFirebaseAnalytics();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      void syncServerSession(currentUser).finally(() => {
        setLoading(false);
      });
    });
    return () => unsubscribe();
  }, [syncServerSession]);

  const logout = async (): Promise<void> => {
    await fetch("/api/auth/session", { method: "DELETE", cache: "no-store" }).catch(() => {});
    await signOut(auth);
    setServerRole(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, sessionReady, serverRole, syncServerSession, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
