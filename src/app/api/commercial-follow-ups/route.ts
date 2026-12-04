
import { NextRequest, NextResponse } from "next/server";
import { captureException } from "@/lib/logger";
import {
  commercialError,
  commercialFollowUpCreateSchema,
  commercialFollowUpInclude,
  commercialVisibility,
  requireCommercialAccess,
} from "@/lib/commercialFollowUp";

export async function GET(req: NextRequest) {
  try {
    const access = await requireCommercialAccess(req, "read");

    if ("error" in access) return access.error;

    const { db, user, isAdmin } = access;
    const contactId = req.nextUrl.searchParams.get("contactId");

    const data = await db.commercialFollowUp.findMany({
      where: {
        ...commercialVisibility(user.id, isAdmin),
        ...(contactId ? { contactId } : {}),
      },
      include: commercialFollowUpInclude,
      orderBy: [
        { dueAt: "asc" },
        { id: "asc" },
      ],
    });

    return NextResponse.json(
      {
        success: true,
        data,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const errorId = captureException(error, {
      route: "/api/commercial-follow-ups",
      method: "GET",
    });

    return NextResponse.json(
      {
        success: false,
        error: "No se pudieron obtener los seguimientos",
        errorId,
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const access = await requireCommercialAccess(req, "write");

    if ("error" in access) return access.error;

    const { db, user, isAdmin } = access;

    const body = await req.json().catch(() => null);

    const parsed = commercialFollowUpCreateSchema.safeParse(body);

    if (!parsed.success) {
      return commercialError(
        parsed.error.issues[0]?.message || "Datos inválidos",
        400
      );
    }

    const input = parsed.data;

if (input.responsibleId !== undefined) {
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
}


    const contact = await db.contact.findUnique({
      where: { id: input.contactId },
      select: { id: true },
    });

    if (!contact) {
      return commercialError("Contacto no encontrado", 404);
    }

    const assignedToId = input.assignedToId || user.id;

    if (!isAdmin && assignedToId !== user.id) {
      return commercialError(
        "No puedes asignar actividades a otros usuarios",
        403
      );
    }

    const assignee = await db.user.findUnique({
      where: { id: assignedToId },
      select: { id: true, role: true },
    });

    if (
      !assignee ||
      !["Administrador", "Empleado"].includes(assignee.role)
    ) {
      return commercialError("Responsable inválido", 400);
    }

    const data = await db.commercialFollowUp.create({
      data: {
        responsibleId: input.responsibleId ?? null,
        contactId: contact.id,
        createdById: user.id,
        assignedToId: assignee.id,
        title: input.title,
        description: input.description,
        dueAt: new Date(input.dueAt),
        priority: input.priority,
        status: "pending",
      },
      include: commercialFollowUpInclude,
    });

    return NextResponse.json(
      { success: true, data },
      { status: 201 }
    );
  } catch (error) {
    const errorId = captureException(error, {
      route: "/api/commercial-follow-ups",
      method: "POST",
    });

    return NextResponse.json(
      {
        success: false,
        error: "No se pudo crear el seguimiento",
        errorId,
      },
      { status: 500 }
    );
  }
}
    