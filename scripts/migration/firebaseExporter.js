/**
 * Firebase to TrailBase Migration - Data Export Utility
 * Exports all Glass data from Firebase for migration to TrailBase
 */

const admin = require('firebase-admin');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');

class FirebaseExporter {
    constructor(serviceAccountPath, outputDir = './migration-data') {
        this.outputDir = outputDir;
        this.exportId = crypto.randomUUID();
        this.exportStart = new Date();
        this.stats = {
            totalRecords: 0,
            collections: {},
            errors: []
        };

        // Initialize Firebase Admin SDK
        try {
            const serviceAccount = require(serviceAccountPath);
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount),
                databaseURL: process.env.FIREBASE_DATABASE_URL
            });
            
            this.firestore = admin.firestore();
            console.log('Firebase Admin SDK initialized successfully');
        } catch (error) {
            console.error('Failed to initialize Firebase Admin SDK:', error);
            throw error;
        }
    }

    /**
     * Export all Glass collections from Firebase
     */
    async exportAll() {
        console.log(`Starting Firebase export - ID: ${this.exportId}`);
        
        // Ensure output directory exists
        await fs.mkdir(this.outputDir, { recursive: true });
        
        // Export all collections
        await this.exportUsers();
        await this.exportSessions();
        await this.exportTranscripts();
        await this.exportAIMessages();
        await this.exportPresets();
        await this.exportSettings();
        
        // Generate export summary
        await this.generateExportSummary();
        
        console.log(`Export completed. Total records: ${this.stats.totalRecords}`);
        return this.stats;
    }

    /**
     * Export users collection
     */
    async exportUsers() {
        console.log('Exporting users collection...');
        
        try {
            const usersRef = this.firestore.collection('users');
            const snapshot = await usersRef.get();
            
            const users = [];
            snapshot.forEach(doc => {
                users.push({
                    id: doc.id,
                    ...doc.data(),
                    _exportedAt: new Date().toISOString()
                });
            });
            
            await this.saveCollection('users', users);
            console.log(`Exported ${users.length} users`);
            
        } catch (error) {
            this.recordError('users', error);
        }
    }

    /**
     * Export sessions collection with nested collections
     */
    async exportSessions() {
        console.log('Exporting sessions collection...');
        
        try {
            const sessionsRef = this.firestore.collection('sessions');
            const snapshot = await sessionsRef.get();
            
            const sessions = [];
            
            for (const doc of snapshot.docs) {
                const sessionData = {
                    id: doc.id,
                    ...doc.data(),
                    _exportedAt: new Date().toISOString()
                };
                
                // Export nested collections for this session
                sessionData.transcripts = await this.exportNestedCollection(
                    doc.ref, 'transcripts'
                );
                sessionData.ai_messages = await this.exportNestedCollection(
                    doc.ref, 'aiMessages'
                );
                sessionData.summary = await this.exportNestedCollection(
                    doc.ref, 'summary'
                );
                
                sessions.push(sessionData);
            }
            
            await this.saveCollection('sessions', sessions);
            console.log(`Exported ${sessions.length} sessions`);
            
        } catch (error) {
            this.recordError('sessions', error);
        }
    }

    /**
     * Export standalone transcripts collection (if exists)
     */
    async exportTranscripts() {
        console.log('Exporting standalone transcripts...');
        
        try {
            const transcriptsRef = this.firestore.collection('transcripts');
            const snapshot = await transcriptsRef.get();
            
            const transcripts = [];
            snapshot.forEach(doc => {
                transcripts.push({
                    id: doc.id,
                    ...doc.data(),
                    _exportedAt: new Date().toISOString()
                });
            });
            
            if (transcripts.length > 0) {
                await this.saveCollection('standalone_transcripts', transcripts);
                console.log(`Exported ${transcripts.length} standalone transcripts`);
            }
            
        } catch (error) {
            // Transcripts collection might not exist as standalone
            console.log('No standalone transcripts collection found');
        }
    }

    /**
     * Export AI messages collection
     */
    async exportAIMessages() {
        console.log('Exporting AI messages collection...');
        
        try {
            const aiMessagesRef = this.firestore.collection('aiMessages');
            const snapshot = await aiMessagesRef.get();
            
            const aiMessages = [];
            snapshot.forEach(doc => {
                aiMessages.push({
                    id: doc.id,
                    ...doc.data(),
                    _exportedAt: new Date().toISOString()
                });
            });
            
            if (aiMessages.length > 0) {
                await this.saveCollection('ai_messages', aiMessages);
                console.log(`Exported ${aiMessages.length} AI messages`);
            }
            
        } catch (error) {
            console.log('No standalone AI messages collection found');
        }
    }

    /**
     * Export user presets
     */
    async exportPresets() {
        console.log('Exporting presets collection...');
        
        try {
            const presetsRef = this.firestore.collection('presets');
            const snapshot = await presetsRef.get();
            
            const presets = [];
            snapshot.forEach(doc => {
                presets.push({
                    id: doc.id,
                    ...doc.data(),
                    _exportedAt: new Date().toISOString()
                });
            });
            
            if (presets.length > 0) {
                await this.saveCollection('presets', presets);
                console.log(`Exported ${presets.length} presets`);
            }
            
        } catch (error) {
            this.recordError('presets', error);
        }
    }

    /**
     * Export user settings
     */
    async exportSettings() {
        console.log('Exporting settings collection...');
        
        try {
            const settingsRef = this.firestore.collection('settings');
            const snapshot = await settingsRef.get();
            
            const settings = [];
            snapshot.forEach(doc => {
                settings.push({
                    id: doc.id,
                    ...doc.data(),
                    _exportedAt: new Date().toISOString()
                });
            });
            
            if (settings.length > 0) {
                await this.saveCollection('settings', settings);
                console.log(`Exported ${settings.length} settings`);
            }
            
        } catch (error) {
            this.recordError('settings', error);
        }
    }

    /**
     * Export nested collection (subcollection)
     * @param {DocumentReference} parentRef - Parent document reference
     * @param {string} collectionName - Nested collection name
     * @returns {Promise<Array>} Nested collection data
     */
    async exportNestedCollection(parentRef, collectionName) {
        try {
            const snapshot = await parentRef.collection(collectionName).get();
            
            const nestedData = [];
            snapshot.forEach(doc => {
                nestedData.push({
                    id: doc.id,
                    ...doc.data(),
                    _parentId: parentRef.id,
                    _exportedAt: new Date().toISOString()
                });
            });
            
            return nestedData;
        } catch (error) {
            console.warn(`Failed to export nested collection ${collectionName}:`, error.message);
            return [];
        }
    }

    /**
     * Save collection data to file
     * @param {string} collectionName - Collection name
     * @param {Array} data - Collection data
     */
    async saveCollection(collectionName, data) {
        const filename = `${collectionName}.json`;
        const filepath = path.join(this.outputDir, filename);
        
        const exportData = {
            collection: collectionName,
            exportId: this.exportId,
            exportedAt: new Date().toISOString(),
            recordCount: data.length,
            data: data
        };
        
        await fs.writeFile(filepath, JSON.stringify(exportData, null, 2), 'utf8');
        
        // Update stats
        this.stats.totalRecords += data.length;
        this.stats.collections[collectionName] = {
            recordCount: data.length,
            filepath: filepath,
            success: true
        };
        
        // Also save as NDJSON for easier processing
        const ndjsonPath = path.join(this.outputDir, `${collectionName}.ndjson`);
        const ndjsonData = data.map(record => JSON.stringify(record)).join('\n');
        await fs.writeFile(ndjsonPath, ndjsonData, 'utf8');
    }

    /**
     * Record export error
     * @param {string} collection - Collection name
     * @param {Error} error - Error object
     */
    recordError(collection, error) {
        console.error(`Export error for ${collection}:`, error.message);
        this.stats.errors.push({
            collection,
            error: error.message,
            timestamp: new Date().toISOString()
        });
        
        this.stats.collections[collection] = {
            recordCount: 0,
            success: false,
            error: error.message
        };
    }

    /**
     * Generate export summary report
     */
    async generateExportSummary() {
        const summary = {
            exportId: this.exportId,
            startTime: this.exportStart.toISOString(),
            endTime: new Date().toISOString(),
            duration: Date.now() - this.exportStart.getTime(),
            stats: this.stats,
            metadata: {
                nodeVersion: process.version,
                platform: process.platform,
                exporterVersion: '1.0.0'
            }
        };
        
        const summaryPath = path.join(this.outputDir, 'export-summary.json');
        await fs.writeFile(summaryPath, JSON.stringify(summary, null, 2), 'utf8');
        
        // Generate human-readable report
        const report = this.generateHumanReadableReport(summary);
        const reportPath = path.join(this.outputDir, 'export-report.md');
        await fs.writeFile(reportPath, report, 'utf8');
        
        console.log(`Export summary saved to: ${summaryPath}`);
        console.log(`Export report saved to: ${reportPath}`);
    }

    /**
     * Generate human-readable export report
     * @param {Object} summary - Export summary data
     * @returns {string} Markdown report
     */
    generateHumanReadableReport(summary) {
        const { stats, startTime, endTime, duration } = summary;
        
        let report = `# Firebase Export Report\n\n`;
        report += `**Export ID:** ${this.exportId}\n`;
        report += `**Start Time:** ${startTime}\n`;
        report += `**End Time:** ${endTime}\n`;
        report += `**Duration:** ${Math.round(duration / 1000)} seconds\n\n`;
        
        report += `## Summary\n\n`;
        report += `- **Total Records:** ${stats.totalRecords}\n`;
        report += `- **Collections:** ${Object.keys(stats.collections).length}\n`;
        report += `- **Errors:** ${stats.errors.length}\n\n`;
        
        report += `## Collections\n\n`;
        for (const [name, info] of Object.entries(stats.collections)) {
            const status = info.success ? '✅' : '❌';
            report += `- **${name}:** ${status} ${info.recordCount} records\n`;
            if (!info.success) {
                report += `  - Error: ${info.error}\n`;
            }
        }
        
        if (stats.errors.length > 0) {
            report += `\n## Errors\n\n`;
            for (const error of stats.errors) {
                report += `- **${error.collection}:** ${error.error} (${error.timestamp})\n`;
            }
        }
        
        report += `\n## Next Steps\n\n`;
        report += `1. Review export data in the migration-data directory\n`;
        report += `2. Run data validation scripts\n`;
        report += `3. Execute data transformation pipeline\n`;
        report += `4. Import data into TrailBase\n`;
        
        return report;
    }

    /**
     * Validate export data integrity
     * @returns {Promise<Object>} Validation results
     */
    async validateExport() {
        console.log('Validating export data...');
        
        const validation = {
            valid: true,
            issues: []
        };
        
        try {
            // Check if all expected files exist
            const expectedFiles = ['users.json', 'sessions.json'];
            
            for (const filename of expectedFiles) {
                const filepath = path.join(this.outputDir, filename);
                try {
                    await fs.access(filepath);
                } catch {
                    validation.valid = false;
                    validation.issues.push(`Missing required file: ${filename}`);
                }
            }
            
            // Validate JSON structure of exported files
            for (const [collection, info] of Object.entries(this.stats.collections)) {
                if (info.success && info.filepath) {
                    try {
                        const content = await fs.readFile(info.filepath, 'utf8');
                        const parsed = JSON.parse(content);
                        
                        if (!parsed.data || !Array.isArray(parsed.data)) {
                            validation.valid = false;
                            validation.issues.push(`Invalid data structure in ${collection}.json`);
                        }
                        
                        if (parsed.recordCount !== parsed.data.length) {
                            validation.valid = false;
                            validation.issues.push(`Record count mismatch in ${collection}.json`);
                        }
                        
                    } catch (error) {
                        validation.valid = false;
                        validation.issues.push(`Failed to parse ${collection}.json: ${error.message}`);
                    }
                }
            }
            
        } catch (error) {
            validation.valid = false;
            validation.issues.push(`Validation error: ${error.message}`);
        }
        
        console.log(validation.valid ? 
            'Export validation passed ✅' : 
            `Export validation failed ❌ (${validation.issues.length} issues)`
        );
        
        return validation;
    }
}

module.exports = FirebaseExporter;

// CLI usage
if (require.main === module) {
    const serviceAccountPath = process.argv[2];
    const outputDir = process.argv[3] || './migration-data';
    
    if (!serviceAccountPath) {
        console.error('Usage: node firebaseExporter.js <service-account-path> [output-dir]');
        process.exit(1);
    }
    
    const exporter = new FirebaseExporter(serviceAccountPath, outputDir);
    
    exporter.exportAll()
        .then(stats => {
            console.log('Export completed successfully!');
            return exporter.validateExport();
        })
        .then(validation => {
            if (validation.valid) {
                console.log('Export validation passed ✅');
                process.exit(0);
            } else {
                console.error('Export validation failed ❌');
                validation.issues.forEach(issue => console.error(`- ${issue}`));
                process.exit(1);
            }
        })
        .catch(error => {
            console.error('Export failed:', error);
            process.exit(1);
        });
}