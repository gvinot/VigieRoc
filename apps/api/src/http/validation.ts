import { Injectable, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { ProblemException } from './problem';

/**
 * Phase D : toute entrée est validée par le schéma du contrat. Le refus nomme les champs, jamais
 * les valeurs reçues. S'emploie dans un contrôleur : `@Body(new Validated(SignInSchema))`.
 */
@Injectable()
export class Validated<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(input: unknown): z.output<S> {
    const result = this.schema.safeParse(input);
    if (result.success) return result.data;
    const detail = result.error.issues
      .map((i) => (i.path.length === 0 ? i.message : `${i.path.join('.')} : ${i.message}`))
      .join(' ; ');
    throw new ProblemException(400, 'request.invalid', 'Requête invalide', detail);
  }
}
