/**
 * AlphaTech Contractor CRM — demo seed.
 *
 * Creates three independent workspaces so tenant isolation can be verified by
 * signing in as different members. All amounts are integer minor units.
 * Demo reviews are flagged `isDemo` and public-site testimonials are labelled
 * illustrative — no verified customer claims are invented.
 */
import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";

const prisma = new PrismaClient();

// Never commit a demo password. Set SEED_PASSWORD for a known value; otherwise a
// random one is generated and printed once when the seed runs.
const PASSWORD = process.env.SEED_PASSWORD?.trim() || randomBytes(12).toString("base64url");

function hash(password: string) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64);
  return `s2$${salt.toString("hex")}$${key.toString("hex")}`;
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const daysAhead = (n: number) => new Date(Date.now() + n * 86_400_000);
const monthOffset = (offset: number, day = 5) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + offset, day, 10, 0, 0);
};

type Item = { description: string; quantity: number; unitPriceCents: number };

function buildTotals(items: Item[], taxRate: number) {
  const subtotalCents = items.reduce((s, i) => s + Math.round(i.quantity * i.unitPriceCents), 0);
  const taxCents = Math.round((subtotalCents * taxRate) / 100);
  return { subtotalCents, taxCents, discountCents: 0, totalCents: subtotalCents + taxCents };
}

