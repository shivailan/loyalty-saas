import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProgramForm } from "./ProgramForm";
import { Card } from "@/components/ui/Card";

export default async function ProgramPage() {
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
  if (!merchant) {
    redirect("/login");
  }

  const { data: program } = await supabase
    .from("loyalty_programs")
    .select("id, name, mode, visits_required, reward_description, points_per_euro, is_active")
    .eq("merchant_id", merchant.id)
    .maybeSingle();

  const { data: tiers } = program
    ? await supabase
        .from("reward_tiers")
        .select("points_cost, reward_description")
        .eq("loyalty_program_id", program.id)
        .order("position", { ascending: true })
    : { data: null };

  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-bold text-neutral-900">
        Règles de fidélité
      </h1>
      <p className="mt-1 text-sm text-neutral-600">
        Choisissez entre une carte à passages ou un système de points, et
        définissez les récompenses offertes à vos clients.
      </p>
      <Card className="mt-6">
        <ProgramForm
          defaultValues={{
            name: program?.name ?? "Carte de fidélité",
            mode: (program?.mode as "stamps" | "points") ?? "stamps",
            visitsRequired: program?.visits_required ?? 10,
            rewardDescription: program?.reward_description ?? "",
            pointsPerEuro: program?.points_per_euro ?? 1,
            tiers:
              tiers?.map((tier) => ({
                pointsCost: tier.points_cost,
                rewardDescription: tier.reward_description,
              })) ?? [],
            isActive: program?.is_active ?? true,
          }}
        />
      </Card>
    </div>
  );
}
