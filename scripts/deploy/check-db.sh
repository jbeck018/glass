#!/bin/bash
# check-db.sh - Database health check script

set -e

# Function to check database
check_database() {
    local db_path=$1
    local db_name=$2
    
    if [ ! -f "$db_path" ]; then
        echo "ERROR: Database $db_name not found at $db_path"
        exit 1
    fi
    
    # Check if database is accessible
    if ! sqlite3 "$db_path" "SELECT 1;" > /dev/null 2>&1; then
        echo "ERROR: Cannot connect to $db_name database"
        exit 1
    fi
    
    # Check integrity
    integrity_result=$(sqlite3 "$db_path" "PRAGMA integrity_check;" 2>&1)
    if [ "$integrity_result" != "ok" ]; then
        echo "ERROR: Database $db_name integrity check failed: $integrity_result"
        exit 1
    fi
    
    # Check WAL mode
    journal_mode=$(sqlite3 "$db_path" "PRAGMA journal_mode;" 2>&1)
    if [ "$journal_mode" != "wal" ]; then
        echo "WARNING: Database $db_name not in WAL mode: $journal_mode"
    fi
    
    echo "✅ Database $db_name is healthy"
}

# Check main database
check_database "/data/main.db" "main"

# Check logs database
check_database "/data/logs.db" "logs"

echo "✅ All database checks passed"
exit 0