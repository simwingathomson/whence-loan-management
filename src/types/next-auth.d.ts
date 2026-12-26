
import type { DefaultSession } from "next-auth";

// Extend the default NextAuth session with application-specific fields.
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}

// Extend JWT to store the immutable account ID used for authorization.
declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
  }
}
