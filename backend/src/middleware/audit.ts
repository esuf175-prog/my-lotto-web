import { db } from '../db';
import { v4 as uuidv4 } from 'uuid';

export function logAudit(
  entityType: string,
  entityId: string,
  action: string,
  beforeValue: unknown,
  afterValue: unknown,
  performedBy: string
): void {
  db.prepare(`
    INSERT INTO audit_logs (id, entity_type, entity_id, action, before_value, after_value, performed_by, performed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uuidv4(),
    entityType,
    entityId,
    action,
    beforeValue ? JSON.stringify(beforeValue) : null,
    afterValue ? JSON.stringify(afterValue) : null,
    performedBy,
    Date.now()
  );
}
