
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";

export function normalizeResponsibleName(name: string) {
  return name
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const nameSchema = z
  .string()
  .trim()
  .min(3, "El nombre debe tener al menos 3 caracteres")
  .max(100, "El nombre no puede superar 100 caracteres")
  .transform((value) => value.replace(/\s+/g, " "))
  .refine(
    (value) => value.length >= 3,
    "El nombre debe tener al menos 3 caracteres"
  )
  .refine(
    (value) => normalizeResponsibleName(value).length <= 150,
    "El nombre normalizado es demasiado largo"
  );

const roleSchema = z
  .string()
  .trim()
  .min(2, "El cargo debe tener al menos 2 caracteres")
  .max(80, "El cargo no puede superar 80 caracteres");

export const commercialResponsibleCreateSchema = z
  .object({
    name: nameSchema,
    role: roleSchema,
  })
  .strict();

export const commercialResponsibleUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    role: roleSchema.optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    { message: "No se proporcionaron cambios" }
  );

export const commercialResponsibleSelect = {
  id: true,
  name: true,
  role: true,
  active: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CommercialResponsibleSelect;

export function isResponsibleDuplicate(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}
