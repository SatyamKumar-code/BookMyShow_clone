import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    actorName: {
      type: String,
      default: 'Admin',
      trim: true,
    },
    actorRole: {
      type: String,
      default: 'admin',
      trim: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    targetType: {
      type: String,
      default: 'System',
      trim: true,
    },
    targetId: {
      type: String,
      default: '',
      trim: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);

/**
 * Safely persist an Admin security/audit trail event without blocking primary mutations.
 */
export async function recordAuditLog({
  actor,
  action,
  targetType = 'System',
  targetId = '',
  summary,
  metadata = {},
}) {
  try {
    if (mongoose.connection.readyState !== 1) return null;
    return await AuditLog.create({
      actorId: actor?.id || null,
      actorName: actor?.name || 'Admin',
      actorRole: actor?.role || 'admin',
      action,
      targetType,
      targetId: String(targetId || ''),
      summary: String(summary || action).slice(0, 300),
      metadata,
    });
  } catch (err) {
    console.warn('[AuditLog] Failed to record entry:', err.message);
    return null;
  }
}
