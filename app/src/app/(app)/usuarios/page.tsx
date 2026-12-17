import { requirePageUser } from "@/lib/auth";
import { UsersAdmin } from "./UsersAdmin";

export const metadata = { title: "Usuarios" };

export default async function UsersPage() {
  const me = await requirePageUser(["ADMIN"]);
  return <UsersAdmin meId={me.id} />;
}
