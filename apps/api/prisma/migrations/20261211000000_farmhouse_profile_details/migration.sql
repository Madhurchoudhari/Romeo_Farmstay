-- Farmhouse profile enrichment: beds, property type, highlights, food, host,
-- location info, best-for tags, seasonal tag, FAQs
ALTER TABLE "farmhouses"
  ADD COLUMN "beds" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "property_type" VARCHAR(30),
  ADD COLUMN "highlights" JSONB,
  ADD COLUMN "food_info" JSONB,
  ADD COLUMN "host_info" JSONB,
  ADD COLUMN "location_info" JSONB,
  ADD COLUMN "best_for" JSONB,
  ADD COLUMN "seasonal_tag" VARCHAR(60),
  ADD COLUMN "faqs" JSONB;
