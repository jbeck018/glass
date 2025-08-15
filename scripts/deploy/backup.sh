#!/bin/bash
# backup.sh - Automated backup script for SQLite databases

set -e

# Configuration
BACKUP_DIR="/data/backups"
RETENTION_DAYS=7
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
S3_BUCKET=${BACKUP_S3_BUCKET:-""}
BACKUP_ENCRYPTION_KEY=${BACKUP_ENCRYPTION_KEY:-""}

# Create backup directory
mkdir -p "$BACKUP_DIR"

echo "🔄 Starting database backup at $TIMESTAMP..."

# Function to perform backup
backup_database() {
    local db_path=$1
    local db_name=$2
    local backup_file="$BACKUP_DIR/${db_name}_${TIMESTAMP}.db"
    
    echo "  Backing up $db_name..."
    
    # Create backup using SQLite's backup API
    sqlite3 "$db_path" ".backup '$backup_file'"
    
    # Compress the backup
    gzip -9 "$backup_file"
    backup_file="${backup_file}.gz"
    
    # Encrypt if key is provided
    if [ -n "$BACKUP_ENCRYPTION_KEY" ]; then
        echo "  Encrypting backup..."
        openssl enc -aes-256-cbc -salt -in "$backup_file" \
            -out "${backup_file}.enc" \
            -k "$BACKUP_ENCRYPTION_KEY"
        rm "$backup_file"
        backup_file="${backup_file}.enc"
    fi
    
    # Upload to S3 if configured
    if [ -n "$S3_BUCKET" ]; then
        echo "  Uploading to S3..."
        aws s3 cp "$backup_file" "s3://$S3_BUCKET/backups/$(basename $backup_file)" \
            --storage-class GLACIER_IR
    fi
    
    echo "  ✅ Backup completed: $(basename $backup_file)"
}

# Backup main database
backup_database "/data/main.db" "main"

# Backup logs database
backup_database "/data/logs.db" "logs"

# Backup tenant databases if they exist
if [ -d "/data/tenants" ]; then
    for tenant_db in /data/tenants/*.db; do
        if [ -f "$tenant_db" ]; then
            tenant_name=$(basename "$tenant_db" .db)
            backup_database "$tenant_db" "tenant_${tenant_name}"
        fi
    done
fi

# Clean up old backups
echo "🧹 Cleaning up old backups..."
find "$BACKUP_DIR" -type f -mtime +$RETENTION_DAYS -delete

# Report backup sizes
echo "📊 Backup summary:"
du -sh "$BACKUP_DIR"/* | tail -10

echo "✨ Backup process completed successfully!"

# Send notification if webhook is configured
if [ -n "$BACKUP_WEBHOOK_URL" ]; then
    curl -X POST "$BACKUP_WEBHOOK_URL" \
        -H "Content-Type: application/json" \
        -d "{\"status\":\"success\",\"timestamp\":\"$TIMESTAMP\",\"type\":\"database_backup\"}"
fi