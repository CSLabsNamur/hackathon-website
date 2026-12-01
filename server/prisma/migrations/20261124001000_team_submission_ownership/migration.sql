-- AlterTable
ALTER TABLE "Submission" ADD COLUMN     "submittedById" TEXT,
ADD COLUMN     "teamId" TEXT,
ALTER COLUMN "participantId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "Submission_teamId_idx" ON "Submission"("teamId");

-- CreateIndex
CREATE INDEX "Submission_submittedById_idx" ON "Submission"("submittedById");

-- CreateIndex
CREATE UNIQUE INDEX "Submission_requestId_teamId_key" ON "Submission"("requestId", "teamId");

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "Participant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
