import { NextRequest, NextResponse } from "next/server";

// Only the production Vercel project may access this endpoint.
const PRODUCTION_VERCEL_PROJECT_ID =
  "prj_8AgsAFqhIy1Hvqj9M75kuhHBk2TI";

export async function GET(request: NextRequest) {
  // Prevent staging and local environments from processing reminders.
  if (process.env.VERCEL_PROJECT_ID !== PRODUCTION_VERCEL_PROJECT_ID) {
    return new NextResponse("Not found", { status: 404 });
  }

  // Require the configured cron secret.
  const cronSecret = process.env.CRON_SECRET;

  if (
    !cronSecret ||
    request.headers.get("authorization") !== `Bearer ${cronSecret}`
  ) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  // No delivery provider is connected yet, so leave reminders pending.
  return NextResponse.json({
    processed: 0,
    message: "Delivery provider not configured. Reminders remain pending.",
  });
}