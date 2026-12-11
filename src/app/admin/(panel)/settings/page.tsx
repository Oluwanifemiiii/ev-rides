import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin-auth";
import { getSettings } from "@/lib/admin-data";
import { saveFares, saveTerminal, saveVehicle } from "../actions";
import { ActionForm } from "../_components/action-form";
import { PageHeader } from "../_components/ui";

// Signed-in, per-request data: navigations wait for the server (with the loading skeleton).
export const instant = false;

export const metadata: Metadata = { title: "Routes & fares" };

export default async function SettingsPage() {
  await requireAdmin();
  const { routes, terminals, vehicles, layouts } = await getSettings();

  return (
    <>
      <PageHeader title="Routes & fares" description="Changes apply to new bookings straight away. Existing bookings keep the price they paid." />

      <section>
        <h2 className="mb-3 text-lg">Fares</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {routes.map((r) => (
            <ActionForm key={r.id} action={saveFares} className="card p-5">
              <input type="hidden" name="routeId" value={r.id} />
              <h3 className="text-base">{r.name}</h3>
              <p className="text-xs text-muted">
                {r.stops.map((s) => `${s.city} +${Math.floor(s.offset / 60)}h${s.offset % 60 ? `${s.offset % 60}m` : ""}`).join(" · ")}
              </p>
              <div className="mt-4 space-y-3">
                {r.fares.map((f) => (
                  <label key={`${f.fromSeq}-${f.toSeq}`} className="flex items-center justify-between gap-4">
                    <span className="text-sm">{f.label}</span>
                    <span className="flex items-center gap-1">
                      <span className="text-sm text-muted">₦</span>
                      <input
                        name={`fare:${f.fromSeq}:${f.toSeq}`}
                        type="number"
                        min={100}
                        step={50}
                        defaultValue={f.amountKobo != null ? f.amountKobo / 100 : ""}
                        placeholder="Not sold"
                        className="field w-32 text-right"
                      />
                    </span>
                  </label>
                ))}
              </div>
              <button className="btn-primary mt-4">Save fares</button>
            </ActionForm>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-1 text-lg">Terminals</h2>
        <p className="mb-3 text-sm text-muted">Shown on tickets and in search results.</p>
        <div className="grid gap-4 lg:grid-cols-3">
          {terminals.map((t) => (
            <ActionForm key={t.id} action={saveTerminal} className="card space-y-3 p-5">
              <input type="hidden" name="id" value={t.id} />
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t.city}</p>
              <label className="block">
                <span className="label">Name</span>
                <input name="name" defaultValue={t.name} className="field" required />
              </label>
              <label className="block">
                <span className="label">Address</span>
                <textarea name="address" defaultValue={t.address ?? ""} rows={2} className="field" placeholder="Street, area, landmark" />
              </label>
              <button className="btn-ghost">Save</button>
            </ActionForm>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 text-lg">Vehicles</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {vehicles.map((v) => (
            <ActionForm key={v.id} action={saveVehicle} className="card space-y-3 p-5">
              <input type="hidden" name="id" value={v.id} />
              <p className="text-xs text-muted">{v.layout} · {v.seats} seats</p>
              <label className="block">
                <span className="label">Name</span>
                <input name="name" defaultValue={v.name} className="field" required />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="label">Model</span>
                  <input name="model" defaultValue={v.model} className="field" required />
                </label>
                <label className="block">
                  <span className="label">Plate</span>
                  <input name="plateNumber" defaultValue={v.plateNumber ?? ""} className="field uppercase" />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="isActive" defaultChecked={v.isActive} className="size-4 accent-brand" />
                In service
              </label>
              <button className="btn-ghost">Save</button>
            </ActionForm>
          ))}
          <ActionForm action={saveVehicle} resetOnSuccess className="card space-y-3 border-dashed p-5">
            <p className="text-sm font-semibold">Add a vehicle</p>
            <label className="block">
              <span className="label">Name</span>
              <input name="name" className="field" placeholder="UP Minibus 03" required />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">Model</span>
                <input name="model" className="field" placeholder="UP Minibus" required />
              </label>
              <label className="block">
                <span className="label">Plate</span>
                <input name="plateNumber" className="field uppercase" />
              </label>
            </div>
            <label className="block">
              <span className="label">Seat layout</span>
              <select name="seatLayoutId" className="field" required>
                {layouts.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
            <button className="btn-primary">Add vehicle</button>
          </ActionForm>
        </div>
      </section>
    </>
  );
}
