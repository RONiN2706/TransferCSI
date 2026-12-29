import { AbortMultipartUploadCommand, CreateMultipartUploadCommand } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { files } from "@/db/schema";
import { db, r2, Bucket, route, HttpError } from "@/lib/server";

const MiB = 1024 * 1024;
export const POST = route(async (req, userId) => {
  const { name, size, fingerprint } = await req.json();
  if (typeof name !== "string" || !name || typeof fingerprint !== "string" || !Number.isSafeInteger(size) || size <= 0 || size > 5 * 1024 * MiB)
    throw new HttpError(400, "Choose a file between 1 byte and 5 GiB");
  const where = and(eq(files.ownerId, userId), eq(files.fingerprint, fingerprint));
  const [old] = await db.select().from(files).where(where);
  if (old) return { id: old.id, partSize: old.partSize };

  const id = crypto.randomUUID();
  const { UploadId } = await r2.send(new CreateMultipartUploadCommand({ Bucket, Key: id }));
  const [row] = await db.insert(files).values({ id, ownerId: userId, name: name.slice(0, 255), size, fingerprint, uploadId: UploadId!, partSize: 8 * MiB })
    .onConflictDoNothing().returning();
  if (row) return { id, partSize: row.partSize };
  // Lost a race with an identical request
  await r2.send(new AbortMultipartUploadCommand({ Bucket, Key: id, UploadId }));
  const [winner] = await db.select().from(files).where(where);
  return { id: winner.id, partSize: winner.partSize };
});
