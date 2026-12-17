import type { Metadata } from "next";
import { ToastProvider } from "@/components/ui";
import { GuestForm } from "@/components/public/GuestForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Listado de invitados",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};

export default async function PublicGuestsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <ToastProvider>
      <GuestForm token={token} />
    </ToastProvider>
  );
}
