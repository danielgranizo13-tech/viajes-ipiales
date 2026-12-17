import { z } from "zod";
import { text } from "../../../common/validation";

export const incidentSchema = z
  .object({ note: text(1000), blocked: z.boolean() })
  .strict();
export type UpdateIncidenteDto = z.infer<typeof incidentSchema>;
