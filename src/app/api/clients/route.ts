import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import { prisma } from "@/lib/prisma";
import { registerClient } from "@/lib/clients";

const clientSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(30).optional(),
  nationalId: z.string().trim().max(50).optional(),
  address: z.string().trim().max(250).optional(),
  districtId: z.string().min(1),
  agentId: z.string().optional(),
  agentName: z.string().trim().max(100).optional(),
});

export async function GET() {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  try {
    const clients = await prisma.client.findMany({
      include: {
        district: { select: { name: true } },
        agent: { select: { name: true, code: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ clients });
  } catch {
    return NextResponse.json(
      { error: "Unable to load clients." },
      { status: 503 }
    );
  }
}

export async function POST(request: NextRequest) {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  try {
    const input = clientSchema.parse(await request.json());
    const client = await registerClient(input);

    return NextResponse.json({ client }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json({ error: "Please check the client details." }, { status: 400 });
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Phone number, NRC or client number already exists." }, { status: 409 });
    }

    if (error instanceof Error && ["INVALID_DISTRICT", "INVALID_AGENT"].includes(error.message)) {
      return NextResponse.json({ error: "Please select a valid district and loan agent." }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to register client." }, { status: 503 });
  }
}