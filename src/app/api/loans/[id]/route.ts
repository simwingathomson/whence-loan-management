
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { reversePayment } from "@/lib/payments";
import { requirePaymentAccess } from "@/lib/payment-access";
import { paymentApiFailure } from "@/lib/payment-api-errors";

const schema = z.object({
  reason: z.string().trim().min(5, "Please provide a reversal reason of at least 5 characters."),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const access = await requirePaymentAccess();

    if (!access.authorized) {
      return NextResponse.json(
        { error: access.message },
        { status: access.status }
      );
    }

    const { reason } = schema.parse(await request.json());
    const { id } = await params;

    await reversePayment(id, reason);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = paymentApiFailure(error, "Unable to reverse payment.");

    return NextResponse.json(
      { error: failure.message },
      { status: failure.status }
    );
  }
}
