import { z } from "zod";
import { text } from "../../../common/validation";
import { OPERATIONAL_STAGES } from "../../../domain/types";
export const eventSchema = z
  .object({ stage: z.enum(OPERATIONAL_STAGES), note: text(1000) })
  .strict();
export type CreateEventoDto = z.infer<typeof eventSchema>;
