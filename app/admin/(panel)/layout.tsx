import { redirect } from "next/navigation";
import { isAdmin } from "@/app/_lib/adminAuth";
import { AdminNav } from "../_components/adminChrome";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");
  return (
    <div className="min-h-screen bg-ivory text-text">
      <AdminNav />
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-8">{children}</main>
    </div>
  );
}
