import Link from "next/link";
import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField } from "@/components/ui";
import { Icon } from "@/components/icons";
import { MarkConversationRead } from "@/components/mark-read";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { closeConversation, createConversation, sendMessage } from "@/app/actions/crm";
import { fmtDate, fmtDateTime, relative } from "@/lib/format";

export const metadata = { title: "Inbox" };

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const tenant = await guard("crm.view");
  const params = await searchParams;

  const [conversations, customers] = await Promise.all([
    prisma.conversation.findMany({
      where: { businessId: tenant.business.id },
      include: {
        customer: true,
        lead: true,
        messages: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { lastMessageAt: "desc" },
      take: 60,
    }),
    prisma.customer.findMany({
      where: { businessId: tenant.business.id, isArchived: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const active = conversations.find((c) => c.id === params.c) ?? conversations[0] ?? null;
  const messages = active
    ? await prisma.message.findMany({ where: { conversationId: active.id }, orderBy: { createdAt: "asc" } })
    : [];

  return (
    <div>
      <PageHeader
        eyebrow="Communications"
        title="Inbox"
        subtitle="Customer threads kept against the record. Outbound replies are written by a person — automations only prepare drafts."
      />

      <div className="grid gap-3 lg:grid-cols-[330px_1fr]">
        <div className="space-y-3">
          <Panel padded={false} className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <p className="text-[12.5px] font-medium">Conversations</p>
              <span className="chip text-[10px]">{conversations.length}</span>
            </div>
            {conversations.length === 0 ? (
              <div className="p-4">
                <Empty icon="inbox" title="No conversations" hint="Start a thread below to keep customer emails and messages together." />
              </div>
            ) : (
              <ul className="scroll-thin max-h-[520px] divide-y divide-[var(--border)] overflow-y-auto">
                {conversations.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/app/inbox?c=${c.id}`}
                      className={`block px-4 py-3 transition hover:bg-[var(--panel)] ${
                        active?.id === c.id ? "bg-[color-mix(in_srgb,var(--accent)_7%,transparent)]" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-[12px] font-medium">{c.subject}</p>
                        {c.unread > 0 && <span className="chip chip-accent shrink-0 text-[9px]">{c.unread}</span>}
                      </div>
                      <p className="mt-0.5 truncate text-[10.5px] text-[var(--faint)]">
                        {c.customer?.name ?? c.lead?.name ?? "Unlinked"} · {c.channel.toLowerCase()}
                      </p>
                      <p className="mt-1 truncate text-[10.5px] text-[var(--muted)]">
                        {c.messages[0]?.body ?? "No messages yet"}
                      </p>
                      <p className="mt-1 text-[9.5px] text-[var(--faint)]">{relative(c.lastMessageAt)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHead title="New conversation" icon="plus" />
            <form action={createConversation} className="space-y-2.5">
              <Field label="Subject">
                <input name="subject" required className="input" placeholder="Site visit confirmation" />
              </Field>
              <SelectField
                name="channel"
                label="Channel"
                options={[
                  { value: "EMAIL", label: "Email" },
                  { value: "WHATSAPP", label: "WhatsApp" },
                  { value: "SMS", label: "SMS" },
                  { value: "WEB", label: "Web form" },
                  { value: "PHONE", label: "Phone note" },
                ]}
              />
              <Field label="Customer">
                <select name="customerId" className="select" defaultValue="">
                  <option value="">No linked customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="First message">
                <textarea name="body" className="textarea" rows={3} placeholder="Write the first message or note…" />
              </Field>
              <button className="btn w-full" type="submit">
                Create thread
              </button>
            </form>
          </Panel>
        </div>

        <Panel padded={false} className="flex min-h-[560px] flex-col overflow-hidden">
          {!active ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <Empty icon="inbox" title="Select a conversation" hint="Threads you create appear on the left." />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium">{active.subject}</p>
                  <p className="mt-0.5 text-[10.5px] text-[var(--faint)]">
                    {active.customer ? (
                      <Link href={`/app/customers/${active.customer.id}`} className="hover:text-[var(--accent)]">
                        {active.customer.name}
                      </Link>
                    ) : active.lead ? (
                      <Link href={`/app/leads/${active.lead.id}`} className="hover:text-[var(--accent)]">
                        {active.lead.name}
                      </Link>
                    ) : (
                      "Unlinked"
                    )}{" "}
                    · {active.channel.toLowerCase()} · opened {fmtDate(active.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge value={active.status} />
                  <form action={closeConversation}>
                    <input type="hidden" name="id" value={active.id} />
                    <button className="btn btn-sm" type="submit">
                      {active.status === "CLOSED" ? "Reopen" : "Close"}
                    </button>
                  </form>
                </div>
              </div>

              {active.unread > 0 && <MarkConversationRead conversationId={active.id} />}

              <div className="scroll-thin flex-1 space-y-3 overflow-y-auto p-4">
                {messages.length === 0 && <Empty icon="mail" title="No messages yet" hint="Write the first reply below." />}
                {messages.map((m) => {
                  const outbound = m.direction === "OUTBOUND";
                  return (
                    <div key={m.id} className={`flex ${outbound ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[78%] rounded-[13px] border px-3.5 py-2.5 ${
                          outbound
                            ? "border-[color-mix(in_srgb,var(--accent)_28%,transparent)] bg-[color-mix(in_srgb,var(--accent)_9%,transparent)]"
                            : "border-[var(--border)] bg-[var(--panel)]"
                        }`}
                      >
                        <p className="whitespace-pre-wrap text-[12px] leading-relaxed">{m.body}</p>
                        <p className="mt-1.5 text-[9.5px] text-[var(--faint)]">
                          {m.authorName} · {fmtDateTime(m.createdAt)}
                          {m.direction === "INTERNAL" && " · internal note"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form action={sendMessage} className="border-t border-[var(--border)] p-3">
                <input type="hidden" name="conversationId" value={active.id} />
                <textarea
                  name="body"
                  required
                  className="textarea mb-2"
                  rows={2}
                  placeholder="Write a reply. This records the message in the thread; it does not send external email."
                />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] text-[var(--faint)]">
                    Messages are stored in AlphaTech. External email delivery requires a configured provider.
                  </p>
                  <button className="btn btn-primary btn-sm" type="submit">
                    <Icon name="arrow" size={12} /> Save reply
                  </button>
                </div>
              </form>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
