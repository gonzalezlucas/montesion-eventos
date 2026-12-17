-- Alimentación especial
ALTER TABLE "events" ADD COLUMN "has_special_diets" BOOLEAN;
ALTER TABLE "guests" ADD COLUMN "diet_types" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "guests" ADD COLUMN "diet_notes" TEXT;
