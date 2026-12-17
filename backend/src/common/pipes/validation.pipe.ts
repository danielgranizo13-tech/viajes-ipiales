import { BadRequestException, Injectable, PipeTransform } from "@nestjs/common";
import { z } from "zod";

export function parse<T extends z.ZodTypeAny>(
  schema: T,
  input: unknown,
): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException({
      message: "Revisa los campos enviados.",
      errors: result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
  return result.data;
}

@Injectable()
export class SchemaValidationPipe<
  T extends z.ZodTypeAny,
> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(input: unknown): z.infer<T> {
    return parse(this.schema, input);
  }
}
