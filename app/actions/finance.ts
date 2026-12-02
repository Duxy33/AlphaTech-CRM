"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { guardActive } from "@/lib/guard";
import { text, date, oneOf, currencyOr } from "@/lib/form";
import { logAudit, notify } from "@/lib/audit";
import { toCents, num, isSupportedCurrency } from "@/lib/money";
import { runAutomations } from "@/lib/automation";
import { outstandingCents } from "@/lib/finance";
import { nextDocumentNumber } from "@/lib/numbering";

const EXPENSE_CATEGORIES = [
  "MATERIALS",
  "LABOUR",
  "TRANSPORT",
  "EQUIPMENT",
  "SUBCONTRACTOR",
  "OVERHEADS",
  "OTHER",
] as const;
const PAYMENT_METHOD_VALUES = [
  "CASH",
  "ECOCASH",
  "ONEMONEY",
  "INNBUCKS",
  "BANK_TRANSFER",
  "CARD",
  "OTHER",
] as const;
const PO_STATUSES = ["DRAFT", "ORDERED", "RECEIVED", "CANCELLED"] as const;

type LineItem = { description: string; quantity: number; unitPriceCents: number; totalCents: number; sortOrder: number };

function parseItems(fd: FormData): LineItem[] {
  const descriptions = fd.getAll("itemDescription").map((v) => String(v).trim());
  const quantities = fd.getAll("itemQty");
  const prices = fd.getAll("itemPrice");

  const items: LineItem[] = [];
  descriptions.forEach((description, index) => {
    if (!description) return;
    const quantity = Math.max(0, num(quantities[index], 0));
    const unitPriceCents = toCents(String(prices[index] ?? "0"));
    if (quantity <= 0 || unitPriceCents < 0) return;
    items.push({
      description: description.slice(0, 200),
      quantity,
      unitPriceCents,
      totalCents: Math.round(quantity * unitPriceCents),
      sortOrder: items.length,
    });
  });
  return items;
}

function totals(items: LineItem[], discountCents: number, taxRate: number) {
  const subtotalCents = items.reduce((s, i) => s + i.totalCents, 0);
  const safeDiscount = Math.min(Math.max(0, discountCents), subtotalCents);
  const taxable = subtotalCents - safeDiscount;
  const taxCents = Math.round((taxable * Math.max(0, Math.min(100, taxRate))) / 100);
  return { subtotalCents, discountCents: safeDiscount, taxCents, totalCents: taxable + taxCents };
}



/* ------------------------------------------------------------------ quotes */

export async function createQuotation(formData: FormData) {
  const tenant = await guardActive("finance.quote");
  const items = parseItems(formData);
  if (items.length === 0) redirect("/app/quotations?error=items");

  const customerId = text(formData, "customerId", 40) || null;
  if (customerId) {
    const customer = await prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.business.id } });
    if (!customer) redirect("/app/quotations?error=customer");
  }
  const leadId = text(formData, "leadId", 40) || null;
  if (leadId) {
    const lead = await prisma.lead.findFirst({ where: { id: leadId, businessId: tenant.business.id } });
    if (!lead) redirect("/app/quotations?error=lead");
  }

  const t = totals(items, toCents(formData.get("discount")), tenant.business.taxRate);

  const quotation = await prisma.$transaction(async (tx) => {
    const created = await tx.quotation.create({
      data: {
        businessId: tenant.business.id,
        number: await nextDocumentNumber(tx, tenant.business.id, tenant.business.quotePrefix || "QT", "quotation"),
        customerId,
        leadId,
        status: "DRAFT",
        validUntil: date(formData, "validUntil"),
        currency: currencyOr(formData, "currency", tenant.business.baseCurrency),
        ...t,
        notes: text(formData, "notes", 2000) || null,
        terms: text(formData, "terms", 2000) || null,
        template: text(formData, "template", 40) || "standard",
        createdById: tenant.user.id,
        items: { create: items },
      },
    });

    await tx.auditLog.create({
      data: {
        businessId: tenant.business.id,
        userId: tenant.user.id,
        actorName: tenant.user.name,
        action: "quotation.created",
        entityType: "quotation",
        entityId: created.id,
        metadata: JSON.stringify({ number: created.number, totalCents: created.totalCents, currency: created.currency }),
      },
    });

    return created;
  });

  revalidatePath("/app/quotations");
  redirect(`/app/quotations/${quotation.id}`);
}

