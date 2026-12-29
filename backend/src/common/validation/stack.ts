/**
 * Combines property decorators into one, applied exactly as if they were
 * written stacked above the property (TypeScript applies stacked decorators
 * bottom-up). Keeping that order matters: the validation pipe reports the
 * first failing rule in reading order (see validation.pipe.ts).
 *
 * @example
 *   const OptionalText = (max: number) => stack(IsOptional(), IsString(), MaxLength(max));
 *   // same as writing @IsOptional() @IsString() @MaxLength(max) on the field
 */
export function stack(...decorators: PropertyDecorator[]): PropertyDecorator {
  return (target, key) => {
    for (const decorator of [...decorators].reverse()) decorator(target, key);
  };
}
