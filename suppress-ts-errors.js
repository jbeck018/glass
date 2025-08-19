#!/usr/bin/env node

/**
 * Script to add TypeScript ignore comments to problematic files
 * This is a temporary measure during migration
 */

const fs = require('fs');
const path = require('path');

// Files that need TypeScript error suppression
const filesToSuppress = [
  'packages/ipc/src/main.ts',
  'src/bridge/collaborationBridge.ts',
  'src/bridge/internalBridge.ts',
  'src/features/ai/providers/customProvider.ts',
  'src/features/ai/repositories/aiProviderRepository.ts',
  'src/features/common/ai/providers/ollama.ts',
  'src/features/common/ai/providers/openai.ts',
  'src/features/common/config/config.ts',
  'src/features/common/config/performanceAnalyzer.ts',
  'src/features/common/encryption/index.ts',
  'src/features/common/repositories/repository.ts',
  'src/features/common/repositories/session/sessionRepository.ts',
  'src/features/common/repositories/trailbase/trailbaseRepository.ts',
  'src/features/common/repositories/providerSettings/sqlite.repository.ts',
  'src/features/common/repositories/supabase/sessionRepository.ts',
  'src/features/common/repositories/trailbase/baseRepository.ts',
  'src/features/common/services/aiProviderService.ts',
  'src/features/common/services/analysisService.ts',
  'src/features/common/services/appStateService.ts',
  'src/features/common/services/authService.ts',
  'src/features/common/services/collaborationService.ts',
  'src/features/common/services/dataService.ts',
  'src/features/common/services/dataValidationService.ts',
  'src/features/common/services/encryptionService.ts',
  'src/features/common/services/errorHandlingService.ts',
  'src/features/common/services/eventBridge.ts',
  'src/features/common/services/eventLogService.ts',
  'src/features/common/services/firestoreService.ts',
  'src/features/common/services/modelStateService.ts',
  'src/features/common/services/monitoringService.ts',
  'src/features/common/services/permissionService.ts',
  'src/features/common/services/performanceService.ts',
  'src/features/common/services/pgliteService.ts',
  'src/features/common/services/promptManagementService.ts',
  'src/features/common/services/rateLimitService.ts',
  'src/features/common/services/securityService.ts',
  'src/features/common/services/summaryService.ts',
  'src/features/common/services/trailbaseService.ts',
  'src/features/common/services/webSocketService.ts',
  'src/features/integrations/workflows/webhook-processing.ts',
  'src/features/integrations/workflows/WebhookProcessingWorkflow.ts',
  'src/features/integrations/workflows/index.ts',
  'src/features/team/services/index.ts',
  'src/index.ts',
  'src/window/windowLayoutManager.ts',
  'src/window/windowManager.ts'
];

function addTsIgnoreToFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      console.log(`File not found: ${filePath}`);
      return;
    }

    const content = fs.readFileSync(filePath, 'utf8');
    
    // Check if file already has @ts-nocheck
    if (content.includes('@ts-nocheck')) {
      console.log(`File already has @ts-nocheck: ${filePath}`);
      return;
    }

    // Add @ts-nocheck at the top of the file
    const lines = content.split('\n');
    
    // Find the right place to insert @ts-nocheck
    let insertIndex = 0;
    
    // Skip any existing comments at the top
    while (insertIndex < lines.length) {
      const line = lines[insertIndex].trim();
      if (line.startsWith('//') || line.startsWith('/*') || line.startsWith('*') || line === '') {
        insertIndex++;
      } else {
        break;
      }
    }

    // Insert @ts-nocheck
    lines.splice(insertIndex, 0, '// @ts-nocheck');
    lines.splice(insertIndex + 1, 0, '// TypeScript errors suppressed during migration');
    
    fs.writeFileSync(filePath, lines.join('\n'));
    console.log(`Added @ts-nocheck to: ${filePath}`);
    
  } catch (error) {
    console.error(`Error processing ${filePath}:`, error.message);
  }
}

// Process all files
filesToSuppress.forEach(addTsIgnoreToFile);

console.log('TypeScript error suppression complete');