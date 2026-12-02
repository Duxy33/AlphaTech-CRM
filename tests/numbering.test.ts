import test from "node:test";
import assert from "node:assert/strict";
import { nextDocumentNumber, type DocumentKind } from "../lib/numbering";

const YEAR = new Date().getFullYear();

function fakeTx(kind: DocumentKind, lastNumber: string | null) {
  let queries = 0;
  let seen: Record<string, unknown> | undefined;
  const findFirst = async (args: Record<string, unknown>) => {
    queries += 1;
    seen = args;
    return lastNumber ? { number: lastNumber } : null;
  };
  const model = { findFirst };
  return {
    tx: { quotation: model, invoice: model, purchaseOrder: model } as never,
    get queries() {
      return queries;
    },
    get seen() {
      return seen;
    },
  };
}

test("numbering: first document of the year is 0001 and costs one query", async () => {
  const fake = fakeTx("quotation", null);
  const number = await nextDocumentNumber(fake.tx, "biz_1", "QT", "quotation");
  assert.equal(number, `QT-${YEAR}-0001`);
  assert.equal(fake.queries, 1);
});

test("numbering: increments the highest existing number", async () => {
  const fake = fakeTx("quotation", `QT-${YEAR}-0007`);
  assert.equal(await nextDocumentNumber(fake.tx, "biz_1", "QT", "quotation"), `QT-${YEAR}-0008`);
  assert.equal(fake.queries, 1);
});

test("numbering: keeps zero padding past 99", async () => {
  const fake = fakeTx("invoice", `INV-${YEAR}-0099`);
  assert.equal(await nextDocumentNumber(fake.tx, "biz_1", "INV", "invoice"), `INV-${YEAR}-0100`);
});

test("numbering: reads the model that matches the document kind", async () => {
  const fake = fakeTx("invoice", null);
  assert.equal(await nextDocumentNumber(fake.tx, "biz_1", "INV", "invoice"), `INV-${YEAR}-0001`);
  assert.equal(fake.queries, 1);
  // The lookup is scoped to the tenant, prefix and current year.
  const where = (fake.seen as { where: { businessId: string; number: { startsWith: string } } }).where;
  assert.equal(where.businessId, "biz_1");
  assert.equal(where.number.startsWith, `INV-${YEAR}-`);
});

test("numbering: ignores a malformed stored number instead of emitting NaN", async () => {
  const fake = fakeTx("quotation", `QT-${YEAR}-draft`);
  assert.equal(await nextDocumentNumber(fake.tx, "biz_1", "QT", "quotation"), `QT-${YEAR}-0001`);
});
