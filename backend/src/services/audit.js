import { dbInsert } from './db.js';

export async function logAudit({ userId, action, entityType, entityId, details, ip }) {
  await dbInsert('audit_logs', {
    user_id: userId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    details: details || {},
    ip_address: ip,
  });
}

export async function logActivity({ userId, action, details }) {
  await dbInsert('activity_logs', {
    user_id: userId,
    action,
    details: details || {},
  });
}

export async function createNotification({ userId, type, title, message, metadata }) {
  await dbInsert('notifications', {
    user_id: userId,
    type,
    title,
    message,
    metadata: metadata || {},
    is_read: false,
  });
}
