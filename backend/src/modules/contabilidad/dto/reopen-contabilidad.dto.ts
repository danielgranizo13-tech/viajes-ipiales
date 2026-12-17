import { z } from "zod";
import { text } from "../../../common/validation";

export const noteSchema = z.object({ note: text(1000) }).strict();
export type ReopenContabilidadDto = z.infer<typeof noteSchema>;
