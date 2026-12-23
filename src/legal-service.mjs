import { searchLegalProvisions } from './legal-repository.mjs';
import { getDatabase, getSourceValidationStatus } from './nhost-db.mjs';

export async function searchAngolanLaw(query, limit = 6) {
  return searchLegalProvisions(getDatabase(), {
    query,
    sourceValidationStatus: getSourceValidationStatus(),
    limit
  });
}
