export interface AuditLog {
	id: string;
	occurredAt: string;
	userId: string | null;
	userEmail: string | null;
	action: string;
	entityType: string;
	entityId: string;
	changes: string | null;
	origin: string | null;
}
