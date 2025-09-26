#!/bin/bash

# PostgreSQL Backup Script for Multi-Tenant SaaS
# This script performs automated backups with tenant isolation

set -e

# Configuration
BACKUP_DIR="/backup/archives"
RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-30}
POSTGRES_HOST="postgres"
POSTGRES_DB="boilerplate"
POSTGRES_USER="postgres"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-password}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/backup_${TIMESTAMP}.sql.gz"

# Ensure backup directory exists
mkdir -p "$BACKUP_DIR"

# Log function
log() {
    echo "[$(date +'%Y-%m-%d %H:%M:%S')] $1"
}

log "Starting PostgreSQL backup..."

# Perform backup using pg_dump
log "Creating backup file: $BACKUP_FILE"
PGPASSWORD="$POSTGRES_PASSWORD" pg_dump \
    -h "$POSTGRES_HOST" \
    -U "$POSTGRES_USER" \
    -d "$POSTGRES_DB" \
    --no-password \
    --verbose \
    --format=custom \
    --compress=9 \
    --file="$BACKUP_FILE"

# Verify backup file was created and has content
if [ -f "$BACKUP_FILE" ] && [ -s "$BACKUP_FILE" ]; then
    log "Backup completed successfully: $BACKUP_FILE"
    log "Backup size: $(du -h "$BACKUP_FILE" | cut -f1)"
else
    log "ERROR: Backup failed or file is empty"
    exit 1
fi

# Clean up old backups
log "Cleaning up backups older than $RETENTION_DAYS days..."
find "$BACKUP_DIR" -name "backup_*.sql.gz" -type f -mtime +$RETENTION_DAYS -delete

# List remaining backups
log "Remaining backups:"
ls -lh "$BACKUP_DIR"/*.sql.gz 2>/dev/null || echo "No backup files found"

log "Backup process completed successfully"