export async function updateQuotationStatus(formData: FormData) {
  const tenant = await guardActive("finance.quote");
  const id = text(formData, "id", 40);
  const status = text(formData, "status", 20);
  const quotation = await prisma.quotation.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!quotation) redirect("/app/quotations");
  if (!["DRAFT", "SENT", "ACCEPTED", "DECLINED", "EXPIRED"].includes(status)) redirect("/app/quotations");

  await prisma.quotation.update({
    where: { id: quotation.id },
    data: { status, acceptedAt: status === "ACCEPTED" ? new Date() : quotation.acceptedAt },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: `quotation.${status.toLowerCase()}`,
    entityType: "quotation",
    entityId: quotation.id,
  });

  if (status === "ACCEPTED") {
    await notify({
      businessId: tenant.business.id,
      title: `Quotation ${quotation.number} accepted`,
      body: "Create the job and prepare the invoice.",
      type: "SUCCESS",
      href: `/app/quotations/${quotation.id}`,
    });
    await runAutomations({
      businessId: tenant.business.id,
      trigger: "QUOTE_ACCEPTED",
      entityType: "quotation",
      entityId: quotation.id,
      context: { status, totalCents: quotation.totalCents },
    });
  }

  revalidatePath(`/app/quotations/${quotation.id}`);
  revalidatePath("/app/quotations");
}

export async function quotationToInvoice(formData: FormData) {
  const tenant = await guardActive("finance.manage");
  const id = text(formData, "id", 40);
  const quotation = await prisma.quotation.findFirst({
    where: { id, businessId: tenant.business.id },
    include: { items: true, customer: true },
  });
  if (!quotation) redirect("/app/quotations");
  if (quotation.status !== "ACCEPTED") redirect(`/app/quotations/${quotation.id}?error=notaccepted`);

  // One invoice per quotation: a repeat submit, double click or retry must not
  // raise a second invoice and double the recorded revenue.
  const existingInvoice = await prisma.invoice.findFirst({
    where: { businessId: tenant.business.id, quotationId: quotation.id },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (existingInvoice) redirect(`/app/invoices/${existingInvoice.id}`);

  const dueDays = Math.max(0, num(formData.get("dueDays"), 14));

  let invoice;
  try {
    invoice = await prisma.$transaction(async (tx) => {
    const created = await tx.invoice.create({
      data: {
        businessId: tenant.business.id,
        number: await nextDocumentNumber(tx, tenant.business.id, tenant.business.invoicePrefix || "INV", "invoice"),
        customerId: quotation.customerId,
        jobId: quotation.jobId,
        quotationId: quotation.id,
        status: "SENT",
        issueDate: new Date(),
        dueDate: new Date(Date.now() + dueDays * 86_400_000),
        currency: quotation.currency,
        subtotalCents: quotation.subtotalCents,
        taxCents: quotation.taxCents,
        discountCents: quotation.discountCents,
        totalCents: quotation.totalCents,
        notes: quotation.notes,
        items: {
          create: quotation.items.map((i) => ({
            description: i.description,
            quantity: i.quantity,
            unitPriceCents: i.unitPriceCents,
            totalCents: i.totalCents,
            sortOrder: i.sortOrder,
          })),
        },
      },
    });

    await tx.auditLog.create({
      data: {
        businessId: tenant.business.id,
        userId: tenant.user.id,
        actorName: tenant.user.name,
        action: "invoice.created_from_quotation",
        entityType: "invoice",
        entityId: created.id,
        metadata: JSON.stringify({ quotationId: quotation.id, totalCents: created.totalCents, currency: created.currency }),
      },
    });

      return created;
    });
  } catch (error) {
    // The unique index on quotationId settles a concurrent double submit: the
    // loser opens the invoice the winner created instead of creating another.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await prisma.invoice.findFirst({
        where: { businessId: tenant.business.id, quotationId: quotation.id },
        select: { id: true },
      });
      if (existing) redirect(`/app/invoices/${existing.id}`);
    }
    throw error;
  }

  revalidatePath("/app/invoices");
  redirect(`/app/invoices/${invoice.id}`);
}

