import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import { prisma } from "@/lib/prisma";

const notificationSchema = z.object({
  clientId: z.string().min(1, "Select a client."),
  type: z.string().trim().min(1, "Enter a reminder type."),
  message: z.string().trim().min(1, "Enter a reminder message."),
  scheduledFor: z.string().datetime(),
});

export async function GET() {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status }
    );
  }

  try {
    const notifications = await prisma.notification.findMany({
      orderBy: { scheduledFor: "asc" },
      include: {
        client: {
          select: {
            id: true,
            clientNumber: true,
            firstName: true,
            lastName: true,
            phone: true,
          },
        },
      },
    });

    return NextResponse.json({ notifications });
  } catch {
    return NextResponse.json(
      { error: "Unable to load reminders." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status }
    );
  }

  try {
    const input = notificationSchema.parse(await request.json());

    const client = await prisma.client.findUnique({
      where: { id: input.clientId },
      select: { id: true },
    });

    if (!client) {
      return NextResponse.json(
        { error: "Selected client was not found." },
        { status: 404 }
      );
    }

    const notification = await prisma.notification.create({
      data: {
        clientId: input.clientId,
        type: input.type,
        message: input.message,
        scheduledFor: new Date(input.scheduledFor),
      },
    });

    return NextResponse.json({ notification }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? "Invalid reminder details." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "Unable to schedule reminder." },
      { status: 500 }
    );
  }
}