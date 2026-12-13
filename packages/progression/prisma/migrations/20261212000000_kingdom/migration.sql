CREATE TABLE "KingdomBag" (
  "profileId" UUID PRIMARY KEY REFERENCES "PlayerProfile"("id") ON DELETE CASCADE,
  "marks" INTEGER NOT NULL DEFAULT 12 CHECK ("marks" >= 0),
  "fish" INTEGER NOT NULL DEFAULT 0 CHECK ("fish" >= 0),
  "shard" INTEGER NOT NULL DEFAULT 0 CHECK ("shard" >= 0),
  "mint" INTEGER NOT NULL DEFAULT 1 CHECK ("mint" >= 0),
  "tonic" INTEGER NOT NULL DEFAULT 0 CHECK ("tonic" >= 0),
  "charm" INTEGER NOT NULL DEFAULT 0 CHECK ("charm" >= 0),
  "grotto" INTEGER NOT NULL DEFAULT -1,
  "vault" INTEGER NOT NULL DEFAULT -1,
  "swiftUntil" TIMESTAMPTZ(3)
);