export async function quotationToJob(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const id = text(formData, "id", 40);
  const quotation = await prisma.quotation.findFirst({
    where: { id, businessId: tenant.business.id },
    include: { customer: true },
  });
  if (!quotation) redirect("/app/quotations");

  const job = await prisma.job.create({
    data: {
      businessId: tenant.business.id,
      title: `${quotation.customer?.name ?? "Customer"} — ${quotation.number}`,
      description: quotation.notes,
      customerId: quotation.customerId,
      leadId: quotation.leadId,
      status: "SCHEDULED",
      priority: "NORMAL",
      scheduledStart: date(formData, "scheduledStart"),
      contractValueCents: quotation.totalCents,
      currency: quotation.currency,
      managerId: tenant.user.id,
    },
  });

  await prisma.quotation.update({ where: { id: quotation.id }, data: { jobId: job.id } });
  // If the invoice was raised before the job existed, attach it now so job
  // profitability includes this revenue.
  await prisma.invoice.updateMany({
    where: { businessId: tenant.business.id, quotationId: quotation.id, jobId: null },
    data: { jobId: job.id },
  });
  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "job.created_from_quotation",
    entityType: "job",
    entityId: job.id,
    metadata: { quotationId: quotation.id },
  });

  revalidatePath("/app/jobs");
  redirect(`/app/jobs/${job.id}`);
}

/* ---------------------------------------------------------------- invoices */

export async function createInvoice(formData: FormData) {
  const tenant = await guardActive("finance.manage");
  const items = parseItems(formData);
  if (items.length === 0) redirect("/app/invoices?error=items");

  const customerId = text(formData, "customerId", 40) || null;
  if (customerId) {
    const customer = await prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.business.id } });
    if (!customer) redirect("/app/invoices?error=customer");
  }
  const jobId = text(formData, "jobId", 40) || null;
  if (jobId) {
    const job = await prisma.job.findFirst({ where: { id: jobId, businessId: tenant.business.id } });
    if (!job) redirect("/app/invoices?error=job");
  }

  const t = totals(items, toCents(formData.get("discount")), tenant.business.taxRate);
  const dueDate = date(formData, "dueDate") ?? new Date(Date.now() + 14 * 86_400_000);
  const status = text(formData, "status", 20) === "DRAFT" ? "DRAFT" : "SENT";

  const invoice = await prisma.$transaction(async (tx) => {
    const created = await tx.invoice.create({
      data: {
        businessId: tenant.business.id,
        number: await nextDocumentNumber(tx, tenant.business.id, tenant.business.invoicePrefix || "INV", "invoice"),
        customerId,
        jobId,
        status,
        issueDate: new Date(),
        dueDate,
        currency: currencyOr(formData, "currency", tenant.business.baseCurrency),
        ...t,
        notes: text(formData, "notes", 2000) || null,
        items: { create: items },
      },
    });

    await tx.auditLog.create({
      data: {
        businessId: tenant.business.id,
        userId: tenant.user.id,
        actorName: tenant.user.name,
        action: "invoice.created",
        entityType: "invoice",
        entityId: created.id,
        metadata: JSON.stringify({ number: created.number, totalCents: created.totalCents, currency: created.currency, status }),
      },
    });

    return created;
  });

  revalidatePath("/app/invoices");
  revalidatePath("/app/dashboard");
  redirect(`/app/invoices/${invoice.id}`);
}

