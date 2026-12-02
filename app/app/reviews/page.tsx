import Link from "next/link";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField } from "@/components/ui";
import { Icon } from "@/components/icons";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { createReview, requestReview, setReviewStatus } from "@/app/actions/growth";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Reviews" };

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const tenant = await guard("crm.view");
  const params = await searchParams;

  const [reviews, customers, completedJobs] = await Promise.all([
    prisma.review.findMany({
      where: { businessId: tenant.business.id },
      include: { customer: true, job: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.customer.findMany({
      where: { businessId: tenant.business.id, isArchived: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.job.findMany({
      where: { businessId: tenant.business.id, status: "COMPLETED" },
      orderBy: { completedAt: "desc" },
      take: 20,
      include: { customer: true, reviews: true },
    }),
  ]);

  const published = reviews.filter((r) => r.status === "PUBLISHED");
  const average = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : null;
  const awaiting = completedJobs.filter((j) => j.reviews.length === 0);

  return (
    <div>
      <PageHeader
        eyebrow="Growth"
        title="Customer reviews"
        subtitle="Record feedback you actually received, publish the ones you want to show, and chase the jobs nobody has rated."
      />

      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <Panel className="py-3.5">
          <p className="eyebrow">Average rating</p>
          <p className="numeric mt-1.5 text-[22px] font-medium">{average ?? "—"}</p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">{reviews.length} recorded reviews</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Published</p>
          <p className="numeric mt-1.5 text-[22px] font-medium" style={{ color: "var(--ok)" }}>{published.length}</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Awaiting feedback</p>
          <p className="numeric mt-1.5 text-[22px] font-medium">{awaiting.length}</p>
          <p className="mt-1 text-[10px] text-[var(--faint)]">Completed jobs with no review</p>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-3">
          <Panel>
            <PanelHead title="Feedback" subtitle="Only what customers actually told you — no generated ratings" />
            {reviews.length === 0 ? (
              <Empty icon="star" title="No reviews recorded" hint="When a customer gives feedback, record it here and publish it." />
            ) : (
              <ul className="space-y-2">
                {reviews.map((r) => (
                  <li key={r.id} className="rounded-[12px] border border-[var(--border)] p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="flex gap-0.5 text-[var(--accent)]">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Icon key={i} name="star" size={10} style={{ opacity: i < r.rating ? 1 : 0.22 }} />
                            ))}
                          </span>
                          <Badge value={r.status} />
                          {r.isDemo && <span className="chip chip-warn text-[9px]">demo</span>}
                        </div>
                        {r.title && <p className="mt-1.5 text-[12px] font-medium">{r.title}</p>}
                        <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--muted)]">{r.comment}</p>
                        <p className="mt-1 text-[10px] text-[var(--faint)]">
                          {r.customer?.name ?? "Anonymous"} · {r.job?.title ?? "no job"} · {fmtDate(r.createdAt)}
                        </p>
                      </div>
                      <form action={setReviewStatus} className="flex gap-1">
                        <input type="hidden" name="id" value={r.id} />
                        <select name="status" defaultValue={r.status} className="select h-7 w-[96px] py-0 text-[10px]">
                          {["PENDING", "PUBLISHED", "HIDDEN"].map((s) => (
                            <option key={s} value={s}>
                              {s.toLowerCase()}
                            </option>
                          ))}
                        </select>
                        <button className="btn btn-sm h-7 px-2" type="submit">
                          <Icon name="check" size={10} />
                        </button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Completed jobs without feedback" subtitle="Schedule a request" />
            {awaiting.length === 0 ? (
              <Empty icon="check" title="All caught up" hint="Every completed job has feedback recorded." />
            ) : (
              <ul className="space-y-1.5">
                {awaiting.map((j) => (
                  <li key={j.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-2.5 py-2">
                    <div className="min-w-0">
                      <Link href={`/app/jobs/${j.id}`} className="truncate text-[11.5px] font-medium hover:text-[var(--accent)]">
                        {j.title}
                      </Link>
                      <p className="text-[9.5px] text-[var(--faint)]">{j.customer?.name ?? "No customer"}</p>
                    </div>
                    <form action={requestReview}>
                      <input type="hidden" name="jobId" value={j.id} />
                      <button className="btn btn-sm" type="submit">
                        Request review
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <PanelHead title="Record a review" icon="star" />
            {params.error && (
              <p className="mb-3 text-[11.5px] text-[var(--danger)]">Check the selected customer or job.</p>
            )}
            <form action={createReview} className="space-y-2.5">
              <SelectField
                name="rating"
                label="Rating"
                options={[
                  { value: "5", label: "5 — Excellent" },
                  { value: "4", label: "4 — Good" },
                  { value: "3", label: "3 — Acceptable" },
                  { value: "2", label: "2 — Poor" },
                  { value: "1", label: "1 — Bad" },
                ]}
              />
              <Field label="Customer">
                <select name="customerId" className="select" defaultValue="">
                  <option value="">Anonymous</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Job">
                <select name="jobId" className="select" defaultValue="">
                  <option value="">Not job-specific</option>
                  {completedJobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Headline">
                <input name="title" className="input" placeholder="Great work on the roof" />
              </Field>
              <Field label="What they said">
                <textarea name="comment" className="textarea" rows={3} placeholder="Verbatim feedback — do not embellish." />
              </Field>
              <button className="btn btn-primary w-full" type="submit">
                Save review
              </button>
            </form>
            <p className="mt-2.5 text-[10px] leading-relaxed text-[var(--faint)]">
              Published reviews appear on this workspace&apos;s profile only. Public website testimonials
              are clearly labelled illustrative until verified customers consent.
            </p>
          </Panel>

          <Panel>
            <PanelHead title="Why this matters" icon="chart" />
            <p className="text-[11.5px] leading-relaxed text-[var(--muted)]">
              Reviews attached to jobs let you correlate delivery quality with repeat business. Ratings
              are never generated automatically, and asking for a review creates a task — not a
              message sent on your behalf.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
