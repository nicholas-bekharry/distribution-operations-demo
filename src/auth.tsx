import { isDemoMode } from "./demo/mode";
/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";

export type UserRole = "admin" | "sales" | "warehouse";

type Permission =
  "view_financials" | "view_sales" | "manage_inventory" | "manage_settings";

const rolePermissions: Record<UserRole, Permission[]> = {
  admin: [
    "view_financials",
    "view_sales",
    "manage_inventory",
    "manage_settings",
  ],
  sales: ["view_sales"],
  warehouse: ["manage_inventory"],
};

const roleLabels: Record<UserRole, string> = {
  admin: "Administrator",
  sales: "Sales",
  warehouse: "Warehouse",
};

type AuthValue = {
  user: User | null;
  displayName: string;
  loading: boolean;
  role: UserRole;
  roleLabel: string;
  can: (permission: Permission) => boolean;
  signOut: () => Promise<void>;
  switchDemoRole: (role: UserRole) => void;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profileName, setProfileName] = useState("");
  const [loading, setLoading] = useState(Boolean(supabase));
  const [role, setRole] = useState<UserRole>(
    isDemoMode ? "admin" : "warehouse",
  );
  useEffect(() => {
    if (!supabase) {
      return;
    }
    const client = supabase;

    const loadUser = async (nextUser: User | null) => {
      setUser(nextUser);
      if (!nextUser) {
        setRole("warehouse");
        setProfileName("");
        setLoading(false);
        return;
      }
      const { data, error } = await client
        .from("profiles")
        .select("role, full_name")
        .eq("id", nextUser.id)
        .single();
      if (error) {
        console.error("Unable to load user profile", error);
        await client.auth.signOut();
        setLoading(false);
        return;
      }
      setRole(data.role);
      setProfileName(data.full_name);
      setLoading(false);
    };

    void client.auth
      .getSession()
      .then(({ data }) => loadUser(data.session?.user ?? null));
    const { data: listener } = client.auth.onAuthStateChange(
      (_event, session) => {
        setTimeout(() => void loadUser(session?.user ?? null), 0);
      },
    );
    return () => listener.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      switchDemoRole: (nextRole) => {
        if (isDemoMode) setRole(nextRole);
      },
      displayName:
        (isDemoMode ? "Demo Visitor" : profileName) ||
        user?.user_metadata.full_name ||
        user?.email ||
        "User",
      loading,
      role,
      roleLabel: roleLabels[role],
      can: (permission) => rolePermissions[role].includes(permission),
      signOut: async () => {
        if (supabase) await supabase.auth.signOut();
      },
    }),
    [loading, profileName, role, user],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

export const homeForRole = (role: UserRole) =>
  role === "admin" ? "/" : role === "sales" ? "/customers" : "/inventory";
