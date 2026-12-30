import { z } from 'zod';

/** Vertrag zwischen App und Server für die Google-Tabelle. Bewusst ohne Fotos, Hinweise und Zutaten. */
const tag = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const zahl = z.number().finite().min(0).max(100_000);
export const TabellenTag = z.object({
  datum: tag,
  vollstaendig: z.boolean(),
  ziel_kcal: zahl.nullable(),
  mahlzeiten: z.array(z.object({
    id: z.string().min(1).max(64), slot: z.enum(['Frühstück', 'Mittagessen', 'Abendessen', 'Snack']), titel: z.string().max(120),
    kcal: zahl, eiweiss: zahl, kohlenhydrate: zahl, fett: zahl, getraenke: z.string().max(400), getraenke_kcal: zahl,
  })).max(60),
});
const Angaben = z.object({
  geschlecht: z.enum(['m', 'w', 'x']), alter: zahl, groesse: zahl, zielgewicht: zahl, aktivitaet: zahl, tempo: zahl, tagesziel: zahl,
});
export const TabellenAnfrage = z.discriminatedUnion('aktion', [
  z.object({ aktion: z.literal('ziele') }),
  z.object({
    aktion: z.literal('speichern'), geraet: z.string().min(8).max(64),
    tage: z.array(TabellenTag).max(31).optional(),
    gewicht: z.array(z.object({ datum: tag, kg: zahl.nullable() })).max(400).optional(),
    angaben: Angaben.optional(),
  }),
]);
export type TabellenTag = z.infer<typeof TabellenTag>;
export type TabellenAnfrage = z.infer<typeof TabellenAnfrage>;
export type TabellenAngaben = z.infer<typeof Angaben>;
