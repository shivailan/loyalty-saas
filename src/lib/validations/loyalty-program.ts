import { z } from "zod";

export const rewardTierSchema = z.object({
  pointsCost: z
    .number()
    .int("Doit être un nombre entier")
    .min(1, "Au moins 1 point")
    .max(100000, "100000 points maximum"),
  rewardDescription: z.string().min(1, "Décrivez la récompense"),
});

export const loyaltyProgramSchema = z
  .object({
    name: z.string().min(2, "Le nom doit contenir au moins 2 caractères"),
    /** « stamps » = passages (défaut) ; « points » = points au montant. */
    mode: z.enum(["stamps", "points"]),
    visitsRequired: z
      .number()
      .int("Doit être un nombre entier")
      .min(1, "Il faut au moins 1 passage")
      .max(100, "100 passages maximum"),
    rewardDescription: z.string(),
    /** Points gagnés par euro dépensé (mode points). */
    pointsPerEuro: z
      .number()
      .positive("Le ratio doit être supérieur à 0")
      .max(1000, "Ratio trop élevé"),
    /** Paliers de récompense (mode points). */
    tiers: z.array(rewardTierSchema).max(20, "20 paliers maximum"),
    isActive: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "stamps" && data.rewardDescription.trim().length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rewardDescription"],
        message: "Décrivez la récompense (au moins 3 caractères)",
      });
    }
    if (data.mode === "points" && data.tiers.length < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tiers"],
        message: "Ajoutez au moins un palier de récompense",
      });
    }
  });

export type RewardTierInput = z.infer<typeof rewardTierSchema>;
export type LoyaltyProgramInput = z.infer<typeof loyaltyProgramSchema>;
