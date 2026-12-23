import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ScanClient } from "./ScanClient";

export default async function ScanPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id")
    .single();

  const { data: program } = merchant
    ? await supabase
        .from("loyalty_programs")
        .select("id, mode, points_per_euro")
        .eq("merchant_id", merchant.id)
        .maybeSingle()
    : { data: null };

  const isPoints = program?.mode === "points";

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold text-neutral-900">Scanner</h1>
      <p className="mt-1 text-sm text-neutral-600">
        {isPoints
          ? "Scannez le QR code du client, puis saisissez le montant pour créditer ses points."
          : "Présentez la caméra devant le QR code de la carte du client : le passage est ajouté tout seul."}
      </p>
      <ScanClient
        mode={isPoints ? "points" : "stamps"}
        pointsPerEuro={program?.points_per_euro ?? 1}
      />
    </div>
  );
}
