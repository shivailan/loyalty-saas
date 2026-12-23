"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  loyaltyProgramSchema,
  type LoyaltyProgramInput,
} from "@/lib/validations/loyalty-program";

export async function saveProgram(
  input: LoyaltyProgramInput,
): Promise<{ error: string | null }> {
  const parsed = loyaltyProgramSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données invalides" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "Vous devez être connecté." };
  }

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id")
    .single();
  if (!merchant) {
    return { error: "Établissement introuvable." };
  }

  const { data: existingProgram } = await supabase
    .from("loyalty_programs")
    .select("id")
    .eq("merchant_id", merchant.id)
    .maybeSingle();

  const payload = {
    name: parsed.data.name,
    mode: parsed.data.mode,
    visits_required: parsed.data.visitsRequired,
    // La colonne reward_description est NOT NULL : en mode points elle n'est pas
    // utilisée (ce sont les paliers qui comptent), on met donc un libellé par défaut.
    reward_description:
      parsed.data.mode === "stamps"
        ? parsed.data.rewardDescription
        : parsed.data.rewardDescription.trim() || "Récompense fidélité",
    points_per_euro: parsed.data.pointsPerEuro,
    is_active: parsed.data.isActive,
  };

  let programId = existingProgram?.id ?? null;

  if (existingProgram) {
    const { error } = await supabase
      .from("loyalty_programs")
      .update(payload)
      .eq("id", existingProgram.id);
    if (error) {
      return { error: error.message };
    }
  } else {
    const { data: inserted, error } = await supabase
      .from("loyalty_programs")
      .insert({ ...payload, merchant_id: merchant.id })
      .select("id")
      .single();
    if (error || !inserted) {
      return { error: error?.message ?? "Création du programme impossible." };
    }
    programId = inserted.id;
  }

  // Paliers de récompense (mode points) : on remplace la liste existante par
  // celle du formulaire. On garde la liste propre même en mode passages.
  if (programId) {
    const { error: deleteError } = await supabase
      .from("reward_tiers")
      .delete()
      .eq("loyalty_program_id", programId);
    if (deleteError) {
      return { error: deleteError.message };
    }
    if (parsed.data.mode === "points" && parsed.data.tiers.length > 0) {
      const rows = parsed.data.tiers.map((tier, index) => ({
        loyalty_program_id: programId,
        points_cost: tier.pointsCost,
        reward_description: tier.rewardDescription,
        position: index,
      }));
      const { error: insertError } = await supabase
        .from("reward_tiers")
        .insert(rows);
      if (insertError) {
        return { error: insertError.message };
      }
    }
  }

  revalidatePath("/dashboard/program");
  return { error: null };
}
