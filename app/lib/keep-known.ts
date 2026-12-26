/**
 * Filtre un objet en ne conservant que les valeurs "connues".
 *
 * Avec un merge Firestore, une cle absente conserve la valeur stockee,
 * alors que null l'effacerait. On retire donc null, undefined, NaN et les
 * tableaux vides. Les zeros ne sont retires que pour les cles listees dans
 * zeroIsUnknown. Les autres valeurs (dates, sentinelles Firestore, false,
 * 0, chaine vide) sont conservees par reference. L'entree n'est pas modifiee.
 */
export function onlyKnown<T extends object>(
  data: T,
  zeroIsUnknown: readonly (keyof T)[] = []
): Partial<T> {
  const result: Partial<T> = {};

  for (const key of Object.keys(data) as (keyof T)[]) {
    const value = data[key];

    if (value === null || value === undefined) continue;
    if (typeof value === "number" && Number.isNaN(value)) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    if (value === 0 && zeroIsUnknown.includes(key)) continue;

    (result as Record<keyof T, unknown>)[key] = value;
  }

  return result;
}
