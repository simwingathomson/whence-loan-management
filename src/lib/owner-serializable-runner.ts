export class PaymentSerializationError extends Error {
  constructor() {
    super("The payment could not be completed due to concurrent activity.");
    this.name = "PaymentSerializationError";
  }
}

export const MAX_SERIALIZATION_RETRIES = 2;

export async function runOwnerSerializableTransaction<Tx, Result>(dependencies: {
  sessionUserId: string;
  transaction: <T>(
    callback: (tx: Tx) => Promise<T>,
    options: { isolationLevel: "Serializable" }
  ) => Promise<T>;
  verifyOwner: (tx: Tx, sessionUserId: string) => Promise<string>;
  operation: (tx: Tx, ownerId: string) => Promise<Result>;
  isSerializationConflict: (error: unknown) => boolean;
}): Promise<Result> {
  for (let attempt = 0; attempt <= MAX_SERIALIZATION_RETRIES; attempt += 1) {
    try {
      return await dependencies.transaction(async (tx) => {
        const ownerId = await dependencies.verifyOwner(tx, dependencies.sessionUserId);
        return dependencies.operation(tx, ownerId);
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (!dependencies.isSerializationConflict(error)) throw error;
      if (attempt === MAX_SERIALIZATION_RETRIES) throw new PaymentSerializationError();
    }
  }
  throw new PaymentSerializationError();
}
