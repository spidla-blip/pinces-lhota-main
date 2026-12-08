import { PincesDb } from './db';
import { DexieRepository } from './dexieRepo';
import type { Repository } from './repository';

export const db = new PincesDb();
export const repo: Repository = new DexieRepository(db);
export { DomainError } from './repository';
