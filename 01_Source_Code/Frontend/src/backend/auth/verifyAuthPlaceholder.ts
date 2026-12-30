import { getVerifiedSession, type UserRole } from "@/backend/auth/firebaseAuth";

export interface AuthContext {
  authenticated: boolean;
  uid: string | null;
  email: string | null;
  role: UserRole | "anonymous";
  bearerHeaderPresent: boolean;
  todo: false;
}

export async function resolveOptionalAuth(request: Request): Promise<AuthContext> {
  const header = request.headers.get("authorization") ?? "";
  const bearerHeaderPresent = /^Bearer\s+\S+/i.test(header);
  const user = await getVerifiedSession(request);

  if (!user) {
    return {
      authenticated: false,
      uid: null,
      email: null,
      role: "anonymous",
      bearerHeaderPresent,
      todo: false,
    };
  }

  return {
    authenticated: true,
    uid: user.uid,
    email: user.email,
    role: user.role,
    bearerHeaderPresent,
    todo: false,
  };
}
