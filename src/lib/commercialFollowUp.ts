
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  requireAuth,
  hasPermission,
  type Permission,
} from "@/lib/auth";
import { connectToPostgres } from "@/lib/postgres";
import { dbUnavailableResponse } from "@/lib/demo";
import type { Prisma } from "@/generated/prisma/client";

export const commercialFollowUpInclude = {
  contact: {
    select: {
      id: true,
      name: true,
      phone: true,
      company: true,
      stage: true,
    },
  },
  createdBy: {
    select: {
      id: true,
      name: true,
    },
  },
  assignedTo: {
    select: {
      id: true,
      name: true,
    },
  },
  responsible: {
  select: {
    id: true,
    name: true,
    role: true,
    active: true,
  },
},
} satisfies Prisma.CommercialFollowUpInclude;

export const commercialFollowUpCreateSchema = z.object({
responsibleId: z.string().trim().min(1).max(200).optional(),
  contactId: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().max(2000).default(""),
  dueAt: z.iso.datetime({ offset: true }),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  assignedToId: z.string().trim().min(1).max(200).optional(),
}).strict();

export const commercialFollowUpUpdateSchema = z.object({
responsibleId: z.string().trim().min(1).max(200).optional(),
  title: z.string().trim().min(1).max(150).optional(),
  description: z.string().trim().max(2000).optional(),
  dueAt: z.iso.datetime({ offset: true }).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  status: z.enum(["pending", "completed", "cancelled"]).optional(),
  assignedToId: z.string().trim().min(1).max(200).optional(),
}).strict().refine(
  (data) => Object.keys(data).length > 0,
  { message: "No se proporcionaron cambios" }
);

export function commercialError(
  error: string,
  status: number
) {
  return NextResponse.json(
    { success: false, error },
    { status }
  );
}

export async function requireCommercialAccess(
  req: NextRequest,
  permission: Permission
) {
  const auth = await requireAuth(req);

  if ("error" in auth) {
    return { error: auth.error } as const;
  }

  if (!auth.payload.userId) {
    return {
      error: commercialError("Sesión inválida", 401),
    } as const;
  }

  const db = await connectToPostgres();

  if (!db) {
    return {
      error: dbUnavailableResponse(),
    } as const;
  }

  const user = await db.user.findUnique({
    where: { id: auth.payload.userId },
    select: {
      id: true,
      name: true,
      role: true,
    },
  });

  if (!user || !hasPermission(user.role, permission)) {
    return {
      error: commercialError("Permisos insuficientes", 403),
    } as const;
  }

  return {
    db,
    user,
    isAdmin: hasPermission(user.role, "admin"),
  } as const;
}

export function commercialVisibility(
  userId: string,
  isAdmin: boolean
): Prisma.CommercialFollowUpWhereInput {
  return isAdmin ? {} : { assignedToId: userId };
}
