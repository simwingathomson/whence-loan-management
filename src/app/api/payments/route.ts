
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { recordPayment } from "@/lib/payments";
import { requirePaymentAccess } from "@/lib/payment-access";
import { paymentApiFailure } from "@/lib/payment-api-errors";

const schema = z.object({
  reference: z.string().min(1),
  loanId: z.string().min(1),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  method: z.string().min(1),
  paidAt: z.coerce.date(),
  installmentId: z.string().optional(),
});

// Loads payment history for the authorized owner.
export async function GET() {
  try {
    const access = await requirePaymentAccess();

    if (!access.authorized) {
      return NextResponse.json(
        { error: access.message },
        { status: access.status }
      );
    }

    const payments = await prisma.payment.findMany({
      select: {
        id: true,
        reference: true,
        amount: true,
        paidAt: true,
        method: true,
        status: true,
        reversedAt: true,
        reversalReason: true,
        createdAt: true,
        loan: {
          select: {
            id: true,
            loanNumber: true,
            client: {
              select: {
                firstName: true,
                lastName: true,
                clientNumber: true,
              },
            },
          },
        },
        allocations: {
          select: {
            amount: true,
            installment: {
              select: {
                id: true,
                sequence: true,
                dueDate: true,
              },
            },
          },
        },
      },
      orderBy: [
        { paidAt: "desc" },
        { createdAt: "desc" },
      ],
    });

    return NextResponse.json({ payments });
  } catch (error) {
    const failure = paymentApiFailure(
      error,
      "Unable to load payment history."
    );

    return NextResponse.json(
      { error: failure.message },
      { status: failure.status }
    );
  }
}

// Records a new payment.
export async function POST(request: NextRequest) {
  try {
    const access = await requirePaymentAccess();

    if (!access.authorized) {
      return NextResponse.json(
        { error: access.message },
        { status: access.status }
      );
    }

    const input = schema.parse(await request.json());
    return NextResponse.json(await recordPayment(input), { status: 201 });
  } catch (error) {
    const failure = paymentApiFailure(
      error,
      "Unable to record payment."
    );

    return NextResponse.json(
      { error: failure.message },
      { status: failure.status }
    );
  }
}
