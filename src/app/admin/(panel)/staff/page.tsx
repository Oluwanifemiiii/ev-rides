import type { Metadata } from "next";
import { requireOwner } from "@/lib/admin-auth";
import { listStaff } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";
import { addStaff, setStaffActive } from "../actions";
import { ActionForm } from "../_components/action-form";
import { PageHeader, Table } from "../_components/ui";

// Signed-in, per-request data: navigations wait for the server (with the loading skeleton).
export const instant = false;

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage() {
  const me = await requireOwner();
  const staff = await listStaff();

  return (
    <>
      <PageHeader title="Staff" description="Who can sign in to this admin. Staff sign in with a one-time code sent to their email; there are no passwords." />
      <Table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Last sign-in</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {staff.map((s) => (
            <tr key={s.id} className={s.isActive ? "" : "text-muted"}>
              <td className="font-medium">{s.name}{s.id === me.id && <span className="text-muted"> (you)</span>}</td>
              <td>{s.email}</td>
              <td>{s.role === "owner" ? "Owner" : "Staff"}</td>
              <td>{s.lastLoginAt ? formatDateTime(s.lastLoginAt) : "Never"}</td>
              <td className="text-right">
                {s.id !== me.id && (
                  <ActionForm action={setStaffActive} confirm={s.isActive ? `Remove ${s.name}’s access?` : undefined}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="active" value={String(!s.isActive)} />
                    <button className={`text-sm font-semibold ${s.isActive ? "text-danger" : "text-brand"}`}>
                      {s.isActive ? "Remove access" : "Restore access"}
                    </button>
                  </ActionForm>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>

      <section className="card mt-6 max-w-xl p-5">
        <h2 className="text-base">Add someone</h2>
        <ActionForm action={addStaff} resetOnSuccess className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">Name</span>
            <input name="name" className="field" required />
          </label>
          <label className="block">
            <span className="label">Work email</span>
            <input name="email" type="email" className="field" required />
          </label>
          <label className="block">
            <span className="label">Role</span>
            <select name="role" className="field">
              <option value="staff">Staff: trips, bookings, refunds</option>
              <option value="owner">Owner: also manages staff</option>
            </select>
          </label>
          <div className="flex items-end">
            <button className="btn-primary w-full">Give access</button>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
