
import { NextRequest, NextResponse } from "next/server";
import { getReports } from "@/lib/reports";
import { requireOwnerAccess } from "@/lib/owner-authorization";

export async function GET(request: NextRequest) {
  // Protect reports using the existing single-owner authorization.
  const access = await requireOwnerAccess();

  if (!access.authorized) {
    return NextResponse.json(
      { error: access.message },
      { status: access.status }
    );
  }

  try {
    // Read optional reporting dates from the URL.
    const from = request.nextUrl.searchParams.get("from") || undefined;
    const to = request.nextUrl.searchParams.get("to") || undefined;

    const reports = await getReports({ from, to });

    return NextResponse.json({ reports });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to generate reports.",
      },
      { status: 400 }
    );
  }
}