import { z } from 'zod';

/** Vertrag zwischen App, Server und KI. Nährwerte immer pro 100 g, damit Mengen korrigierbar bleiben. */
export const FoodItem = z.object({
  name: z.string(),
  gramm: z.number(),
  gramm_min: z.number(),
  gramm_max: z.number(),
  kcal_100: z.number(),
  eiweiss_100: z.number(),
  kohlenhydrate_100: z.number(),
  fett_100: z.number(),
  alkohol: z.boolean(),
  getraenk: z.boolean(),
  unsicher: z.boolean(),
});

export const Analysis = z.object({
  ist_essen: z.boolean(),
  titel: z.string(),
  positionen: z.array(FoodItem),
  rueckfrage: z.object({ frage: z.string(), antworten: z.array(z.string()) }).nullable(),
});

export type FoodItem = z.infer<typeof FoodItem>;
export type Analysis = z.infer<typeof Analysis>;

export const AnalyzeRequest = z
  .object({
    bild: z.string().regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).max(4_000_000).optional(),
    text: z.string().trim().max(600).optional(),
  })
  .refine((r) => r.bild || r.text, 'Foto oder Beschreibung fehlt');

export type AnalyzeRequest = z.infer<typeof AnalyzeRequest>;
