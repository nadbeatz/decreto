const MAX_LIMIT = 20;

export async function searchLegalProvisions(
  db,
  { query, sourceValidationStatus, limit = 6 } = {}
) {
  const q = String(query ?? '').trim();
  if (!q) throw new TypeError('query must not be blank');
  if (!sourceValidationStatus) {
    throw new TypeError('sourceValidationStatus must be explicitly configured');
  }

  const safeLimit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number.isInteger(limit) ? limit : 6)
  );

  const { rows } = await db.query(
    `
      WITH search_terms AS (
        SELECT plainto_tsquery('portuguese', $1) AS query
      )
      SELECT
        la.id AS act_id,
        la.jurisdiction,
        la.act_type,
        la.act_number,
        la.act_year,
        la.official_title,
        la.status AS legal_status,
        la.effective_from AS act_effective_from,
        la.effective_until AS act_effective_until,
        lv.id AS version_id,
        lv.version_label,
        lv.published_at,
        lv.effective_from AS version_effective_from,
        lv.effective_until AS version_effective_until,
        lv.is_consolidated,
        ls.id AS source_id,
        ls.title AS source_title,
        ls.official_identifier,
        ls.source_url,
        ls.validation_status,
        lp.id AS provision_id,
        lp.provision_type,
        lp.provision_number,
        lp.heading,
        lp.body,
        lp.ordinal,
        ts_rank(
          to_tsvector('portuguese', coalesce(lp.heading, '') || ' ' || lp.body),
          search_terms.query
        ) AS relevance
      FROM legal_provisions lp
      JOIN legal_versions lv ON lv.id = lp.version_id
      JOIN legal_acts la ON la.id = lv.act_id
      JOIN legal_sources ls ON ls.id = lv.source_id
      CROSS JOIN search_terms
      WHERE la.jurisdiction = 'AO'
        AND lv.verified = TRUE
        AND ls.validation_status = $2
        AND to_tsvector(
          'portuguese',
          coalesce(lp.heading, '') || ' ' || lp.body
        ) @@ search_terms.query
      ORDER BY relevance DESC, lp.ordinal ASC
      LIMIT $3
    `,
    [q, sourceValidationStatus, safeLimit]
  );

  return rows;
}
