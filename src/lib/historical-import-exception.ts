/**
 * Exception ciblée : la coopérative ECAKOOG peut importer d'anciens chargements
 * sans le blocage « dépassement de potentiel ». Les règles restent appliquées
 * après l'import (nouveaux chargements, potentiel recalculé en base).
 */
export const ECAKOOG_COOPERATIVE_ID = "bf470f5b-4d3f-4b69-b22c-53b45d0b47ae";

/** Vrai seulement si chaque registre du fichier appartient à ECAKOOG. */
export function isEcakoogHistoricalImport(registreCoopIds: (string | null | undefined)[]): boolean {
  return registreCoopIds.length > 0 && registreCoopIds.every((id) => id === ECAKOOG_COOPERATIVE_ID);
}
