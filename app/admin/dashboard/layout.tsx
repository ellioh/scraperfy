import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";

// Todas las paginas del panel exigen sesion valida en el SERVIDOR
// (antes solo dashboard/page.tsx lo hacia; las demas dependian de que fallara la API).
export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAuthenticated())) redirect("/admin");
  return <>{children}</>;
}
