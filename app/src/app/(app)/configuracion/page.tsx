import { requirePageUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "Configuración" };

export default async function SettingsPage() {
  await requirePageUser(["ADMIN"]);
  return <SettingsForm initial={await getSettings()} />;
}
