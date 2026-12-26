/**
 * Atomic persistence adapter for the decree.ao document intake and review queue.
 * The caller supplies the Nhost PostgreSQL pool; this module never reads credentials.
 */
export function createNhostDocumentStore({ pool } = {}) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('A PostgreSQL pool connected to the dedicated Nhost database is required.');
  }

  return Object.freeze({
    async enqueue(sheet, queueItem) {
      if (!sheet?.id || !sheet?.deduplicationKey || !sheet?.officialUrl) {
        throw new TypeError('A documentary sheet with id, deduplication key and official URL is required.');
      }
      if (!queueItem?.id || queueItem.documentId !== sheet.id) {
        throw new TypeError('A review queue item linked to the documentary sheet is required.');
      }
      if (sheet.legalValidationStatus !== 'not_validated' ||
          queueItem.legalValidationStatus !== 'not_validated' ||
          queueItem.status !== 'pending_review') {
        throw new TypeError('New intake records must remain pending and legally unvalidated.');
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const inserted = await client.query(
          `
            INSERT INTO document_intake_records (
              id, deduplication_key, title, institution, official_url,
              publication_date, excerpt, source_type, source_verification,
              legal_validation_status, workflow_status, theme,
              legal_metadata, missing_fields, discovered_at
            ) VALUES (
              $1, $2, $3, $4, $5,
              $6, $7, $8, $9,
              'not_validated', 'awaiting_review', $10,
              $11::jsonb, $12::jsonb, $13
            )
            ON CONFLICT (deduplication_key) DO NOTHING
            RETURNING id
          `,
          [
            sheet.id,
            sheet.deduplicationKey,
            sheet.title,
            sheet.institution,
            sheet.officialUrl,
            sheet.publicationDate,
            sheet.excerpt,
            sheet.sourceType,
            sheet.sourceVerification,
            sheet.theme,
            JSON.stringify(sheet.legalMetadata ?? {}),
            JSON.stringify(sheet.missingFields ?? []),
            sheet.discoveredAt
          ]
        );

        if (!inserted.rows.length) {
          await client.query('COMMIT');
          return Object.freeze({ inserted: false, documentId: null });
        }

        await client.query(
          `
            INSERT INTO legal_review_queue (
              id, document_id, priority, status,
              legal_validation_status, missing_fields, created_at
            ) VALUES ($1, $2, $3, 'pending_review', 'not_validated', $4::jsonb, $5)
          `,
          [
            queueItem.id,
            sheet.id,
            queueItem.priority,
            JSON.stringify(queueItem.missingFields ?? []),
            queueItem.createdAt
          ]
        );

        await client.query('COMMIT');
        return Object.freeze({ inserted: true, documentId: sheet.id });
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { /* preserve original error */ }
        throw error;
      } finally {
        client.release();
      }
    }
  });
}
