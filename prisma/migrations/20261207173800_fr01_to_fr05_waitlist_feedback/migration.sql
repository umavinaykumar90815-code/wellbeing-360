ALTER TYPE "RegistrationStatus" RENAME VALUE 'CONFIRMED' TO 'REGISTERED';

CREATE TYPE "FeedbackFocusTag" AS ENUM (
    'ACCESSIBILITY',
    'TIMING',
    'LOCATION',
    'FACILITATOR',
    'CONTENT',
    'COMMUNICATION',
    'OTHER'
);

ALTER TABLE "Feedback"
DROP CONSTRAINT "Feedback_activitySessionId_fkey";

ALTER TABLE "Feedback"
ALTER COLUMN "activitySessionId" DROP NOT NULL;

ALTER TABLE "Feedback"
ADD COLUMN "focusTags" "FeedbackFocusTag"[] NOT NULL DEFAULT ARRAY[]::"FeedbackFocusTag"[],
ADD COLUMN "comments" TEXT;

ALTER TABLE "Feedback"
ADD CONSTRAINT "Feedback_activitySessionId_fkey"
FOREIGN KEY ("activitySessionId") REFERENCES "ActivitySession"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
