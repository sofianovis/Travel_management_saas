-- Rooms by hotel (phase 2, piece 7, step A).
--
-- * Until now a pilgrim had one room number for the whole trip. Makkah and
--   Madinah are two hotels: each stay now has its own rooms, and a pilgrim one
--   place at most in each.
-- * The numbers already typed are kept: people who shared one share a room in
--   every hotel of their programme, with that number. A programme without a
--   hotel gets its stay in Makkah, which every Umrah has.

-- CreateTable
CREATE TABLE "UmrahRoom" (
    "id" TEXT NOT NULL,
    "stayId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "roomType" TEXT NOT NULL,
    "number" TEXT,

    CONSTRAINT "UmrahRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UmrahRoomPlace" (
    "stayId" TEXT NOT NULL,
    "pilgrimId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,

    CONSTRAINT "UmrahRoomPlace_pkey" PRIMARY KEY ("stayId","pilgrimId")
);

-- CreateIndex
CREATE UNIQUE INDEX "UmrahRoom_stayId_position_key" ON "UmrahRoom"("stayId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "UmrahRoom_stayId_number_key" ON "UmrahRoom"("stayId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "UmrahRoom_id_stayId_key" ON "UmrahRoom"("id", "stayId");

-- CreateIndex
CREATE INDEX "UmrahRoomPlace_roomId_idx" ON "UmrahRoomPlace"("roomId");

-- CreateIndex
CREATE INDEX "UmrahRoomPlace_pilgrimId_idx" ON "UmrahRoomPlace"("pilgrimId");

-- AddForeignKey
ALTER TABLE "UmrahRoom" ADD CONSTRAINT "UmrahRoom_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "UmrahStay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UmrahRoomPlace" ADD CONSTRAINT "UmrahRoomPlace_roomId_stayId_fkey" FOREIGN KEY ("roomId", "stayId") REFERENCES "UmrahRoom"("id", "stayId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UmrahRoomPlace" ADD CONSTRAINT "UmrahRoomPlace_pilgrimId_fkey" FOREIGN KEY ("pilgrimId") REFERENCES "Pilgrim"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Same list as ROOM_TYPES in src/umrah/dto/umrah.dto.ts (db-guards.spec.ts compares them).
ALTER TABLE "UmrahRoom" ADD CONSTRAINT "UmrahRoom_roomType_check"
  CHECK ("roomType" IN ('quint', 'quad', 'triple', 'double', 'single'));

INSERT INTO "UmrahStay" ("id", "packageId", "position", "city")
SELECT gen_random_uuid()::text, p."packageId", 0, 'makkah'
FROM "Pilgrim" p
WHERE btrim(p."roomNumber") <> ''
  AND NOT EXISTS (SELECT 1 FROM "UmrahStay" s WHERE s."packageId" = p."packageId")
GROUP BY p."packageId";

-- A room's type is the one its beds were sold as.
INSERT INTO "UmrahRoom" ("id", "stayId", "position", "roomType", "number")
SELECT gen_random_uuid()::text, s."id",
  row_number() OVER (PARTITION BY s."id" ORDER BY length(r."number"), r."number"),
  r."roomType", r."number"
FROM (
  SELECT "packageId", btrim("roomNumber") AS "number",
    coalesce(min("roomType") FILTER (WHERE "kind" IN ('adult', 'child_bed')), min("roomType")) AS "roomType"
  FROM "Pilgrim"
  WHERE btrim("roomNumber") <> ''
  GROUP BY 1, 2
) r
JOIN "UmrahStay" s ON s."packageId" = r."packageId";

INSERT INTO "UmrahRoomPlace" ("stayId", "pilgrimId", "roomId")
SELECT s."id", p."id", r."id"
FROM "Pilgrim" p
JOIN "UmrahStay" s ON s."packageId" = p."packageId"
JOIN "UmrahRoom" r ON r."stayId" = s."id" AND r."number" = btrim(p."roomNumber");

-- AlterTable
ALTER TABLE "Pilgrim" DROP COLUMN "roomNumber";
