import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import { prisma } from "@/lib/prisma";

const agentSchema = z.object({
  code: z.string().trim().min(1).max(30).transform((value) => value.toUpperCase()),
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(30).optional(),
  districtId: z.string().min(1),
});

export async function GET() {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  try {
    const agents = await prisma.loanAgent.findMany({
      include: {
        district: { select: { name: true } },
        _count: { select: { clients: true, loans: true } },
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ agents });
  } catch {
    return NextResponse.json({ error: "Unable to load loan agents." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  try {
    const input = agentSchema.parse(await request.json());

    const district = await prisma.district.findUnique({
      where: { id: input.districtId },
      select: { id: true },
    });

    if (!district) {
      return NextResponse.json({ error: "Please select a valid district." }, { status: 400 });
    }

    const agent = await prisma.loanAgent.create({
      data: {
        code: input.code,
        name: input.name,
        phone: input.phone || null,
        districtId: input.districtId,
      },
    });

    return NextResponse.json({ agent }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json({ error: "Please check the agent details." }, { status: 400 });
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Agent code or phone number already exists." }, { status: 409 });
    }

    return NextResponse.json({ error: "Unable to register loan agent." }, { status: 503 });
  }
}