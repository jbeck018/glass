#!/bin/bash
# migrate.sh - Database migration script for TrailBase

set -e

echo "🔄 Starting database migrations..."

# Ensure database directory exists
mkdir -p /data

# Initialize main database if it doesn't exist
if [ ! -f "/data/main.db" ]; then
    echo "📦 Initializing main database..."
    sqlite3 /data/main.db < /app/src/features/common/config/schema.sql
fi

# Initialize logs database if it doesn't exist
if [ ! -f "/data/logs.db" ]; then
    echo "📦 Initializing logs database..."
    sqlite3 /data/logs.db "
        CREATE TABLE IF NOT EXISTS logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            level TEXT,
            message TEXT,
            metadata TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON logs(timestamp);
        CREATE INDEX IF NOT EXISTS idx_logs_level ON logs(level);
    "
fi

# Enable WAL mode for better concurrency
echo "⚙️ Configuring database settings..."
sqlite3 /data/main.db "
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 10000;
    PRAGMA synchronous = NORMAL;
    PRAGMA cache_size = -64000;
    PRAGMA temp_store = MEMORY;
    PRAGMA mmap_size = 30000000000;
"

sqlite3 /data/logs.db "
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 10000;
    PRAGMA synchronous = NORMAL;
"

# Run TrailBase migrations
if [ -d "/app/migrations" ]; then
    echo "🚀 Running TrailBase migrations..."
    for migration in /app/migrations/*.sql; do
        if [ -f "$migration" ]; then
            echo "  Applying: $(basename $migration)"
            sqlite3 /data/main.db < "$migration"
        fi
    done
fi

# Verify database integrity
echo "✅ Verifying database integrity..."
sqlite3 /data/main.db "PRAGMA integrity_check;"
sqlite3 /data/logs.db "PRAGMA integrity_check;"

echo "✨ Migrations completed successfully!"