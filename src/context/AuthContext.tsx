import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "admin" | "user";

export type Profile = {
  id: string;
  nickname: string | null;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  gender: "male" | "female" | "other" | null;
  level: number;
  xp: number;
  experience_points: number;
  profile_completed: boolean;
  current_rank: number | null;
  achievements: string[];
  achievements_unlocked: string[];
  achievements_rr_count: Record<string, number>;
  achievements_rr_progress: Record<string, number>;
  achievements_seasonal: Record<string, number[]>;
};

type AuthCtx = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  roles: AppRole[];
  isAdmin: boolean;
  isLoggedIn: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadProfileAndRoles(uid: string) {
    const [{ data: prof }, { data: roleRows }, { data: phone }] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, nickname, full_name, avatar_url, gender, level, xp, profile_completed, current_rank, achievements, created_at, updated_at, experience_points, achievements_unlocked, achievements_rr_count, achievements_rr_progress, achievements_seasonal")
        .eq("id", uid)
        .maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", uid),
      supabase.rpc("get_my_phone"),
    ]);
    setProfile(prof ? ({ ...prof, phone: (phone as string | null) ?? null } as unknown as Profile) : null);
    setRoles((roleRows ?? []).map((r: { role: AppRole }) => r.role));
  }

  useEffect(() => {
    // Set up listener FIRST
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        // defer to avoid deadlock
        setTimeout(() => loadProfileAndRoles(sess.user.id), 0);
      } else {
        setProfile(null);
        setRoles([]);
      }
    });

    // Then check existing session
    supabase.auth.getSession().then(({ data: { session: sess } }) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        loadProfileAndRoles(sess.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
    setRoles([]);
  }

  async function refreshProfile() {
    if (user) await loadProfileAndRoles(user.id);
  }

  return (
    <Ctx.Provider
      value={{
        session,
        user,
        profile,
        roles,
        isAdmin: roles.includes("admin"),
        isLoggedIn: !!user,
        loading,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
