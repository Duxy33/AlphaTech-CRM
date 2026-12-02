import { Badge, Empty, Field, PageHeader, Panel, PanelHead, SelectField, Table } from "@/components/ui";
import { Icon } from "@/components/icons";
import { LineItems } from "@/components/line-items";
import { guard } from "@/lib/guard";
import { prisma } from "@/lib/db";
import {
  adjustStock,
  createInventoryItem,
  createPurchaseOrder,
  createSupplier,
  updatePurchaseOrderStatus,
} from "@/app/actions/finance";
import { fmtDate } from "@/lib/format";
import { CURRENCIES, money } from "@/lib/money";

export const metadata = { title: "Inventory" };

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const tenant = await guard("ops.view");
  const params = await searchParams;

  const [items, suppliers, orders] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { businessId: tenant.business.id }, orderBy: { name: "asc" } }),
    prisma.supplier.findMany({ where: { businessId: tenant.business.id }, include: { purchaseOrders: true } }),
    prisma.purchaseOrder.findMany({
      where: { businessId: tenant.business.id },
      include: { supplier: true, items: true },
      orderBy: { orderDate: "desc" },
      take: 20,
    }),
  ]);

  const lowStock = items.filter((i) => i.quantityOnHand <= i.reorderLevel);
  const stockValue = items
    .filter((i) => i.currency === tenant.business.baseCurrency)
    .reduce((s, i) => s + Math.round(i.quantityOnHand * i.unitCostCents), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Business"
        title="Inventory & suppliers"
        subtitle="Stock to reorder level, supplier records and purchase orders that add stock when received."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Panel className="py-3.5">
          <p className="eyebrow">Items tracked</p>
          <p className="numeric mt-1.5 text-[22px] font-medium">{items.length}</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">Stock value (base)</p>
          <p className="numeric mt-1.5 text-[22px] font-medium">{money(stockValue, tenant.business.baseCurrency, { compact: true })}</p>
        </Panel>
        <Panel className="py-3.5">
          <p className="eyebrow">At reorder level</p>
          <p className="numeric mt-1.5 text-[22px] font-medium" style={{ color: lowStock.length ? "var(--danger)" : "var(--ok)" }}>
            {lowStock.length}
          </p>
        </Panel>
      </div>

      {params.error && (
        <p className="mb-3 rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] p-2.5 text-[11.5px] text-[var(--danger)]">
          {params.error === "sku" ? "That SKU already exists in this workspace." : "Check the required fields and line items."}
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-3">
          <Panel padded={false} className="p-4">
            <PanelHead title="Stock" subtitle="Adjust quantities as materials move to site" />
            {items.length === 0 ? (
              <Empty icon="box" title="No inventory" hint="Add materials and consumables you keep in stock." />
            ) : (
              <Table head={["Item", "SKU", "On hand", "Reorder at", "Unit cost", "Adjust"]}>
                {items.map((i) => {
                  const low = i.quantityOnHand <= i.reorderLevel;
                  return (
                    <tr key={i.id}>
                      <td>
                        <p className="font-medium">{i.name}</p>
                        <p className="text-[10px] text-[var(--faint)]">
                          {i.category.toLowerCase()} · {i.location ?? "no location"}
                        </p>
                      </td>
                      <td className="numeric text-[11px] text-[var(--muted)]">{i.sku}</td>
                      <td>
                        <span className={`numeric text-[12px] ${low ? "" : ""}`} style={{ color: low ? "var(--danger)" : "var(--text)" }}>
                          {i.quantityOnHand} {i.unit}
                        </span>
                        {low && (
                          <span className="ml-1.5 chip chip-danger text-[9px]">reorder</span>
                        )}
                      </td>
                      <td className="numeric text-[11px] text-[var(--muted)]">{i.reorderLevel}</td>
                      <td className="numeric text-[11.5px]">{money(i.unitCostCents, i.currency)}</td>
                      <td>
                        <form action={adjustStock} className="flex items-center gap-1">
                          <input type="hidden" name="id" value={i.id} />
                          <input name="delta" className="input h-7 w-[62px] px-1.5 py-0 text-[11px]" inputMode="numeric" placeholder="±10" />
                          <button className="btn btn-sm h-7 px-2" type="submit" title="Apply adjustment">
                            <Icon name="check" size={11} />
                          </button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </Table>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Purchase orders" subtitle="Receiving an order increases matching stock" />
            {orders.length === 0 ? (
              <Empty icon="layers" title="No purchase orders" hint="Raise one for materials you have ordered." />
            ) : (
              <Table head={["Number", "Supplier", "Expected", "Total", "Status", ""]}>
                {orders.map((po) => (
                  <tr key={po.id}>
                    <td className="numeric font-medium">{po.number}</td>
                    <td className="text-[11.5px] text-[var(--muted)]">{po.supplier?.name ?? "—"}</td>
                    <td className="text-[11px] text-[var(--muted)]">{fmtDate(po.expectedDate)}</td>
                    <td className="numeric">{money(po.totalCents, po.currency)}</td>
                    <td>
                      <Badge value={po.status} />
                    </td>
                    <td>
                      <form action={updatePurchaseOrderStatus} className="flex gap-1">
                        <input type="hidden" name="id" value={po.id} />
                        <select name="status" defaultValue={po.status} className="select h-7 w-[88px] py-0 text-[10px]">
                          {["DRAFT", "ORDERED", "RECEIVED", "CANCELLED"].map((s) => (
                            <option key={s} value={s}>
                              {s.toLowerCase()}
                            </option>
                          ))}
                        </select>
                        <button className="btn btn-sm h-7 px-2" type="submit">
                          <Icon name="check" size={10} />
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Suppliers" subtitle="Preferred vendors and contacts" />
            {suppliers.length === 0 ? (
              <Empty icon="building" title="No suppliers" hint="Add the merchants you buy materials from." />
            ) : (
              <Table head={["Supplier", "Category", "Contact", "Orders"]}>
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium">{s.name}</td>
                    <td className="text-[11px] text-[var(--muted)]">{s.category ?? "—"}</td>
                    <td className="text-[11px] text-[var(--faint)]">{s.phone ?? s.email ?? "—"}</td>
                    <td className="numeric text-[11px]">{s.purchaseOrders.length}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <PanelHead title="Add stock item" icon="box" />
            <form action={createInventoryItem} className="space-y-2.5">
              <Field label="Item name">
                <input name="name" required className="input" placeholder="Cement PPC 50kg" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="SKU">
                  <input name="sku" required className="input" placeholder="CEM-50" />
                </Field>
                <Field label="Unit">
                  <input name="unit" className="input" placeholder="bag" defaultValue="unit" />
                </Field>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Field label="On hand">
                  <input name="quantity" className="input" inputMode="decimal" placeholder="0" />
                </Field>
                <Field label="Reorder">
                  <input name="reorderLevel" className="input" inputMode="decimal" placeholder="10" />
                </Field>
                <Field label="Unit cost">
                  <input name="unitCost" className="input" inputMode="decimal" placeholder="9.50" />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <SelectField name="currency" label="Currency" defaultValue={tenant.business.baseCurrency} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
                <Field label="Category">
                  <input name="category" className="input" placeholder="Materials" />
                </Field>
              </div>
              <Field label="Location">
                <input name="location" className="input" placeholder="Yard shelf B" />
              </Field>
              <button className="btn w-full" type="submit">
                Add item
              </button>
            </form>
          </Panel>

          <Panel>
            <PanelHead title="Add supplier" icon="building" />
            <form action={createSupplier} className="space-y-2.5">
              <Field label="Supplier name">
                <input name="name" required className="input" placeholder="Buildwise Hardware" />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Phone">
                  <input name="phone" className="input" placeholder="+263 …" />
                </Field>
                <Field label="Email">
                  <input name="email" type="email" className="input" placeholder="sales@…" />
                </Field>
              </div>
              <Field label="Category">
                <input name="category" className="input" placeholder="Cement & aggregates" />
              </Field>
              <button className="btn w-full" type="submit">
                Add supplier
              </button>
            </form>
          </Panel>

          <Panel>
            <PanelHead title="New purchase order" icon="layers" />
            <form action={createPurchaseOrder} className="space-y-2.5">
              <Field label="Supplier">
                <select name="supplierId" className="select" defaultValue="">
                  <option value="">No supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <LineItems count={2} currency={tenant.business.baseCurrency} label="Order items" />
              <div className="grid grid-cols-2 gap-2.5">
                <SelectField name="currency" label="Currency" defaultValue={tenant.business.baseCurrency} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
                <Field label="Expected">
                  <input name="expectedDate" type="date" className="input" />
                </Field>
              </div>
              <button className="btn w-full" type="submit">
                Create draft PO
              </button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
