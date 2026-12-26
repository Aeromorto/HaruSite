import { redirect } from "next/navigation";
import { isAdmin } from "./adminAuth";

/**
 * Protege uma página administrativa diretamente. Layouts não bastam: uma
 * requisição RSC pode renderizar a página folha sem passar pelo layout.
 */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/login");
}
