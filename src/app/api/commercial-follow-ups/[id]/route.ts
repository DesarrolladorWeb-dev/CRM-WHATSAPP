
import { NextRequest, NextResponse } from "next/server";
import { captureException } from "@/lib/logger";
import {
  commercialError,
  commercialFollowUpInclude,
  commercialFollowUpUpdateSchema,
  commercialVisibility,
  requireCommercialAccess,
} from "@/lib/commercialFollowUp";
import type { Prisma } from "@/generated/prisma/client";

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

    const { db, user, isAdmin } = access;
    const { id } = await context.params;

    const data = await db.commercialFollowUp.findFirst({
      where: {
        id,
        ...commercialVisibility(user.id, isAdmin),
      },
      include: commercialFollowUpInclude,
    });

    if (!data) {
      return commercialError(
        "Seguimiento no encontrado",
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
      route: "/api/commercial-follow-ups/[id]",
      method: "GET",
    });

    return NextResponse.json(
      {
        success: false,
        error: "No se pudo consultar el seguimiento",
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
    const access = await requireCommercialAccess(req, "write");

    if ("error" in access) return access.error;

    const { db, user, isAdmin } = access;
    const { id } = await context.params;

    const body = await req.json().catch(() => null);

    const parsed =
      commercialFollowUpUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return commercialError(
        parsed.error.issues[0]?.message || "Datos inválidos",
        400
      );
    }

    const input = parsed.data;

    const where = {
      id,
      ...commercialVisibility(user.id, isAdmin),
    };

    const current = await db.commercialFollowUp.findFirst({
      where,
    });

    if (!current) {
      return commercialError(
        "Seguimiento no encontrado",
        404
      );
    }

    if (current.status !== "pending") {
      return commercialError(
        "Solo se pueden modificar seguimientos pendientes",
        409
      );
    }

    if (input.assignedToId !== undefined) {
      if (!isAdmin && input.assignedToId !== user.id) {
        return commercialError(
          "No puedes asignar actividades a otros usuarios",
          403
        );
      }

      const assignee = await db.user.findUnique({
        where: { id: input.assignedToId },
        select: {
          id: true,
          role: true,
        },
      });

      if (
        !assignee ||
        !["Administrador", "Empleado"].includes(assignee.role)
      ) {
        return commercialError(
          "Responsable inválido",
          400
        );
      }
    }

    const data: Prisma.CommercialFollowUpUncheckedUpdateInput = {};

if (
  input.responsibleId !== undefined &&
  input.responsibleId !== current.responsibleId
) {
  const responsible =
    await db.commercialResponsible.findFirst({
      where: {
        id: input.responsibleId,
        active: true,
      },
      select: {
        id: true,
      },
    });

  if (!responsible) {
    return commercialError(
      "El responsable comercial no existe o está inactivo",
      400
    );
  }

  data.responsibleId = input.responsibleId;
}


    if (input.title !== undefined) {
      data.title = input.title;
    }

    if (input.description !== undefined) {
      data.description = input.description;
    }

    if (input.dueAt !== undefined) {
      data.dueAt = new Date(input.dueAt);
    }

    if (input.priority !== undefined) {
      data.priority = input.priority;
    }

    if (input.assignedToId !== undefined) {
      data.assignedToId = input.assignedToId;
    }

    if (input.status !== undefined) {
      data.status = input.status;

      data.completedAt =
        input.status === "completed"
          ? new Date()
          : null;
    }

    const result = await db.commercialFollowUp.updateMany({
      where: {
        ...where,
        status: "pending",
        updatedAt: current.updatedAt,
      },
      data,
    });

    if (result.count === 0) {
      return commercialError(
        "El seguimiento cambió. Actualiza e inténtalo nuevamente.",
        409
      );
    }

    return NextResponse.json({
      success: true,
      message: "Seguimiento actualizado correctamente",
    });
  } catch (error) {
    const errorId = captureException(error, {
      route: "/api/commercial-follow-ups/[id]",
      method: "PATCH",
    });

    return NextResponse.json(
      {
        success: false,
        error: "No se pudo actualizar el seguimiento",
        errorId,
      },
      { status: 500 }
    );
  }
}