export async function markInvoiceSent(formData: FormData) {
  const tenant = await guardActive("finance.manage");
  const id = text(formData, "id", 40);
  const invoice = await prisma.invoice.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!invoice) redirect("/app/invoices");
  if (invoice.status !== "DRAFT") redirect(`/app/invoices/${invoice.id}`);

  await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      status: "SENT",
      issueDate: new Date(),
      dueDate: invoice.dueDate ?? new Date(Date.now() + 14 * 86_400_000),
    },
  });
  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "invoice.sent",
    entityType: "invoice",
    entityId: invoice.id,
  });
  revalidatePath(`/app/invoices/${invoice.id}`);
  revalidatePath("/app/invoices");
}

export async function voidInvoice(formData: FormData) {
  const tenant = await guardActive("finance.manage");
  const id = text(formData, "id", 40);
  const invoice = await prisma.invoice.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!invoice) redirect("/app/invoices");
  if (invoice.amountPaidCents > 0) redirect(`/app/invoices/${invoice.id}?error=paid`);

  await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "VOID" } });
  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "invoice.voided",
    entityType: "invoice",
    entityId: invoice.id,
  });
  revalidatePath(`/app/invoices/${invoice.id}`);
  revalidatePath("/app/invoices");
}

export async function recordPayment(formData: FormData) {
  const tenant = await guardActive("finance.manage");
  const invoiceId = text(formData, "invoiceId", 40);
  const amountCents = toCents(formData.get("amount"));

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, businessId: tenant.business.id },
    include: { customer: true },
  });
  if (!invoice) redirect("/app/payments?error=invoice");
  if (amountCents <= 0) redirect(`/app/payments?error=amount`);

  const remaining = outstandingCents(invoice);
  if (amountCents > remaining) redirect(`/app/payments?error=exceeds`);
  if (invoice.status === "VOID") redirect(`/app/payments?error=void`);

  const method = text(formData, "method", 20) || "CASH";
  const reference = text(formData, "reference", 120) || null;
  const receivedAt = date(formData, "receivedAt") ?? new Date();
  const agreedIncoming = text(formData, "amountTendered", 40);
  const rawRate = num(formData.get("exchangeRate"), 1);
  const exchangeRate = rawRate > 0 && rawRate <= 1_000_000 ? rawRate : 1;

  try {
    await prisma.$transaction(async (tx) => {
      // Re-read inside the transaction so concurrent payments cannot overpay.
      const fresh = await tx.invoice.findFirst({ where: { id: invoice.id, businessId: tenant.business.id } });
      if (!fresh) throw new Error("Invoice not found");
      const due = outstandingCents(fresh);
      if (amountCents > due) throw new Error("Payment exceeds the outstanding balance");

      await tx.payment.create({
        data: {
          businessId: tenant.business.id,
          invoiceId: fresh.id,
          customerId: fresh.customerId,
          amountCents,
          currency: fresh.currency,
          method,
          reference,
          receivedAt,
          confirmed: true,
          exchangeRate,
          notes: agreedIncoming ? `Tendered: ${agreedIncoming}` : null,
          recordedById: tenant.user.id,
        },
      });

      const paid = fresh.amountPaidCents + amountCents;
      await tx.invoice.update({
        where: { id: fresh.id },
        data: {
          amountPaidCents: paid,
          status: paid >= fresh.totalCents ? "PAID" : "PARTIALLY_PAID",
        },
      });

      await tx.auditLog.create({
        data: {
          businessId: tenant.business.id,
          userId: tenant.user.id,
          actorName: tenant.user.name,
          action: "payment.recorded",
          entityType: "payment",
          entityId: fresh.id,
          metadata: JSON.stringify({ invoice: fresh.number, amountCents, currency: fresh.currency, method, reference }),
        },
      });
    });
  } catch {
    redirect(`/app/payments?error=exceeds`);
  }

  await notify({
    businessId: tenant.business.id,
    title: `Payment recorded on ${invoice.number}`,
    body: `${tenant.user.name} recorded a ${method.replaceAll("_", " ").toLowerCase()} payment.`,
    type: "SUCCESS",
    href: `/app/invoices/${invoice.id}`,
  });

  await runAutomations({
    businessId: tenant.business.id,
    trigger: "PAYMENT_RECEIVED",
    entityType: "invoice",
    entityId: invoice.id,
    context: { amountCents, method, currency: invoice.currency },
  });

  revalidatePath("/app/payments");
  revalidatePath("/app/invoices");
  revalidatePath(`/app/invoices/${invoice.id}`);
  revalidatePath("/app/dashboard");
}

