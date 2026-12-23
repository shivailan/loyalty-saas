"use client";

import { useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  loyaltyProgramSchema,
  type LoyaltyProgramInput,
} from "@/lib/validations/loyalty-program";
import { saveProgram } from "./actions";
import { Button } from "@/components/ui/Button";
import { inputClass, labelClass, errorClass, successClass } from "@/lib/ui";

function modeButtonClass(active: boolean): string {
  return [
    "rounded-lg border p-3 text-left transition",
    active
      ? "border-yellow-500 bg-yellow-50 ring-1 ring-yellow-400"
      : "border-neutral-300 hover:border-neutral-400",
  ].join(" ");
}

export function ProgramForm({
  defaultValues,
}: {
  defaultValues: LoyaltyProgramInput;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<LoyaltyProgramInput>({
    resolver: zodResolver(loyaltyProgramSchema),
    defaultValues,
  });
  const { fields, append, remove } = useFieldArray({ control, name: "tiers" });
  const mode = watch("mode");

  async function onSubmit(data: LoyaltyProgramInput) {
    setServerError(null);
    setSaved(false);
    const result = await saveProgram(data);
    if (result.error) {
      setServerError(result.error);
    } else {
      setSaved(true);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div>
        <label className={labelClass} htmlFor="name">
          Nom du programme
        </label>
        <input id="name" className={`mt-1 ${inputClass}`} {...register("name")} />
        {errors.name && <p className={errorClass}>{errors.name.message}</p>}
      </div>

      {/* Choix du type de fidélité : passages ou points (exclusif). */}
      <div>
        <span className={labelClass}>Type de fidélité</span>
        <div className="mt-1 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setValue("mode", "stamps", { shouldValidate: true })}
            className={modeButtonClass(mode === "stamps")}
          >
            <span className="block text-sm font-medium text-neutral-900">
              Passages
            </span>
            <span className="block text-xs text-neutral-600">
              Ex : 10 passages = 1 récompense
            </span>
          </button>
          <button
            type="button"
            onClick={() => setValue("mode", "points", { shouldValidate: true })}
            className={modeButtonClass(mode === "points")}
          >
            <span className="block text-sm font-medium text-neutral-900">
              Points
            </span>
            <span className="block text-xs text-neutral-600">
              Points gagnés selon le montant
            </span>
          </button>
        </div>
      </div>

      {mode === "stamps" ? (
        <>
          <div>
            <label className={labelClass} htmlFor="visitsRequired">
              Nombre de passages requis
            </label>
            <input
              id="visitsRequired"
              type="number"
              className={`mt-1 ${inputClass}`}
              {...register("visitsRequired", { valueAsNumber: true })}
            />
            {errors.visitsRequired && (
              <p className={errorClass}>{errors.visitsRequired.message}</p>
            )}
          </div>
          <div>
            <label className={labelClass} htmlFor="rewardDescription">
              Récompense offerte
            </label>
            <input
              id="rewardDescription"
              placeholder="Ex : une boisson offerte"
              className={`mt-1 ${inputClass}`}
              {...register("rewardDescription")}
            />
            {errors.rewardDescription && (
              <p className={errorClass}>{errors.rewardDescription.message}</p>
            )}
          </div>
        </>
      ) : (
        <>
          <div>
            <label className={labelClass} htmlFor="pointsPerEuro">
              Points gagnés par euro dépensé
            </label>
            <input
              id="pointsPerEuro"
              type="number"
              step="0.01"
              min="0"
              className={`mt-1 ${inputClass}`}
              {...register("pointsPerEuro", { valueAsNumber: true })}
            />
            <p className="mt-1 text-xs text-neutral-500">
              Ex : 1 = 1 point par euro. 10 € dépensés donnent 10 points.
            </p>
            {errors.pointsPerEuro && (
              <p className={errorClass}>{errors.pointsPerEuro.message}</p>
            )}
          </div>

          <div>
            <span className={labelClass}>Paliers de récompense</span>
            <p className="mt-0.5 text-xs text-neutral-500">
              Le client échange ses points contre ces récompenses.
            </p>
            <div className="mt-2 flex flex-col gap-2">
              {fields.map((field, index) => (
                <div key={field.id} className="flex items-start gap-2">
                  <div className="w-24 shrink-0">
                    <input
                      type="number"
                      placeholder="points"
                      aria-label="Coût en points"
                      className={inputClass}
                      {...register(`tiers.${index}.pointsCost`, {
                        valueAsNumber: true,
                      })}
                    />
                    {errors.tiers?.[index]?.pointsCost && (
                      <p className={errorClass}>
                        {errors.tiers[index]?.pointsCost?.message}
                      </p>
                    )}
                  </div>
                  <div className="flex-1">
                    <input
                      placeholder="Ex : un menu offert"
                      aria-label="Récompense"
                      className={inputClass}
                      {...register(`tiers.${index}.rewardDescription`)}
                    />
                    {errors.tiers?.[index]?.rewardDescription && (
                      <p className={errorClass}>
                        {errors.tiers[index]?.rewardDescription?.message}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label="Supprimer le palier"
                    className="mt-2 px-1 text-lg leading-none text-neutral-400 hover:text-red-500"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => append({ pointsCost: 100, rewardDescription: "" })}
              className="mt-2 text-sm font-medium text-yellow-700 underline"
            >
              + Ajouter un palier
            </button>
            {errors.tiers?.root?.message && (
              <p className={errorClass}>{errors.tiers.root.message}</p>
            )}
          </div>
        </>
      )}

      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 rounded border-neutral-300 text-yellow-500 focus:ring-yellow-400"
          {...register("isActive")}
        />
        <span>
          <span className="block text-sm font-medium text-neutral-900">
            Programme actif
          </span>
          <span className="block text-sm text-neutral-600">
            Désactivez pour suspendre temporairement les nouvelles inscriptions
            et les scans, sans rien supprimer.
          </span>
        </span>
      </label>

      {serverError && <p className={errorClass}>{serverError}</p>}
      {saved && <p className={successClass}>Enregistré.</p>}
      <Button type="submit" disabled={isSubmitting} className="mt-2">
        {isSubmitting ? "Enregistrement..." : "Enregistrer"}
      </Button>
    </form>
  );
}
