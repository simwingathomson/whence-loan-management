import { NextRequest,NextResponse } from "next/server";

const PRODUCTION_VERCEL_PROJECT_ID = "prj_8AgsAFqhIy1Hvqj9M75kuhHBk2TI";

export async function GET(request:NextRequest){
  if (
    process.env.VERCEL_PROJECT_ID !== PRODUCTION_VERCEL_PROJECT_ID ||
    process.env.VERCEL_ENV !== "production"
  ) {
    return new NextResponse("Not found", { status: 404 });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { prisma } = await import("@/lib/prisma");
  const now = new Date();
  const count = await prisma.notification.updateMany({ where: { scheduledFor: { lte: now }, sentAt: null }, data: { sentAt: now } });
  return NextResponse.json({ processed: count.count });
}
