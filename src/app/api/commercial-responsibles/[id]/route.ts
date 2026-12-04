
import { NextRequest, NextResponse } from "next/server";
import { captureException } from "@/lib/logger";
import type { Prisma } from "@/generated/prisma/client";

import {
  commercialError,
  requireCommercialAccess,
} from "@/lib/commercialFollowUp";

import {
  commercialResponsibleUpdateSchema,
  commercialResponsibleSelect,
  normalizeResponsibleName,
  isResponsibleDuplicate,
} from "@/lib/commercialResponsible";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(
  req: NextRequest,
  context: RouteContext
) {
  try {
    const access = await requireCommercialAccess(req, "read");

    if ("error" in access) return access.error;

    const { db, isAdmin } = access;
    const { id } = await context.params;

    const data = await db.commercialResponsible.findFirst({
      where: {
        id,
        ...(!isAdmin ? { active: true } : {}),
      },
      select: commercialResponsibleSelect,
    });

    if (!data) {
      return commercialError(
        "Responsable no encontrado",
        404
      );
    }

    return NextResponse.json(
      { success: true, data },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const errorId = captureException(error, {
      route: "/api/commercial-responsibles/[id]",
      method: "GET",
    });

    return NextResponse.json(
      {
        success: false,
        error: "No se pudo consultar el responsable",
        errorId,
      },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: RouteContext
) {
  try {
    const access = await requireCommercialAccess(req, "admin");

    if ("error" in access) return access.error;

    const { db } = access;
    const { id } = await context.params;

    const body = await req.json().catch(() => null);

    const parsed =
      commercialResponsibleUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return commercialError(
        parsed.error.issues[0]?.message || "Datos inválidos",
        400
      );
    }

    const current = await db.commercialResponsible.findUnique({
      where: { id },
    });

    if (!current) {
      return commercialError(
        "Responsable no encontrado",
        404
      );
    }

    const input = parsed.data;

    const data: Prisma.CommercialResponsibleUpdateInput = {};

    if (input.name !== undefined) {
      const normalizedName =
        normalizeResponsibleName(input.name);

      const duplicate =
        await db.commercialResponsible.findFirst({
          where: {
            normalizedName,
            id: { not: id },
          },
          select: { id: true },
        });

      if (duplicate) {
        return commercialError(
          "Ya existe un responsable con ese nombre",
          409
        );
      }

      data.name = input.name;
      data.normalizedName = normalizedName;
    }

    if (input.role !== undefined) {
      data.role = input.role;
    }

    if (input.active !== undefined) {
      data.active = input.active;
    }

    const result = await db.commercialResponsible.updateMany({
      where: {
        id,
        updatedAt: current.updatedAt,
      },
      data,
    });

    if (result.count === 0) {
      return commercialError(
        "El responsable cambió. Actualiza e inténtalo nuevamente.",
        409
      );
    }

    const updated = await db.commercialResponsible.findUnique({
      where: { id },
      select: commercialResponsibleSelect,
    });

    return NextResponse.json({
      success: true,
      data: updated,
      message:
        input.active === false
          ? "Responsable desactivado correctamente"
          : input.active === true && !current.active
            ? "Responsable reactivado correctamente"
            : "Responsable actualizado correctamente",
    });
  } catch (error) {
    if (isResponsibleDuplicate(error)) {
      return commercialError(
        "Ya existe un responsable con ese nombre",
        409
      );
    }

    const errorId = captureException(error, {
      route: "/api/commercial-responsibles/[id]",
      method: "PATCH",
    });

    return NextResponse.json(
      {
        success: false,
        error: "No se pudo actualizar el responsable",
        errorId,
      },
      { status: 500 }
    );
  }
}