/* ---------------------------------------------------------------- expenses */

export async function createExpense(formData: FormData) {
  const tenant = await guardActive("finance.manage");
  const description = text(formData, "description", 200);
  const amountCents = toCents(formData.get("amount"));
  if (!description || amountCents <= 0) redirect("/app/expenses?error=required");

  const jobId = text(formData, "jobId", 40) || null;
  if (jobId) {
    const job = await prisma.job.findFirst({ where: { id: jobId, businessId: tenant.business.id } });
    if (!job) redirect("/app/expenses?error=job");
  }

  await prisma.expense.create({
    data: {
      businessId: tenant.business.id,
      jobId,
      category: oneOf(text(formData, "category", 30), EXPENSE_CATEGORIES, "MATERIALS"),
      description,
      amountCents,
      currency: currencyOr(formData, "currency", tenant.business.baseCurrency),
      date: date(formData, "date") ?? new Date(),
      vendor: text(formData, "vendor", 120) || null,
      paymentMethod: oneOf(text(formData, "paymentMethod", 30), PAYMENT_METHOD_VALUES, "CASH"),
      recordedById: tenant.user.id,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "expense.created",
    entityType: "expense",
    metadata: { amountCents, jobId },
  });

  revalidatePath("/app/expenses");
  revalidatePath("/app/reports");
  revalidatePath("/app/dashboard");
}

/* --------------------------------------------------------------- inventory */

export async function createInventoryItem(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const name = text(formData, "name", 120);
  const sku = text(formData, "sku", 60);
  if (!name || !sku) redirect("/app/inventory?error=required");

  const exists = await prisma.inventoryItem.findFirst({ where: { businessId: tenant.business.id, sku } });
  if (exists) redirect("/app/inventory?error=sku");

  await prisma.inventoryItem.create({
    data: {
      businessId: tenant.business.id,
      sku,
      name,
      category: text(formData, "category", 60) || "MATERIALS",
      unit: text(formData, "unit", 20) || "unit",
      quantityOnHand: num(formData.get("quantity"), 0),
      reorderLevel: num(formData.get("reorderLevel"), 0),
      unitCostCents: toCents(formData.get("unitCost")),
      currency: currencyOr(formData, "currency", tenant.business.baseCurrency),
      location: text(formData, "location", 120) || null,
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "inventory.created",
    entityType: "inventory",
    metadata: { sku },
  });

  revalidatePath("/app/inventory");
}

export async function adjustStock(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const id = text(formData, "id", 40);
  const delta = num(formData.get("delta"), 0);
  const item = await prisma.inventoryItem.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!item) redirect("/app/inventory");

  await prisma.inventoryItem.update({
    where: { id: item.id },
    data: { quantityOnHand: Math.max(0, item.quantityOnHand + delta) },
  });
  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "inventory.adjusted",
    entityType: "inventory",
    entityId: item.id,
    metadata: { delta, from: item.quantityOnHand },
  });
  revalidatePath("/app/inventory");
}

export async function createSupplier(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const name = text(formData, "name", 120);
  if (!name) redirect("/app/inventory?error=supplier");

  await prisma.supplier.create({
    data: {
      businessId: tenant.business.id,
      name,
      email: text(formData, "email", 160).toLowerCase() || null,
      phone: text(formData, "phone", 40) || null,
      address: text(formData, "address", 240) || null,
      category: text(formData, "category", 60) || null,
    },
  });
  revalidatePath("/app/inventory");
}

