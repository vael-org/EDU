-- Netherlands market: euro prices, Dutch language, iDEAL.
-- Additive only: legacy values (USD, MMK, MY, KBZPAY, BANK_TRANSFER, ...) and columns stay, unused.

-- AlterEnum
ALTER TYPE "Locale" ADD VALUE 'NL';

-- AlterEnum
ALTER TYPE "Currency" ADD VALUE 'EUR';

-- AlterEnum
ALTER TYPE "PaymentProvider" ADD VALUE 'IDEAL';

-- AlterTable
ALTER TABLE "Category" ADD COLUMN "nameNl" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Course" ADD COLUMN "priceEur" INTEGER NOT NULL DEFAULT 0;

-- Backfill so existing local rows stay usable: euro cents from the old USD cents, Dutch names from English.
UPDATE "Course" SET "priceEur" = "priceUsd";
UPDATE "Category" SET "nameNl" = "nameEn";
