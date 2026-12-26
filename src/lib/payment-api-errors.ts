import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { OwnerAuthorizationError } from "@/lib/owner-authorization";
import {
  PaymentBusinessRuleError,
  PaymentSerializationError,
} from "@/lib/payments";

export function paymentApiFailure(error: unknown, fallback: string) {
  if (error instanceof OwnerAuthorizationError) {
    return { status: error.status, message: error.message };
  }
  if (
    error instanceof ZodError ||
    error instanceof SyntaxError ||
    error instanceof PaymentBusinessRuleError
  ) {
    return { status: 400, message: fallback };
  }
  if (error instanceof PaymentSerializationError) {
    return { status: 503, message: "The payment service is temporarily unavailable." };
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return { status: 409, message: "A duplicate financial record was detected." };
    }
    if (error.code === "P2025") {
      return { status: 400, message: fallback };
    }
  }
  return { status: 503, message: "The payment service is temporarily unavailable." };
}
