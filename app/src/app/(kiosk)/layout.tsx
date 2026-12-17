import { ToastProvider } from "@/components/ui";

export const dynamic = "force-dynamic";

export default function KioskLayout({ children }: { children: React.ReactNode }) {
  return <ToastProvider>{children}</ToastProvider>;
}
