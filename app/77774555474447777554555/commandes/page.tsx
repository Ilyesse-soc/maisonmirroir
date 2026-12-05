import { requireAdminPage } from "@/lib/adminAuth";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function AdminOrders() {
  await requireAdminPage();
  redirect("/77774555474447777554555/dashboard/orders");
}
