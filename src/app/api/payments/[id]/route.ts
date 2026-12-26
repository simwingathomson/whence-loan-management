import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { editPayment } from "@/lib/payments";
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

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requirePaymentAccess();
    if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
    const { id } = await params;
    return NextResponse.json(await editPayment(id, schema.parse(await request.json())));
  } catch (error) {
    const failure = paymentApiFailure(error, "Unable to update payment.");
    return NextResponse.json({ error: failure.message }, { status: failure.status });
  }
}
