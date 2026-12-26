import { requireAdmin } from "@/app/_lib/requireAdmin";
import { siteUrl } from "@/app/_lib/site";
import { maybePurgeExpiredData } from "@/app/_lib/maintenance";
import { AdminNav } from "../_components/adminNav";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  await maybePurgeExpiredData();
  return (
    <div className="flex min-h-screen flex-col bg-ivory text-text">
      <AdminNav siteUrl={siteUrl()} />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:gap-8 sm:px-6 sm:py-10">
        {children}
      </main>
    </div>
  );
}
