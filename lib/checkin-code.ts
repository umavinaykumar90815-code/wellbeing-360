import { createHmac, timingSafeEqual } from "node:crypto";

export const CHECK_IN_CODE_BUCKET_MS = 60_000;

function getCheckInSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("AUTH_SECRET must be set to at least 32 bytes.");
  }
  return secret;
}

function codeForBucket(
  sessionId: string,
  pseudonymToken: string,
  bucket: number,
) {
  const digest = createHmac("sha256", getCheckInSecret())
    .update(`wellbeing360-checkin-v1\n${sessionId}\n${pseudonymToken}\n${bucket}`)
    .digest();

  return String(digest.readUInt32BE(0) % 1000).padStart(3, "0");
}

export function createCheckInCode(
  sessionId: string,
  pseudonymToken: string,
  timestamp = Date.now(),
) {
  const bucket = Math.floor(timestamp / CHECK_IN_CODE_BUCKET_MS);
  return codeForBucket(sessionId, pseudonymToken, bucket);
}

export function checkInCodeExpiresAt(timestamp = Date.now()) {
  return (
    (Math.floor(timestamp / CHECK_IN_CODE_BUCKET_MS) + 1) *
    CHECK_IN_CODE_BUCKET_MS
  );
}

export function verifyCheckInCode(
  sessionId: string,
  pseudonymToken: string,
  suppliedCode: string,
  timestamp = Date.now(),
) {
  if (!/^\d{3}$/.test(suppliedCode)) return false;

  const currentBucket = Math.floor(timestamp / CHECK_IN_CODE_BUCKET_MS);
  const supplied = Buffer.from(suppliedCode, "ascii");
  let valid = false;

  for (const bucket of [currentBucket, currentBucket - 1]) {
    const expected = Buffer.from(
      codeForBucket(sessionId, pseudonymToken, bucket),
      "ascii",
    );
    valid = timingSafeEqual(supplied, expected) || valid;
  }

  return valid;
}
