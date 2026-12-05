import { requireAdminPage } from "@/lib/adminAuth";
import AdminSessionControls from "@/components/AdminSessionControls";
import Link from "next/link";
import "./admin.css";
export const dynamic = "force-dynamic";
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdminPage();
  return (
    <>
      <AdminSessionControls />
      <div className="admin-shell">
        <aside className="admin-sidebar" aria-label="Navigation administrative">
          <Link className="admin-brand" href="/77774555474447777554555/dashboard">MAISON MIROIR</Link>
          <nav>
            <Link href="/77774555474447777554555/dashboard">Tableau de bord</Link>
            <Link href="/77774555474447777554555/dashboard/subscribers">Abonnées</Link>
            <Link href="/77774555474447777554555/dashboard/newsletter">Campagnes</Link>
            <Link href="/77774555474447777554555/dashboard/miroir-ai">Miroir AI</Link>
            <Link href="/77774555474447777554555/dashboard/calendar">Calendrier</Link>
            <Link href="/77774555474447777554555/dashboard/settings">Paramètres</Link>
            <Link href="/77774555474447777554555/dashboard/orders">Commandes</Link>
            <Link href="/77774555474447777554555/dashboard/audience">Audience en direct</Link>
            <Link href="/77774555474447777554555/dashboard/inventory">Stocks</Link>
            <Link href="/77774555474447777554555/dashboard/promotions">Promotions</Link>
            <Link href="/77774555474447777554555/dashboard/customers">Clients</Link>
          </nav>
        </aside>
        <div className="admin-content">{children}</div>
      </div>
    </>
  );
}
