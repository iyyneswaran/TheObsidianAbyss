ALTER TABLE "PlayerProfile"
  ADD COLUMN "eggs" INTEGER NOT NULL DEFAULT 0 CHECK ("eggs" >= 0),
  ADD COLUMN "dryWins" INTEGER NOT NULL DEFAULT 0 CHECK ("dryWins" BETWEEN 0 AND 4);

CREATE TABLE "Companion" (
  "profileId" UUID NOT NULL REFERENCES "PlayerProfile"("id") ON DELETE CASCADE,
  "kind" VARCHAR(12) NOT NULL CHECK ("kind" IN ('dragon','phoenix','spirit','wolf')),
  "name" VARCHAR(16) NOT NULL,
  "color" VARCHAR(12) NOT NULL DEFAULT 'gold' CHECK ("color" IN ('gold','mint','lilac','rose')),
  "evolved" BOOLEAN NOT NULL DEFAULT FALSE,
  "active" BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY ("profileId","kind")
);
CREATE UNIQUE INDEX "one_active_companion" ON "Companion" ("profileId") WHERE "active";
