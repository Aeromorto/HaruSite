import { redirect } from "next/navigation";
import { isAdmin } from "@/app/_lib/adminAuth";
import { maybePurgeExpiredData } from "@/app/_lib/maintenance";
import { AdminNav } from "../_components/adminChrome";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");
  await maybePurgeExpiredData();
  return (
    <div className="admin-root">
      <AdminNav />
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-8">{children}</main>
    </div>
  );
}
