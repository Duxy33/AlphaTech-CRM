-- One invoice per quotation. SQLite treats NULLs as distinct, so invoices that
-- are not raised from a quotation are unaffected.
CREATE UNIQUE INDEX "Invoice_quotationId_key" ON "Invoice"("quotationId");
