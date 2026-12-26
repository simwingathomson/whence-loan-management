import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import { prisma } from "@/lib/prisma";

const districtSchema = z.object({
  name: z.string().trim().min(2).max(100),
});

export async function GET() {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  try {
    const districts = await prisma.district.findMany({
      include: {
        _count: {
          select: { agents: true, clients: true },
        },
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ districts });
  } catch {
    return NextResponse.json({ error: "Unable to load districts." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json({ error: access.message }, { status: access.status });
  }

  try {
    const input = districtSchema.parse(await request.json());

    const district = await prisma.district.create({
      data: { name: input.name },
    });

    return NextResponse.json({ district }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json({ error: "Please enter a valid district name." }, { status: 400 });
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "This district already exists." }, { status: 409 });
    }

    return NextResponse.json({ error: "Unable to register district." }, { status: 503 });
  }
}