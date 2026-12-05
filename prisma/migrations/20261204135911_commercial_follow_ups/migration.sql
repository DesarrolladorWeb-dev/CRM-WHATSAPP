-- CreateEnum
CREATE TYPE "CommercialFollowUpPriority" AS ENUM ('low', 'medium', 'high');

-- CreateEnum
CREATE TYPE "CommercialFollowUpStatus" AS ENUM ('pending', 'completed', 'cancelled');

-- CreateTable
CREATE TABLE "commercial_follow_ups" (
    "id" TEXT NOT NULL,
    "contact_id" TEXT NOT NULL,
    "created_by_id" TEXT,
    "assigned_to_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "priority" "CommercialFollowUpPriority" NOT NULL DEFAULT 'medium',
    "status" "CommercialFollowUpStatus" NOT NULL DEFAULT 'pending',
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "commercial_follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "commercial_follow_ups_contact_id_idx" ON "commercial_follow_ups"("contact_id");

-- CreateIndex
CREATE INDEX "commercial_follow_ups_created_by_id_idx" ON "commercial_follow_ups"("created_by_id");

-- CreateIndex
CREATE INDEX "commercial_follow_ups_status_due_at_idx" ON "commercial_follow_ups"("status", "due_at");

-- CreateIndex
CREATE INDEX "commercial_follow_ups_assigned_to_id_status_due_at_idx" ON "commercial_follow_ups"("assigned_to_id", "status", "due_at");

-- AddForeignKey
ALTER TABLE "commercial_follow_ups" ADD CONSTRAINT "commercial_follow_ups_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commercial_follow_ups" ADD CONSTRAINT "commercial_follow_ups_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commercial_follow_ups" ADD CONSTRAINT "commercial_follow_ups_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

