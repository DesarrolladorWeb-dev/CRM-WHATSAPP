-- AlterTable
ALTER TABLE "commercial_follow_ups" ADD COLUMN     "responsible_id" TEXT;

-- CreateTable
CREATE TABLE "commercial_responsibles" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "normalized_name" VARCHAR(150) NOT NULL,
    "role" VARCHAR(80) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "commercial_responsibles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "commercial_responsibles_normalized_name_key" ON "commercial_responsibles"("normalized_name");

-- CreateIndex
CREATE INDEX "commercial_responsibles_active_name_idx" ON "commercial_responsibles"("active", "name");

-- CreateIndex
CREATE INDEX "commercial_follow_ups_responsible_id_idx" ON "commercial_follow_ups"("responsible_id");

-- AddForeignKey
ALTER TABLE "commercial_follow_ups" ADD CONSTRAINT "commercial_follow_ups_responsible_id_fkey" FOREIGN KEY ("responsible_id") REFERENCES "commercial_responsibles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

