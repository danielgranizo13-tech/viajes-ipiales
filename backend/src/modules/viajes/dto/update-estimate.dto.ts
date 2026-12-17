import { z } from "zod";
import { text } from "../../../common/validation";

export const estimateSchema = z
  .object({
    estimatedAvailableAt: z.string().datetime({ offset: true }),
    note: text(1000),
  })
  .strict();
export type UpdateEstimateDto = z.infer<typeof estimateSchema>;
