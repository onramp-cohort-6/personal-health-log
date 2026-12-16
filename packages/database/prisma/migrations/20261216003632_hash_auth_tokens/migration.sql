/*
  Warnings:

  - You are about to drop the column `token` on the `magic_links` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[token_hash]` on the table `magic_links` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `token_hash` to the `magic_links` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "magic_links_token_key";

-- AlterTable
ALTER TABLE "magic_links" DROP COLUMN "token",
ADD COLUMN     "token_hash" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "magic_links_token_hash_key" ON "magic_links"("token_hash");
