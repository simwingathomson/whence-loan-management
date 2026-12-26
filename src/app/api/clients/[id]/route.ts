import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import { prisma } from "@/lib/prisma";

const updateSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(30).optional(),
  nationalId: z.string().trim().max(50).optional(),
  address: z.string().trim().max(250).optional(),
  districtId: z.string().min(1),
  agentId: z.string().optional(),
  agentName: z.string().trim().max(100).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status }
    );
  }

  try {
    const { id } = await params;
    const input = updateSchema.parse(await request.json());

    const district = await prisma.district.findUnique({
      where: { id: input.districtId },
    });

    if (!district) {
      return NextResponse.json(
        { error: "Invalid district." },
        { status: 400 }
      );
    }

    if (input.agentId) {
      const agent = await prisma.loanAgent.findFirst({
        where: {
          id: input.agentId,
          districtId: input.districtId,
        },
      });

      if (!agent) {
        return NextResponse.json(
          { error: "Invalid loan agent." },
          { status: 400 }
        );
      }
    }

    const client = await prisma.client.update({
      where: { id },
      data: {
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone || null,
        nationalId: input.nationalId || null,
        address: input.address || null,
        districtId: input.districtId,
        agentId: input.agentId || null,
        agentName: input.agentId
          ? null
          : input.agentName?.trim() || null,
      },
    });

    return NextResponse.json({ client });
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Please check the client details." },
        { status: 400 }
      );
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return NextResponse.json(
          { error: "Phone number or NRC already exists." },
          { status: 409 }
        );
      }

      if (error.code === "P2025") {
        return NextResponse.json(
          { error: "Client not found." },
          { status: 404 }
        );
      }
    }

    return NextResponse.json(
      { error: "Unable to update client." },
      { status: 503 }
    );
  }
}