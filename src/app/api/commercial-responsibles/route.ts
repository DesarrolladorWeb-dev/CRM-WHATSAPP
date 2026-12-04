
import { NextRequest, NextResponse } from "next/server";
import { captureException } from "@/lib/logger";

import {
  commercialError,
  requireCommercialAccess,
} from "@/lib/commercialFollowUp";

import {
  commercialResponsibleCreateSchema,
  commercialResponsibleSelect,
  normalizeResponsibleName,
  isResponsibleDuplicate,
} from "@/lib/commercialResponsible";

export async function GET(req: NextRequest) {
  try {
    const access = await requireCommercialAccess(req, "read");

    if ("error" in access) return access.error;

    const { db, isAdmin } = access;

    const includeInactive =
      req.nextUrl.searchParams.get("includeInactive") === "true";

    const data = await db.commercialResponsible.findMany({
      where:
        isAdmin && includeInactive
          ? {}
          : { active: true },

      select: commercialResponsibleSelect,

      orderBy: [
        { active: "desc" },
        { name: "asc" },
      ],
    });

    return NextResponse.json(
      {
        success: true,
        data,
        canManage: isAdmin,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const errorId = captureException(error, {
      route: "/api/commercial-responsibles",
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

export async function POST(req: NextRequest) {
  try {
    const access = await requireCommercialAccess(req, "admin");

    if ("error" in access) return access.error;

    const { db } = access;

    const body = await req.json().catch(() => null);

    const parsed =
      commercialResponsibleCreateSchema.safeParse(body);

    if (!parsed.success) {
      return commercialError(
        parsed.error.issues[0]?.message || "Datos inválidos",
        400
      );
    }

    const { name, role } = parsed.data;

    const normalizedName = normalizeResponsibleName(name);

    const existing = await db.commercialResponsible.findUnique({
      where: { normalizedName },
      select: {
        id: true,
        active: true,
      },
    });

    if (existing) {
      return commercialError(
        existing.active
          ? "El responsable ya está registrado"
          : "El responsable existe y está inactivo. Puedes reactivarlo.",
        409
      );
    }

    const data = await db.commercialResponsible.create({
      data: {
        name,
        normalizedName,
        role,
        active: true,
      },
      select: commercialResponsibleSelect,
    });

    return NextResponse.json(
      {
        success: true,
        data,
        message: "Responsable registrado correctamente",
      },
      { status: 201 }
    );
  } catch (error) {
    if (isResponsibleDuplicate(error)) {
      return commercialError(
        "El responsable ya está registrado",
        409
      );
    }

    const errorId = captureException(error, {
      route: "/api/commercial-responsibles",
      method: "POST",
    });

    return NextResponse.json(
      {
        success: false,
        error: "No se pudo registrar el responsable",
        errorId,
      },
      { status: 500 }
    );
  }
}

