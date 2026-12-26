
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import { prisma } from "@/lib/prisma";

// Validate the company settings submitted by the owner.
const settingsSchema = z.object({
  companyName: z.string().trim().min(2).max(100),
  currency: z.string().trim().length(3).transform((value) => value.toUpperCase()),
  notificationHour: z.number().int().min(0).max(23),
});

export async function GET() {
  // Only the authorized owner can read company settings.
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status }
    );
  }

  try {
    // Return defaults without creating a database record.
    const settings = await prisma.companySettings.findUnique({
      where: { id: "default" },
    });

    return NextResponse.json({
      settings: settings ?? {
        id: "default",
        companyName: "WHENCE",
        currency: "ZMW",
        notificationHour: 8,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load company settings." },
      { status: 503 }
    );
  }
}

export async function PUT(request: NextRequest) {
  // Only the authorized owner can update company settings.
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status }
    );
  }

  try {
    // Validate the submitted settings.
    const input = settingsSchema.parse(await request.json());

    // Create the first settings record or update the existing one.
    const settings = await prisma.companySettings.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        companyName: input.companyName,
        currency: input.currency,
        notificationHour: input.notificationHour,
      },
      update: {
        companyName: input.companyName,
        currency: input.currency,
        notificationHour: input.notificationHour,
      },
    });

    return NextResponse.json({ settings });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Please check the company settings and try again." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "Unable to save company settings." },
      { status: 503 }
    );
  }
}
