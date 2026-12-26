export type OwnerAuthorizationStatus = 401 | 403 | 503;

export class OwnerAuthorizationError extends Error {
  constructor(
    readonly status: OwnerAuthorizationStatus,
    message: string
  ) {
    super(message);
    this.name = "OwnerAuthorizationError";
  }
}

export type OwnerAccount = {
  id: string;
  name?: string | null;
  email: string;
  passwordHash?: string;
  isActive: boolean;
};

type OwnerTransaction = {
  user: {
    findUnique(args: {
      where: { id: string };
      select: { id: true; isActive: true };
    }): Promise<{ id: string; isActive: boolean } | null>;
  };
};

export async function verifyOwnerInTransaction(
  tx: OwnerTransaction,
  sessionUserId: string | undefined,
  configuredOwnerId: string | null
): Promise<string> {
  if (!sessionUserId) {
    throw new OwnerAuthorizationError(401, "Authentication is required.");
  }
  if (!configuredOwnerId) {
    throw new OwnerAuthorizationError(503, "Owner authorization is unavailable.");
  }
  if (sessionUserId !== configuredOwnerId) {
    throw new OwnerAuthorizationError(403, "Owner access is required.");
  }

  let owner: { id: string; isActive: boolean } | null;
  try {
    owner = await tx.user.findUnique({
      where: { id: configuredOwnerId },
      select: { id: true, isActive: true },
    });
  } catch {
    throw new OwnerAuthorizationError(503, "Owner authorization is unavailable.");
  }

  if (!owner) {
    throw new OwnerAuthorizationError(503, "Owner authorization is unavailable.");
  }
  if (!owner.isActive) {
    throw new OwnerAuthorizationError(403, "Owner access is unavailable.");
  }
  return owner.id;
}

export async function validateOwnerJwt(
  tokenId: string | undefined,
  configuredOwnerId: string | null,
  findOwner: (ownerId: string) => Promise<{ isActive: boolean } | null>
): Promise<string | null> {
  if (!configuredOwnerId || !tokenId || tokenId !== configuredOwnerId) {
    return null;
  }

  try {
    const owner = await findOwner(configuredOwnerId);
    return owner?.isActive ? configuredOwnerId : null;
  } catch {
    return null;
  }
}

export async function authorizeOwnerCredentials(
  credentials: { email?: unknown; password?: unknown } | null | undefined,
  dependencies: {
    getOwnerId: () => string | null;
    findOwner: (ownerId: string) => Promise<OwnerAccount | null>;
    verifyPassword: (password: string, passwordHash: string) => Promise<boolean>;
  }
) {
  if (!credentials?.email || !credentials.password) return null;

  const ownerId = dependencies.getOwnerId();
  if (!ownerId) return null;

  const owner = await dependencies.findOwner(ownerId);
  const submittedEmail = String(credentials.email).toLowerCase().trim();
  if (!owner || owner.id !== ownerId || owner.email.toLowerCase() !== submittedEmail || !owner.isActive) {
    return null;
  }

  const passwordValid = await dependencies.verifyPassword(
    String(credentials.password),
    owner.passwordHash ?? ""
  );
  if (!passwordValid) return null;

  return { id: owner.id, name: owner.name, email: owner.email };
}
