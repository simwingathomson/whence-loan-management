import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  authorizeOwnerCredentials,
  validateOwnerJwt,
} from "@/lib/owner-authorization-core";

function configuredOwnerId() {
  const ownerId = process.env.WHENCE_OWNER_USER_ID?.trim();
  return ownerId || null;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Allow Auth.js to trust the application host (localhost and Vercel).
  trustHost: true,

  // Use JWT-based sessions with an eight-hour expiration.
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60,
  },

  // Credentials are accepted only for the explicitly configured owner account.
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },

      async authorize(credentials) {
        return authorizeOwnerCredentials(credentials, {
          getOwnerId: configuredOwnerId,
          findOwner: (id) => prisma.user.findUnique({ where: { id } }),
          verifyPassword: (password, passwordHash) => bcrypt.compare(password, passwordHash),
        });
      },
    }),
  ],

  callbacks: {
    // Store only the immutable account ID; authorization is rechecked server-side.
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }

      const validId = await validateOwnerJwt(
        token.id == null ? undefined : String(token.id),
        configuredOwnerId(),
        async (ownerId) => prisma.user.findUnique({
          where: { id: ownerId },
          select: { isActive: true },
        })
      );
      return validId ? token : null;
    },

    // Make user information available in the session.
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id);
      }

      return session;
    },
  },
});
