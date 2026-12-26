
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireOwnerAccess } from "@/lib/owner-authorization";
import { prisma } from "@/lib/prisma";
import { LoanBusinessRuleError, registerLoan } from "@/lib/loans";

export async function GET() {
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status }
    );
  }

  try {
    const loans = await prisma.loan.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        client: {
          select: {
            clientNumber: true,
            firstName: true,
            lastName: true,
          },
        },
        agent: {
          select: {
            name: true,
            code: true,
          },
        },
        installments: {
          orderBy: { sequence: "asc" },
          select: {
            id: true,
            sequence: true,
            dueDate: true,
            amountDue: true,
            amountPaid: true,
            balance: true,
            status: true,
          },
        },
      },
    });

    return NextResponse.json({ loans });
  } catch {
    return NextResponse.json(
      { error: "Unable to retrieve loans" },
      { status: 503 }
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
    const body = await request.json();
    const loan = await registerLoan(body);

    return NextResponse.json({ loan }, { status: 201 });
  } catch (error) {
    if (error instanceof LoanBusinessRuleError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return NextResponse.json(
        {
          error:
            "Unable to register loan. Please check the details and try again.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "Unable to register loan" },
      { status: 500 }
    );
  }
}
