import { NextRequest,NextResponse } from "next/server";
import { reversePayment } from "@/lib/payments";
import { requirePaymentAccess } from "@/lib/payment-access";
import { paymentApiFailure } from "@/lib/payment-api-errors";
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
  try {
    const access = await requirePaymentAccess();
    if (!access.authorized) return NextResponse.json({ error: access.message }, { status: access.status });
    const { reason } = await request.json();
    await reversePayment((await params).id, String(reason || "Reversed"));
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = paymentApiFailure(error, "Unable to reverse payment.");
    return NextResponse.json({ error: failure.message }, { status: failure.status });
  }
}
