
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase, isDbConnected } from "@/lib/mongodb";
import { connectToPostgres } from "@/lib/postgres";
import { MessageModel } from "@/models/Message";
import { requireUserPermission } from "@/lib/auth";
import { dbUnavailableResponse } from "@/lib/demo";
import { captureException } from "@/lib/logger";
import { logger, motivo } from "@/lib/logger";

export async function GET(req: NextRequest) {
  const denied = await requireUserPermission(req, "read");
  if (denied) return denied;

  try {
    const pg = await connectToPostgres();
    const mongo = await connectToDatabase().catch(() => null);

    if (!pg || !mongo || !isDbConnected()) {
      return dbUnavailableResponse();
    }

    // Obtener únicamente los identificadores necesarios.
    const conversations = await pg.conversation.findMany({
      select: {
        id: true,
        contactId: true,
      },
    });

    if (conversations.length === 0) {
      return NextResponse.json({
        success: true,
        data: {},
      });
    }

    const conversationIds = conversations.map(
      (conversation) => conversation.id
    );

    const contactByConversation = new Map(
      conversations.map((conversation) => [
        conversation.id,
        conversation.contactId,
      ])
    );

    const now = new Date();

    // Consultar la última fecha registrada sin descargar
    // el contenido ni los archivos de los mensajes.
    const activity = await MessageModel.aggregate<{
      _id: string;
      lastActivityAt: Date;
    }>([
      {
        $match: {
          conversationId: { $in: conversationIds },
          status: { $nin: ["failed", "pending", "sending"] },
          createdAt: {
            $type: "date",
            $lte: now,
          },
        },
      },
      {
        $group: {
          _id: "$conversationId",
          lastActivityAt: { $max: "$createdAt" },
        },
      },
    ]).option({ maxTimeMS: 5000 });

    // Un contacto puede tener varias conversaciones.
    // Conservar únicamente su fecha más reciente.
    const latestByContact = new Map<string, string>();

    for (const item of activity) {
      const contactId = contactByConversation.get(item._id);

      if (!contactId) continue;

      const date = new Date(item.lastActivityAt);

      if (!Number.isFinite(date.getTime())) continue;

      const isoDate = date.toISOString();
      const previous = latestByContact.get(contactId);

      if (!previous || isoDate > previous) {
        latestByContact.set(contactId, isoDate);
      }
    }

    return NextResponse.json(
      {
        success: true,
        data: Object.fromEntries(latestByContact),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const errorId = captureException(error, {
      route: "/api/contacts/follow-up",
      method: "GET",
    });

    logger.error("Error al consultar seguimiento comercial", {
      motivo: motivo(error),
    });

    return NextResponse.json(
      {
        success: false,
        error: "No se pudo obtener la actividad comercial",
        errorId,
      },
      { status: 500 }
    );
  }
}
