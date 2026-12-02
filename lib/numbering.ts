import type { Prisma } from "@prisma/client";

export type DocumentKind = "quotation" | "invoice" | "po";

/**
 * Allocates the next document number for a tenant.
 *
 * One descending lookup replaces the old scan of every sequence number, so a
 * create costs a single indexed query. Numbers are zero-padded, which makes
 * descending lexicographic order equal to numeric order. Uniqueness is still
 * guaranteed by the (businessId, number) unique constraint, so a concurrent
 * caller that loses the race fails instead of writing a duplicate.
 */
export async function nextDocumentNumber(
  tx: Prisma.TransactionClient,
  businessId: string,
  prefix: string,
  kind: DocumentKind
): Promise<string> {
  // PostgreSQL transactions run concurrently at READ COMMITTED, so two callers
  // can read the same highest number. A transaction-scoped advisory lock keyed
  // by tenant and prefix serialises allocation without locking unrelated work.
  // SQLite serialises writers already, so the lock is only needed there.
  if ((process.env.DATABASE_URL ?? "").startsWith("postgres")) {
    await tx.$queryRawUnsafe(
      "SELECT pg_advisory_xact_lock(hashtext($1::text))::text AS locked",
      `number:${businessId}:${prefix}`
    );
  }

  const year = new Date().getFullYear();
  const startsWith = `${prefix}-${year}-`;
  const query = {
    where: { businessId, number: { startsWith } },
    orderBy: { number: "desc" as const },
    select: { number: true },
  };

  const last =
    kind === "quotation"
      ? await tx.quotation.findFirst(query)
      : kind === "invoice"
        ? await tx.invoice.findFirst(query)
        : await tx.purchaseOrder.findFirst(query);

  const lastSeq = last ? Number.parseInt(last.number.slice(startsWith.length), 10) : 0;
  const next = Number.isFinite(lastSeq) && lastSeq > 0 ? lastSeq + 1 : 1;
  if (next > 9999) return `${prefix}-${year}-${Date.now().toString().slice(-4)}`;
  return `${startsWith}${String(next).padStart(4, "0")}`;
}
