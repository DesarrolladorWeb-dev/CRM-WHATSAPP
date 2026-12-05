
import { NextRequest, NextResponse } from "next/server";
import { captureException } from "@/lib/logger";
import { requireCommercialAccess } from "@/lib/commercialFollowUp";

export async function GET(req: NextRequest) {
  try {
    const access = await requireCommercialAccess(req, "read");

    if ("error" in access) return access.error;

    const { db, user, isAdmin } = access;

    const data = await db.user.findMany({
      where: {
        role: {
          in: ["Administrador", "Empleado"],
        },
        ...(!isAdmin ? { id: user.id } : {}),
      },
      select: {
  id: true,
  name: true,
  role: true,
},
      orderBy: {
        name: "asc",
      },
    });

    return NextResponse.json(
      {
        success: true,
        data,
        currentUserId: user.id,
        canAssignOthers: isAdmin,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const errorId = captureException(error, {
      route: "/api/commercial-follow-ups/assignees",
      method: "GET",
    });

    return NextResponse.json(
      {
        success: false,
        error: "No se pudieron obtener los responsables",
        errorId,
      },
      { status: 500 }
    );
  }
}