export async function createPurchaseOrder(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const supplierId = text(formData, "supplierId", 40) || null;
  if (supplierId) {
    const supplier = await prisma.supplier.findFirst({ where: { id: supplierId, businessId: tenant.business.id } });
    if (!supplier) redirect("/app/inventory?error=supplier");
  }

  const items = parseItems(formData);
  if (items.length === 0) redirect("/app/inventory?error=items");
  const totalCents = items.reduce((s, i) => s + i.totalCents, 0);

  await prisma.$transaction(async (tx) => {
    await tx.purchaseOrder.create({
      data: {
        businessId: tenant.business.id,
        number: await nextDocumentNumber(tx, tenant.business.id, "PO", "po"),
        supplierId,
        status: "DRAFT",
        expectedDate: date(formData, "expectedDate"),
        currency: currencyOr(formData, "currency", tenant.business.baseCurrency),
        totalCents,
        notes: text(formData, "notes", 1000) || null,
        items: {
          create: items.map((i) => ({
            description: i.description,
            quantity: i.quantity,
            unitCostCents: i.unitPriceCents,
            totalCents: i.totalCents,
          })),
        },
      },
    });
  });

  revalidatePath("/app/inventory");
}

export async function updatePurchaseOrderStatus(formData: FormData) {
  const tenant = await guardActive("ops.manage");
  const id = text(formData, "id", 40);
  const po = await prisma.purchaseOrder.findFirst({ where: { id, businessId: tenant.business.id } });
  if (!po) redirect("/app/inventory");
  const nextStatus = oneOf(
    text(formData, "status", 20),
    PO_STATUSES,
    po.status as (typeof PO_STATUSES)[number]
  );
  if (nextStatus === po.status) {
    revalidatePath("/app/inventory");
    return;
  }

  // Only a transition into RECEIVED moves stock, so a repeated submit cannot
  // double-count the same delivery.
  if (nextStatus === "RECEIVED") {
    // Claim the transition atomically: concurrent receipts of the same order
    // have one winner, and only the winner adds stock.
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.purchaseOrder.updateMany({
        where: { id: po.id, businessId: tenant.business.id, status: { not: "RECEIVED" } },
        data: { status: "RECEIVED" },
      });
      if (claimed.count === 0) return;

      const items = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: po.id } });
      for (const item of items) {
        const stock = await tx.inventoryItem.findFirst({
          where: { businessId: tenant.business.id, name: item.description },
        });
        if (stock) {
          await tx.inventoryItem.update({
            where: { id: stock.id },
            data: { quantityOnHand: { increment: item.quantity } },
          });
        }
      }
    });

    revalidatePath("/app/inventory");
    return;
  }

  await prisma.purchaseOrder.update({ where: { id: po.id }, data: { status: nextStatus } });
  revalidatePath("/app/inventory");
}

/* ------------------------------------------------------------ fx & reports */

export async function setExchangeRate(formData: FormData) {
  const tenant = await guardActive("finance.manage");
  const from = text(formData, "fromCurrency", 8);
  const rate = num(formData.get("rate"), 0);
  if (!from || !isSupportedCurrency(from) || rate <= 0 || from === tenant.business.baseCurrency) {
    redirect("/app/settings?error=rate");
  }

  await prisma.exchangeRate.create({
    data: {
      businessId: tenant.business.id,
      fromCurrency: from,
      toCurrency: tenant.business.baseCurrency,
      rate,
      source: "MANUAL",
      effectiveDate: date(formData, "effectiveDate") ?? new Date(),
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "exchange_rate.recorded",
    entityType: "exchange_rate",
    metadata: { from, to: tenant.business.baseCurrency, rate },
  });

  revalidatePath("/app/settings");
  revalidatePath("/app/reports");
}