async function reset() {
  const businesses = await prisma.business.findMany({
    where: { slug: { in: ["hillside-builders", "mavambo-plumbing", "zambezi-solar"] } },
    select: { id: true },
  });
  const ids = businesses.map((b) => b.id);
  if (ids.length) {
    await prisma.invitation.deleteMany({ where: { businessId: { in: ids } } });
    await prisma.business.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.user.deleteMany({
    where: {
      email: {
        in: [
          "admin@alphatech.co.zw",
          "owner@alphatech.co.zw",
          "sales@alphatech.co.zw",
          "pm@alphatech.co.zw",
          "accounts@alphatech.co.zw",
        ],
      },
    },
  });
  await prisma.contactInquiry.deleteMany({});
}

async function main() {
  console.log("Resetting demo data…");
  await reset();

  const passwordHash = hash(PASSWORD);

  const [admin, owner, sales, pm, accounts] = await Promise.all([
    prisma.user.create({
      data: {
        name: "Nyasha Kaseke",
        email: "admin@alphatech.co.zw",
        passwordHash,
        platformRole: "SUPER_ADMIN",
        avatarColor: "#E0B15F",
        phone: "+263 77 100 0001",
      },
    }),
    prisma.user.create({
      data: {
        name: "Tarisai Moyo",
        email: "owner@alphatech.co.zw",
        passwordHash,
        avatarColor: "#7FC99A",
        phone: "+263 77 200 0002",
      },
    }),
    prisma.user.create({
      data: {
        name: "Blessing Sibanda",
        email: "sales@alphatech.co.zw",
        passwordHash,
        avatarColor: "#8AB4E8",
      },
    }),
    prisma.user.create({
      data: { name: "Farai Chuma", email: "pm@alphatech.co.zw", passwordHash, avatarColor: "#B99CE8" },
    }),
    prisma.user.create({
      data: { name: "Rudo Mutasa", email: "accounts@alphatech.co.zw", passwordHash, avatarColor: "#E09A8A" },
    }),
  ]);

  // ------------------------------------------------------------ workspace 1
  const hillside = await prisma.business.create({
    data: {
      name: "Hillside Builders",
      slug: "hillside-builders",
      industry: "construction",
      country: "ZW",
      baseCurrency: "USD",
      email: "accounts@hillsidebuilders.co.zw",
      phone: "+263 24 270 1188",
      address: "14 Josiah Chinamano Ave, Harare",
      taxRate: 15,
      targetCents: 1_200_000,
      logoColor: "#E0B15F",
    },
  });

  await prisma.membership.createMany({
    data: [
      { userId: owner.id, businessId: hillside.id, role: "OWNER" },
      { userId: sales.id, businessId: hillside.id, role: "SALESPERSON" },
      { userId: pm.id, businessId: hillside.id, role: "PROJECT_MANAGER" },
      { userId: accounts.id, businessId: hillside.id, role: "ACCOUNTANT" },
    ],
  });

  await prisma.subscription.create({
    data: {
      businessId: hillside.id,
      plan: "SCALE",
      status: "ACTIVE",
      seats: 30,
      priceCents: 14900,
      currency: "USD",
      currentPeriodEnd: daysAhead(22),
      trialEndsAt: daysAgo(60),
    },
  });

  await prisma.exchangeRate.createMany({
    data: [
      { businessId: hillside.id, fromCurrency: "ZiG", toCurrency: "USD", rate: 0.0385, effectiveDate: daysAgo(6), source: "MANUAL" },
      { businessId: hillside.id, fromCurrency: "ZAR", toCurrency: "USD", rate: 0.055, effectiveDate: daysAgo(6), source: "MANUAL" },
      { businessId: hillside.id, fromCurrency: "BWP", toCurrency: "USD", rate: 0.073, effectiveDate: daysAgo(20), source: "MANUAL" },
    ],
  });

  const customerSeeds = [
    { name: "Mavambo Properties", company: "Mavambo Property Holdings", phone: "+263 77 231 4410", email: "ops@mavambo.co.zw", city: "Harare", tags: "commercial, repeat" },
    { name: "Kestrel Cold Storage", company: "Kestrel Holdings", phone: "+263 71 884 2200", email: "facilities@kestrel.co.zw", city: "Harare", tags: "industrial" },
    { name: "Avondale Family Trust", company: null, phone: "+263 77 902 1177", email: "avondaletrust@gmail.com", city: "Harare", tags: "residential" },
    { name: "Eastgate Retail Park", company: "Eastgate Retail Ltd", phone: "+263 24 245 9900", email: "admin@eastgateretail.co.zw", city: "Harare", tags: "commercial" },
    { name: "Chisipite Schools Trust", company: "Chisipite Schools", phone: "+263 77 445 3321", email: "bursar@chisipite.ac.zw", city: "Harare", tags: "education, tender" },
    { name: "Borrowdale Brooke HOA", company: "Borrowdale Brooke Homeowners", phone: "+263 78 220 1145", email: "estate@brookehoa.co.zw", city: "Harare", tags: "estate, repeat" },
    { name: "Nyanga Lodge", company: "Nyanga Highlands Lodge", phone: "+263 77 660 2210", email: "gm@nyangalodge.co.zw", city: "Nyanga", tags: "hospitality" },
    { name: "Greendale Clinic", company: "Greendale Medical Centre", phone: "+263 71 330 7788", email: "admin@greendaleclinic.co.zw", city: "Harare", tags: "healthcare" },
  ];

  const customers = [];
  for (const c of customerSeeds) {
    customers.push(
      await prisma.customer.create({
        data: {
          businessId: hillside.id,
          name: c.name,
          company: c.company,
          phone: c.phone,
          email: c.email,
          city: c.city,
          tags: c.tags,
          country: "ZW",
        },
      })
    );
  }

  // ---- leads across every stage
  const leadSeeds = [
    { name: "Battery bank upgrade", customer: 1, stage: "NEGOTIATION", value: 29_100_00, prob: 80, source: "REFERRAL", category: "Structural repairs", owner: sales.id, close: 9 },
    { name: "Warehouse mezzanine", customer: 3, stage: "PROPOSAL", value: 48_500_00, prob: 65, source: "WEBSITE", category: "New build", owner: sales.id, close: 16 },
    { name: "Classroom block extension", customer: 4, stage: "PROPOSAL", value: 76_000_00, prob: 65, source: "REFERRAL", category: "Extensions", owner: owner.id, close: 21 },
    { name: "Estate perimeter wall", customer: 5, stage: "QUALIFIED", value: 32_400_00, prob: 45, source: "PHONE", category: "Concrete works", owner: sales.id, close: 28 },
    { name: "Lodge deck rebuild", customer: 6, stage: "QUALIFIED", value: 18_750_00, prob: 45, source: "WALK_IN", category: "Extensions", owner: pm.id, close: 35 },
    { name: "Clinic ramp compliance", customer: 7, stage: "CONTACTED", value: 6_400_00, prob: 25, source: "PHONE", category: "Structural repairs", owner: sales.id, close: 40 },
    { name: "Retail unit fit-out", customer: 3, stage: "NEW", value: 22_800_00, prob: 10, source: "WEBSITE", category: "New build", owner: owner.id, close: 44 },
    { name: "Boundary drainage", customer: 4, stage: "NEW", value: 9_950_00, prob: 10, source: "REFERRAL", category: "Site preparation", owner: sales.id, close: null },
    { name: "Kitchen renovation", customer: 2, stage: "WON", value: 12_400_00, prob: 100, source: "REFERRAL", category: "Extensions", owner: sales.id, close: -4 },
    { name: "Roof sheeting replacement", customer: 5, stage: "WON", value: 8_600_00, prob: 100, source: "PHONE", category: "Structural repairs", owner: pm.id, close: -12 },
    { name: "Carport steel structure", customer: 6, stage: "LOST", value: 15_200_00, prob: 0, source: "WEBSITE", category: "New build", owner: sales.id, close: -18 },
    { name: "Cold room floor repair", customer: 1, stage: "CONTACTED", value: 11_300_00, prob: 25, source: "REFERRAL", category: "Concrete works", owner: pm.id, close: 30 },
  ];

  const leads = [];
  for (const [index, l] of leadSeeds.entries()) {
    leads.push(
      await prisma.lead.create({
        data: {
          businessId: hillside.id,
          customerId: customers[l.customer].id,
          name: l.name,
          company: customers[l.customer].company ?? customers[l.customer].name,
          email: customers[l.customer].email,
          phone: customers[l.customer].phone,
          source: l.source,
          serviceCategory: l.category,
          description: `${l.category} enquiry logged from ${l.source.toLowerCase().replace("_", " ")}. Site visit completed, scope pending confirmation.`,
          valueCents: l.value,
          currency: "USD",
          stage: l.stage,
          probability: l.prob,
          ownerId: l.owner,
          expectedCloseAt: l.close === null ? null : l.close > 0 ? daysAhead(l.close) : daysAgo(-l.close),
          createdAt: daysAgo(40 - index * 3),
        },
      })
    );
  }

  // ---- projects + jobs
  const projectA = await prisma.project.create({
    data: {
      businessId: hillside.id,
      customerId: customers[3].id,
      name: "Eastgate unit 12 fit-out",
      description: "Retail shell to trading-ready unit: partitions, flooring, shopfront and services.",
      status: "ACTIVE",
      startDate: daysAgo(26),
      endDate: daysAhead(24),
      budgetCents: 48_500_00,
      currency: "USD",
      managerId: pm.id,
    },
  });

  const projectB = await prisma.project.create({
    data: {
      businessId: hillside.id,
      customerId: customers[5].id,
      name: "Brooke estate maintenance 2026",
      description: "Rolling maintenance contract for common areas and unit repairs.",
      status: "ACTIVE",
      startDate: daysAgo(120),
      endDate: daysAhead(240),
      budgetCents: 96_000_00,
      currency: "USD",
      managerId: owner.id,
    },
  });

  const jobSeeds = [
    { title: "Kestrel kitchen renovation", customer: 1, project: null, status: "IN_PROGRESS", progress: 62, value: 12_400_00, start: -6, priority: "HIGH" },
    { title: "Eastgate unit 12 partitions", customer: 3, project: projectA.id, status: "IN_PROGRESS", progress: 38, value: 28_900_00, start: -12, priority: "NORMAL" },
    { title: "Chisipite roof sheeting — block B", customer: 4, project: null, status: "SCHEDULED", progress: 0, value: 8_600_00, start: 4, priority: "URGENT" },
    { title: "Brooke drainage repairs", customer: 5, project: projectB.id, status: "SCHEDULED", progress: 0, value: 5_450_00, start: 9, priority: "NORMAL" },
    { title: "Avondale boundary wall", customer: 2, project: null, status: "COMPLETED", progress: 100, value: 9_100_00, start: -44, priority: "NORMAL" },
    { title: "Nyanga deck substructure", customer: 6, project: null, status: "ON_HOLD", progress: 25, value: 7_800_00, start: -20, priority: "LOW" },
  ];

  const jobs = [];
  for (const [i, j] of jobSeeds.entries()) {
    const created = await prisma.job.create({
      data: {
        businessId: hillside.id,
        customerId: customers[j.customer].id,
        projectId: j.project,
        title: j.title,
        description: "Scope agreed on site. Materials scheduled through the yard.",
        status: j.status,
        priority: j.priority,
        scheduledStart: daysAgo(-j.start),
        scheduledEnd: daysAgo(-j.start - 5),
        completedAt: j.status === "COMPLETED" ? daysAgo(40) : null,
        address: `${customers[j.customer].city}, Harare`,
        managerId: i % 2 === 0 ? pm.id : owner.id,
        contractValueCents: j.value,
        currency: "USD",
        progress: j.progress,
        createdAt: daysAgo(50 - i * 5),
      },
    });
    jobs.push(created);

    if (i < 3) {
      await prisma.task.createMany({
        data: [
          { businessId: hillside.id, jobId: created.id, title: "Confirm material delivery window", status: i === 0 ? "DONE" : "TODO", priority: "HIGH", dueAt: daysAhead(2), assignedToId: pm.id },
          { businessId: hillside.id, jobId: created.id, title: "Site photos for client update", status: "TODO", priority: "NORMAL", dueAt: daysAhead(3), assignedToId: pm.id },
        ],
      });
    }
  }

  // ---- quotations
  const quoteSeeds = [
    { customer: 3, status: "ACCEPTED", lead: 1, items: [{ description: "Mezzanine steel columns and beams", quantity: 1, unitPriceCents: 2_850_000 }, { description: "Decking panels, delivery and install", quantity: 42, unitPriceCents: 38_500 }], days: -18 },
    { customer: 4, status: "SENT", lead: 2, items: [{ description: "Classroom block shell — 4 rooms", quantity: 1, unitPriceCents: 5_200_000 }, { description: "Roof structure and sheeting", quantity: 1, unitPriceCents: 1_480_000 }], days: -9 },
    { customer: 5, status: "SENT", lead: 3, items: [{ description: "Perimeter wall — 210m blockwork", quantity: 210, unitPriceCents: 11_800 }, { description: "Gate piers and steel gate", quantity: 1, unitPriceCents: 620_000 }], days: -5 },
    { customer: 0, status: "DRAFT", lead: null, items: [{ description: "Cold room floor screed and sealant", quantity: 1, unitPriceCents: 890_000 }], days: -2 },
    { customer: 6, status: "DECLINED", lead: 4, items: [{ description: "Timber deck rebuild, treated pine", quantity: 1, unitPriceCents: 1_520_000 }], days: -30 },
  ];

  for (const [i, q] of quoteSeeds.entries()) {
    const totals = buildTotals(q.items, 15);
    await prisma.quotation.create({
      data: {
        businessId: hillside.id,
        number: `QT-${new Date().getFullYear()}-${String(i + 1).padStart(4, "0")}`,
        customerId: customers[q.customer].id,
        leadId: q.lead !== null ? leads[q.lead].id : null,
        status: q.status,
        issueDate: daysAgo(-q.days),
        validUntil: daysAhead(14),
        currency: "USD",
        ...totals,
        notes: "Prices exclude rock excavation and any municipal approvals.",
        terms: "50% deposit on acceptance, balance on practical completion. Validity 14 days.",
        template: "standard",
        createdById: sales.id,
        acceptedAt: q.status === "ACCEPTED" ? daysAgo(12) : null,
        items: {
          create: q.items.map((item, idx) => ({
            description: item.description,
            quantity: item.quantity,
            unitPriceCents: item.unitPriceCents,
            totalCents: Math.round(item.quantity * item.unitPriceCents),
            sortOrder: idx,
          })),
        },
      },
    });
  }

  // ---- invoice history (drives the 12-month chart)
  const methods = ["ECOCASH", "BANK_TRANSFER", "CASH", "CARD", "INNBUCKS"];
  const history = [
    { months: -9, value: 3_250_00 },
    { months: -8, value: 2_880_00 },
    { months: -7, value: 4_120_00 },
    { months: -6, value: 3_640_00 },
    { months: -5, value: 5_240_00 },
    { months: -4, value: 4_780_00 },
    { months: -3, value: 6_180_00 },
    { months: -2, value: 5_420_00 },
    { months: -1, value: 7_040_00 },
    { months: 0, value: 2_660_00 },
  ];

  for (const [i, h] of history.entries()) {
    const items: Item[] = [{ description: `Progress claim — works package ${i + 1}`, quantity: 1, unitPriceCents: Math.round(h.value / 1.15) }];
    const totals = buildTotals(items, 15);
    const issue = monthOffset(h.months, 4);
    const invoice = await prisma.invoice.create({
      data: {
        businessId: hillside.id,
        number: `INV-${issue.getFullYear()}-${String(i + 1).padStart(4, "0")}`,
        customerId: customers[i % customers.length].id,
        jobId: jobs[i % jobs.length].id,
        status: "PAID",
        issueDate: issue,
        dueDate: new Date(issue.getTime() + 14 * 86_400_000),
        currency: "USD",
        ...totals,
        amountPaidCents: totals.totalCents,
        notes: "Bank transfer preferred. Reference the invoice number.",
        items: {
          create: items.map((item, idx) => ({
            description: item.description,
            quantity: item.quantity,
            unitPriceCents: item.unitPriceCents,
            totalCents: Math.round(item.quantity * item.unitPriceCents),
            sortOrder: idx,
          })),
        },
      },
    });

    await prisma.payment.create({
      data: {
        businessId: hillside.id,
        invoiceId: invoice.id,
        customerId: invoice.customerId,
        amountCents: totals.totalCents,
        currency: "USD",
        method: methods[i % methods.length],
        reference: `RC-${1000 + i}`,
        receivedAt: new Date(issue.getTime() + (2 + (i % 5)) * 86_400_000),
        confirmed: true,
        recordedById: accounts.id,
      },
    });
  }

  // ---- open invoices
  const openSeeds = [
    { customer: 1, job: 0, status: "PARTIALLY_PAID", paid: 400_00, days: -12, due: 12, items: [{ description: "Kitchen renovation — stage 1", quantity: 1, unitPriceCents: 1_240_000 }] },
    { customer: 3, job: 1, status: "SENT", paid: 0, days: -6, due: 9, items: [{ description: "Eastgate partitions — deposit", quantity: 1, unitPriceCents: 1_445_000 }, { description: "Ceiling grid and tiles", quantity: 1, unitPriceCents: 380_000 }] },
    { customer: 4, job: 2, status: "OVERDUE", paid: 0, days: -34, due: -20, items: [{ description: "Block B roof strip and sheeting", quantity: 1, unitPriceCents: 1_640_000 }] },
    { customer: 5, job: 3, status: "DRAFT", paid: 0, days: -1, due: 14, items: [{ description: "Drainage repairs — quotation to follow", quantity: 1, unitPriceCents: 890_000 }] },
    { customer: 2, job: 4, status: "PARTIALLY_PAID", paid: 500_00, days: -40, due: -26, items: [{ description: "Avondale boundary wall — final", quantity: 1, unitPriceCents: 1_050_000 }] },
  ];

  for (const [i, o] of openSeeds.entries()) {
    const totals = buildTotals(o.items, 15);
    const issue = daysAgo(-o.days);
    const invoice = await prisma.invoice.create({
      data: {
        businessId: hillside.id,
        number: `INV-${new Date().getFullYear()}-${String(100 + i + 1)}`,
        customerId: customers[o.customer].id,
        jobId: jobs[o.job].id,
        status: o.status,
        issueDate: issue,
        dueDate: daysAgo(-o.due),
        currency: "USD",
        ...totals,
        amountPaidCents: o.paid,
        items: {
          create: o.items.map((item, idx) => ({
            description: item.description,
            quantity: item.quantity,
            unitPriceCents: item.unitPriceCents,
            totalCents: Math.round(item.quantity * item.unitPriceCents),
            sortOrder: idx,
          })),
        },
      },
    });

    if (o.paid > 0) {
      await prisma.payment.create({
        data: {
          businessId: hillside.id,
          invoiceId: invoice.id,
          customerId: invoice.customerId,
          amountCents: o.paid,
          currency: "USD",
          method: i % 2 === 0 ? "ECOCASH" : "BANK_TRANSFER",
          reference: `PART-${2000 + i}`,
          receivedAt: daysAgo(-o.days + 3),
          confirmed: true,
          recordedById: accounts.id,
        },
      });
    }
  }

  // ---- expenses tied to jobs
  const expenseSeeds = [
    { job: 0, category: "MATERIALS", description: "Kitchen units and worktops", amount: 430_000, vendor: "Buildwise Hardware", method: "BANK_TRANSFER" },
    { job: 0, category: "LABOUR", description: "Two fitters — 6 days", amount: 96_000, vendor: "Crew wages", method: "CASH" },
    { job: 1, category: "MATERIALS", description: "Drywall, studs and fixings", amount: 685_000, vendor: "Eastgate Supplies", method: "BANK_TRANSFER" },
    { job: 1, category: "SUBCONTRACTOR", description: "Shopfront glazing", amount: 320_000, vendor: "Clearview Glass", method: "ECOCASH" },
    { job: 2, category: "MATERIALS", description: "Roof sheeting and purlins", amount: 512_000, vendor: "ZimRoof", method: "BANK_TRANSFER" },
    { job: 3, category: "TRANSPORT", description: "Plant hire — excavator, 2 days", amount: 84_000, vendor: "Domboshava Plant", method: "CASH" },
    { job: 4, category: "MATERIALS", description: "Cement and river sand", amount: 268_000, vendor: "Buildwise Hardware", method: "ECOCASH" },
    { job: null, category: "OVERHEADS", description: "Workshop rent — month", amount: 145_000, vendor: "Hillside yard", method: "BANK_TRANSFER" },
    { job: null, category: "EQUIPMENT", description: "Compressor service", amount: 38_500, vendor: "ToolServe", method: "CARD" },
  ];

  for (const [i, e] of expenseSeeds.entries()) {
    await prisma.expense.create({
      data: {
        businessId: hillside.id,
        jobId: e.job !== null ? jobs[e.job].id : null,
        category: e.category,
        description: e.description,
        amountCents: e.amount,
        currency: "USD",
        date: daysAgo(50 - i * 4),
        vendor: e.vendor,
        paymentMethod: e.method,
        recordedById: accounts.id,
      },
    });
  }

  // ---- teams + employees
  const teamBuild = await prisma.team.create({
    data: { businessId: hillside.id, name: "Build crew", color: "#E0B15F" },
  });
  const teamFinishes = await prisma.team.create({
    data: { businessId: hillside.id, name: "Finishes crew", color: "#7FB2F0" },
  });

  const employeeSeeds = [
    { name: "Simba Dube", title: "Site foreman", dept: "Groundworks", role: "PROJECT_MANAGER", rate: 950, team: teamBuild.id },
    { name: "Chipo Nleya", title: "Bricklayer", dept: "Structures", role: "TECHNICIAN", rate: 620, team: teamBuild.id },
    { name: "Tafadzwa Mhaka", title: "Carpenter", dept: "Finishes", role: "TECHNICIAN", rate: 700, team: teamFinishes.id },
    { name: "Rutendo Zvobgo", title: "Quantity surveyor", dept: "Commercial", role: "MANAGER", rate: 1_250, team: null },
    { name: "Kudzai Marimo", title: "Health & safety officer", dept: "Compliance", role: "EMPLOYEE", rate: 880, team: null },
  ];

  for (const e of employeeSeeds) {
    await prisma.employee.create({
      data: {
        businessId: hillside.id,
        name: e.name,
        jobTitle: e.title,
        department: e.dept,
        role: e.role,
        hourlyRateCents: e.rate,
        currency: "USD",
        teamId: e.team,
        status: "ACTIVE",
        email: `${e.name.split(" ")[0].toLowerCase()}@hillsidebuilders.co.zw`,
        phone: "+263 77 555 01" + String(employeeSeeds.indexOf(e) + 10),
        hireDate: daysAgo(400 - employeeSeeds.indexOf(e) * 40),
      },
    });
  }

  // ---- suppliers, inventory, POs
  const suppliers = [];
  for (const s of [
    { name: "Buildwise Hardware", category: "Cement & aggregates", phone: "+263 24 266 9911", email: "sales@buildwise.co.zw" },
    { name: "ZimRoof", category: "Roofing", phone: "+263 77 441 2200", email: "orders@zimroof.co.zw" },
    { name: "Clearview Glass", category: "Glazing", phone: "+263 71 220 3344", email: "info@clearview.co.zw" },
  ]) {
    suppliers.push(await prisma.supplier.create({ data: { businessId: hillside.id, ...s } }));
  }

  const inventorySeeds = [
    { sku: "CEM-50", name: "Cement PPC 50kg", unit: "bag", qty: 120, reorder: 40, cost: 1_150, category: "Materials" },
    { sku: "SAND-1", name: "River sand", unit: "tonne", qty: 8, reorder: 4, cost: 4_200, category: "Aggregates" },
    { sku: "STN-20", name: "Stone 19mm", unit: "tonne", qty: 3, reorder: 4, cost: 4_800, category: "Aggregates" },
    { sku: "BRK-CB", name: "Cement bricks", unit: "unit", qty: 1_850, reorder: 500, cost: 38, category: "Masonry" },
    { sku: "SHT-IBR", name: "IBR roof sheet 3m", unit: "sheet", qty: 46, reorder: 20, cost: 2_950, category: "Roofing" },
    { sku: "TIMBER-45", name: "Treated pine 45x95", unit: "length", qty: 62, reorder: 25, cost: 780, category: "Timber" },
    { sku: "PAINT-W", name: "PVA wall paint 20L", unit: "tin", qty: 5, reorder: 6, cost: 6_400, category: "Finishes" },
    { sku: "FIX-GEN", name: "Fixings assortment", unit: "box", qty: 14, reorder: 5, cost: 1_250, category: "Consumables" },
  ];

  for (const i of inventorySeeds) {
    await prisma.inventoryItem.create({
      data: {
        businessId: hillside.id,
        sku: i.sku,
        name: i.name,
        category: i.category,
        unit: i.unit,
        quantityOnHand: i.qty,
        reorderLevel: i.reorder,
        unitCostCents: i.cost,
        currency: "USD",
        location: "Yard",
      },
    });
  }

  const po = await prisma.purchaseOrder.create({
    data: {
      businessId: hillside.id,
      number: `PO-${new Date().getFullYear()}-0001`,
      supplierId: suppliers[0].id,
      status: "ORDERED",
      orderDate: daysAgo(6),
      expectedDate: daysAhead(3),
      currency: "USD",
      totalCents: 575_000,
      notes: "Deliver to Hillside yard, gate 2.",
      items: {
        create: [
          { description: "Cement PPC 50kg", quantity: 400, unitCostCents: 1_150, totalCents: 460_000 },
          { description: "River sand", quantity: 10, unitCostCents: 4_200, totalCents: 42_000 },
          { description: "Stone 19mm", quantity: 15, unitCostCents: 4_800, totalCents: 72_000 },
        ],
      },
    },
  });

  // ---- automations
  const automations = [];
  for (const a of [
    { name: "Welcome every new enquiry", trigger: "LEAD_CREATED", action: "CREATE_TASK", description: "Call within 24 hours of a new enquiry.", config: { title: "Call the new enquiry within 24 hours", dueInDays: 1, priority: "HIGH" } },
    { name: "Chase accepted quotations", trigger: "QUOTE_ACCEPTED", action: "NOTIFY", description: "Prompt the team to schedule the work.", config: { title: "Quotation accepted — schedule the job", href: "/app/jobs" } },
    { name: "Overdue invoice alert", trigger: "INVOICE_OVERDUE", action: "NOTIFY", description: "Surface overdue money for the accountant.", config: { title: "Overdue invoice needs follow-up", href: "/app/payments" } },
  ]) {
    automations.push(
      await prisma.automation.create({
        data: {
          businessId: hillside.id,
          name: a.name,
          description: a.description,
          trigger: a.trigger,
          action: a.action,
          actionConfig: JSON.stringify(a.config),
          isActive: true,
          runCount: a.trigger === "LEAD_CREATED" ? 4 : 1,
          lastRunAt: daysAgo(3),
        },
      })
    );
  }

  await prisma.automationExecution.createMany({
    data: [
      { automationId: automations[0].id, status: "SUCCESS", message: "Task created", createdAt: daysAgo(3) },
      { automationId: automations[0].id, status: "SUCCESS", message: "Task created", createdAt: daysAgo(7) },
      { automationId: automations[1].id, status: "SUCCESS", message: "Notification sent to workspace", createdAt: daysAgo(12) },
      { automationId: automations[2].id, status: "SKIPPED", message: "Condition not met", createdAt: daysAgo(5) },
    ],
  });

  // ---- conversations
  const convoSeeds = [
    { customer: 1, subject: "Kitchen stage 2 timing", channel: "EMAIL", unread: 2, messages: [
      { dir: "INBOUND", body: "Morning — the client is asking whether stage 2 can start next Monday instead of Wednesday. Is the worktop in yet?", author: "Kestrel Facilities" },
      { dir: "OUTBOUND", body: "The worktop arrives Tuesday. We can mobilise Monday morning and have the units in by Wednesday.", author: "Tarisai Moyo" },
      { dir: "INBOUND", body: "Perfect, approved. Please send the deposit invoice variation for the extra 2 hours of fitting.", author: "Kestrel Facilities" },
    ]},
    { customer: 3, subject: "Eastgate site access", channel: "WHATSAPP", unread: 0, messages: [
      { dir: "INBOUND", body: "Security will let your crew in from 06:30 at gate 3. Please sign the register each day.", author: "Eastgate Retail" },
      { dir: "OUTBOUND", body: "Noted, thank you. Foreman Simba will handle the register.", author: "Farai Chuma" },
    ]},
    { customer: 4, subject: "Overdue roof invoice", channel: "EMAIL", unread: 1, messages: [
      { dir: "OUTBOUND", body: "Good day — kindly note invoice INV is now 20 days past due. Could you confirm the payment date?", author: "Rudo Mutasa" },
      { dir: "INBOUND", body: "Apologies, the bursar is processing it this week against the term budget.", author: "Chisipite Schools" },
    ]},
  ];

  for (const c of convoSeeds) {
    const conv = await prisma.conversation.create({
      data: {
        businessId: hillside.id,
        customerId: customers[c.customer].id,
        subject: c.subject,
        channel: c.channel,
        unread: c.unread,
        lastMessageAt: daysAgo(1),
      },
    });
    let offset = c.messages.length;
    for (const m of c.messages) {
      await prisma.message.create({
        data: {
          conversationId: conv.id,
          direction: m.dir,
          body: m.body,
          authorName: m.author,
          createdAt: daysAgo(offset),
        },
      });
      offset -= 1;
    }
  }

  // ---- activities
  const today = new Date();
  const at = (h: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, 0, 0);

  await prisma.activity.createMany({
    data: [
      { businessId: hillside.id, type: "CALL", subject: "Share financing options", dueAt: at(9), leadId: leads[2].id, assignedToId: sales.id },
      { businessId: hillside.id, type: "MEETING", subject: "Finalise mezzanine scope", dueAt: at(11), leadId: leads[0].id, assignedToId: pm.id },
      { businessId: hillside.id, type: "EMAIL", subject: "Send revised drainage quote", dueAt: at(14), leadId: leads[7].id, assignedToId: sales.id },
      { businessId: hillside.id, type: "FOLLOW_UP", subject: "Chase roof invoice payment", dueAt: daysAgo(2), customerId: customers[4].id, assignedToId: accounts.id },
      { businessId: hillside.id, type: "TASK", subject: "Order 20 more IBR sheets", dueAt: daysAhead(2), jobId: jobs[2].id, assignedToId: pm.id },
      { businessId: hillside.id, type: "CALL", subject: "Check lodge deck approval", dueAt: daysAhead(4), leadId: leads[4].id, assignedToId: owner.id },
    ],
  });

  // ---- reviews (clearly flagged demo)
  const reviewSeeds = [
    { customer: 2, job: 4, rating: 5, title: "Wall finished ahead of schedule", comment: "Crew was tidy and the finish is straight. Invoice matched the quote.", status: "PUBLISHED" },
    { customer: 1, job: 0, rating: 4, title: "Good work, one delay", comment: "Kitchen looks great. Worktop delivery slipped two days but we were told in advance.", status: "PUBLISHED" },
    { customer: 4, job: 2, rating: 4, title: "Roof done in two days", comment: "No leaks after the first rains. Would use again for block C.", status: "PENDING" },
    { customer: 5, job: 3, rating: 5, title: "Clear communication", comment: "Quote was itemised and the drainage plan was explained properly.", status: "PENDING" },
  ];

  for (const r of reviewSeeds) {
    await prisma.review.create({
      data: {
        businessId: hillside.id,
        customerId: customers[r.customer].id,
        jobId: jobs[r.job].id,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        source: "MANUAL",
        status: r.status,
        isDemo: true,
        createdAt: daysAgo(10),
      },
    });
  }

  await prisma.notification.createMany({
    data: [
      { businessId: hillside.id, title: "Invoice INV-" + new Date().getFullYear() + "-0103 is overdue", body: "Chisipite Schools Trust · 20 days past due.", type: "WARNING", href: "/app/invoices", createdAt: daysAgo(1) },
      { businessId: hillside.id, title: "Deal won: Kitchen renovation", body: "Converted to customer and ready to schedule.", type: "SUCCESS", href: "/app/leads", createdAt: daysAgo(4) },
      { businessId: hillside.id, title: "Low stock: PVA wall paint", body: "5 tins on hand, reorder level 6.", type: "INFO", href: "/app/inventory", createdAt: daysAgo(2) },
    ],
  });

  await prisma.auditLog.createMany({
    data: [
      { businessId: hillside.id, userId: owner.id, actorName: owner.name, action: "business.updated", entityType: "business", createdAt: daysAgo(9) },
      { businessId: hillside.id, userId: accounts.id, actorName: accounts.name, action: "payment.recorded", entityType: "payment", metadata: JSON.stringify({ currency: "USD", method: "ECOCASH" }), createdAt: daysAgo(6) },
      { businessId: hillside.id, userId: sales.id, actorName: sales.name, action: "lead.stage_changed", entityType: "lead", metadata: JSON.stringify({ to: "NEGOTIATION" }), createdAt: daysAgo(3) },
      { businessId: hillside.id, userId: pm.id, actorName: pm.name, action: "job.updated", entityType: "job", metadata: JSON.stringify({ status: "IN_PROGRESS" }), createdAt: daysAgo(2) },
    ],
  });

  // ------------------------------------------------------------ workspace 2
  const mavambo = await prisma.business.create({
    data: {
      name: "Mavambo Plumbing",
      slug: "mavambo-plumbing",
      industry: "plumbing",
      country: "ZW",
      baseCurrency: "USD",
      email: "service@mavamboplumbing.co.zw",
      phone: "+263 29 288 4411",
      address: "8 Fife Street, Bulawayo",
      taxRate: 15,
      targetCents: 450_000,
    },
  });

  await prisma.membership.createMany({
    data: [
      { userId: owner.id, businessId: mavambo.id, role: "OWNER" },
      { userId: sales.id, businessId: mavambo.id, role: "MANAGER" },
    ],
  });
  await prisma.subscription.create({
    data: { businessId: mavambo.id, plan: "GROWTH", status: "ACTIVE", seats: 10, priceCents: 7900, currentPeriodEnd: daysAhead(18) },
  });
  await prisma.exchangeRate.create({
    data: { businessId: mavambo.id, fromCurrency: "ZiG", toCurrency: "USD", rate: 0.0385, effectiveDate: daysAgo(4) },
  });

  const mavamboCustomers = [];
  for (const c of [
    { name: "Bulawayo Property Services", phone: "+263 29 288 1122", email: "maintenance@bps.co.zw", city: "Bulawayo" },
    { name: "Hillside Senior School", phone: "+263 77 330 4411", email: "estate@hillsideschool.ac.zw", city: "Bulawayo" },
    { name: "Selborne Flats", phone: "+263 71 550 2211", email: "caretaker@selborneflats.co.zw", city: "Bulawayo" },
  ]) {
    mavamboCustomers.push(
      await prisma.customer.create({ data: { businessId: mavambo.id, name: c.name, phone: c.phone, email: c.email, city: c.city } })
    );
  }

  const mavLeads = [
    { name: "Borehole pump replacement", customer: 1, stage: "QUALIFIED", value: 1_850_00, prob: 45, source: "PHONE" },
    { name: "Bathroom refit — 3 units", customer: 0, stage: "PROPOSAL", value: 4_200_00, prob: 65, source: "REFERRAL" },
    { name: "Geyser installation", customer: 2, stage: "NEW", value: 780_00, prob: 10, source: "WEBSITE" },
  ];
  const mavamboLeads = [];
  for (const l of mavLeads) {
    mavamboLeads.push(
      await prisma.lead.create({
        data: {
          businessId: mavambo.id,
          customerId: mavamboCustomers[l.customer].id,
          name: l.name,
          source: l.source,
          serviceCategory: "Borehole plumbing",
          stage: l.stage,
          valueCents: l.value,
          currency: "USD",
          probability: l.prob,
          ownerId: sales.id,
          expectedCloseAt: daysAhead(12),
        },
      })
    );
  }

  const plumbJob = await prisma.job.create({
    data: {
      businessId: mavambo.id,
      customerId: mavamboCustomers[1].id,
      title: "School geyser replacement",
      status: "IN_PROGRESS",
      priority: "HIGH",
      scheduledStart: daysAgo(2),
      contractValueCents: 2_450_00,
      currency: "USD",
      progress: 55,
      managerId: sales.id,
    },
  });

  const mavInv = await prisma.invoice.create({
    data: {
      businessId: mavambo.id,
      number: `INV-${new Date().getFullYear()}-0001`,
      customerId: mavamboCustomers[1].id,
      jobId: plumbJob.id,
      status: "PARTIALLY_PAID",
      issueDate: daysAgo(10),
      dueDate: daysAhead(4),
      currency: "USD",
      subtotalCents: 2_450_00,
      taxCents: 36_750,
      totalCents: 2_816_750,
      amountPaidCents: 1_000_00,
      items: {
        create: [
          { description: "150L geyser, supply and install", quantity: 1, unitPriceCents: 1_950_00, totalCents: 1_950_00 },
          { description: "Pipework alterations", quantity: 1, unitPriceCents: 500_00, totalCents: 500_00 },
        ],
      },
    },
  });
  await prisma.payment.create({
    data: {
      businessId: mavambo.id,
      invoiceId: mavInv.id,
      customerId: mavamboCustomers[1].id,
      amountCents: 1_000_00,
      currency: "USD",
      method: "ECOCASH",
      reference: "EC-771290",
      receivedAt: daysAgo(7),
      recordedById: owner.id,
    },
  });

  await prisma.inventoryItem.createMany({
    data: [
      { businessId: mavambo.id, sku: "GEY-150", name: "150L geyser", unit: "unit", quantityOnHand: 3, reorderLevel: 2, unitCostCents: 88_000, currency: "USD" },
      { businessId: mavambo.id, sku: "PIPE-22", name: "22mm copper pipe", unit: "length", quantityOnHand: 18, reorderLevel: 10, unitCostCents: 2_400, currency: "USD" },
    ],
  });

  // ------------------------------------------------------------ workspace 3
  const zambezi = await prisma.business.create({
    data: {
      name: "Zambezi Solar & Electrical",
      slug: "zambezi-solar",
      industry: "electrical",
      country: "ZW",
      baseCurrency: "USD",
      email: "hello@zambezisolar.co.zw",
      phone: "+263 24 233 7788",
      address: "3 Kelvin Road North, Harare",
      taxRate: 15,
      targetCents: 800_000,
    },
  });

  await prisma.membership.create({ data: { userId: owner.id, businessId: zambezi.id, role: "OWNER" } });
  await prisma.subscription.create({
    data: {
      businessId: zambezi.id,
      plan: "GROWTH",
      status: "TRIAL",
      seats: 10,
      priceCents: 7900,
      trialEndsAt: daysAhead(9),
    },
  });
  await prisma.exchangeRate.create({
    data: { businessId: zambezi.id, fromCurrency: "ZiG", toCurrency: "USD", rate: 0.0385, effectiveDate: daysAgo(2) },
  });

  const solarCustomer = await prisma.customer.create({
    data: { businessId: zambezi.id, name: "Greystone Office Park", phone: "+263 24 277 9911", email: "facilities@greystone.co.zw", city: "Harare" },
  });
  await prisma.lead.create({
    data: {
      businessId: zambezi.id,
      customerId: solarCustomer.id,
      name: "15kW rooftop solar + inverter",
      source: "WEBSITE",
      serviceCategory: "Solar PV",
      stage: "PROPOSAL",
      valueCents: 18_500_00,
      currency: "USD",
      probability: 65,
      ownerId: owner.id,
      expectedCloseAt: daysAhead(15),
    },
  });
  const solarJob = await prisma.job.create({
    data: {
      businessId: zambezi.id,
      customerId: solarCustomer.id,
      title: "Server room UPS installation",
      status: "SCHEDULED",
      priority: "HIGH",
      scheduledStart: daysAhead(3),
      contractValueCents: 6_800_00,
      currency: "USD",
      progress: 0,
      managerId: owner.id,
    },
  });

  // A ZiG invoice demonstrates that documents keep their own currency.
  await prisma.invoice.create({
    data: {
      businessId: zambezi.id,
      number: `INV-${new Date().getFullYear()}-0001`,
      customerId: solarCustomer.id,
      jobId: solarJob.id,
      status: "SENT",
      issueDate: daysAgo(8),
      dueDate: daysAhead(6),
      currency: "ZiG",
      subtotalCents: 26_000_000,
      taxCents: 3_900_000,
      totalCents: 29_900_000,
      amountPaidCents: 0,
      items: {
        create: [{ description: "Electrical compliance certificate — block A", quantity: 1, unitPriceCents: 26_000_000, totalCents: 26_000_000 }],
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      businessId: zambezi.id,
      userId: owner.id,
      actorName: owner.name,
      action: "business.created",
      entityType: "business",
      entityId: zambezi.id,
      metadata: JSON.stringify({ industry: "electrical", currency: "USD" }),
    },
  });

  // ------------------------------------------------------------ platform data
  await prisma.contactInquiry.createMany({
    data: [
      {
        name: "Tendai Mhofu",
        email: "tendai@mhofuroofing.co.zw",
        phone: "+263 77 812 3344",
        company: "Mhofu Roofing",
        industry: "roofing",
        message: "We quote roofing jobs in USD but get paid partly in ZiG. Need invoices and payment tracking that respect both.",
        status: "NEW",
      },
      {
        name: "Lerato Kgosi",
        email: "lerato@kgosicleaning.co.bw",
        company: "Kgosi Cleaning",
        industry: "cleaning",
        message: "Interested in the Growth plan for a 12-person cleaning company in Gaborone. Does it support BWP invoicing?",
        status: "NEW",
      },
      {
        name: "Grace Nyandoro",
        email: "grace@avondaleinteriors.co.zw",
        company: "Avondale Interiors",
        industry: "renovation",
        message: "Looking for a walkthrough of quotations and job profitability before we move off spreadsheets.",
        status: "CONTACTED",
      },
    ],
  });

  console.log("Seed complete.");
  if (!process.env.SEED_PASSWORD) console.log(`  Generated demo password: ${PASSWORD}`);
  console.log("  owner@alphatech.co.zw  (3 workspaces)");
  console.log("  admin@alphatech.co.zw  (Super Admin)");
  console.log("  sales@ / pm@ / accounts@alphatech.co.zw");
  console.log(`  ${customers.length} Hillside customers · ${leads.length} leads · ${jobs.length} jobs`);
  console.log(`  ${mavamboCustomers.length} Mavambo customers · 1 Zambezi customer (ZiG invoice)`);
  void admin;
  void accounts;
  void mavamboLeads;
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
