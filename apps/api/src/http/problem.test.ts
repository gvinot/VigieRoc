import { DrizzleQueryError } from 'drizzle-orm';
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { describeError } from './problem';

describe('describeError', () => {
  it('garde le code et la contrainte d’une erreur SQL, jamais ses valeurs', () => {
    const cause = new pg.DatabaseError('Key (email)=(a@club.example) existe', 10, 'error');
    cause.code = '23505';
    cause.constraint = 'users_email_unique';
    const error = new Error('Création impossible', {
      cause: new DrizzleQueryError('insert into users', ['a@club.example', 'hachage'], cause),
    });
    const text = describeError(error);
    expect(text).toContain('Error : Création impossible');
    expect(text).toContain('Requête SQL refusée');
    expect(text).toContain('PostgreSQL 23505 users_email_unique');
    expect(text).toContain('problem.test.ts');
    expect(text).not.toMatch(/club\.example|hachage|insert into/);
  });
});
