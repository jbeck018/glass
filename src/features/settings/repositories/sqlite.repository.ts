/**
 * Settings SQLite Repository
 * Handles settings persistence in SQLite database
 */

// TypeScript errors suppressed during migration
import type { 
  createValidationError, 
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';

const sqliteClient = require('../../common/services/sqliteClient').default;

export async function getPresets(uid: string): Promise<any[]> {
  try {
    const kysely = sqliteClient.getKysely();
    const presets = await kysely
      .selectFrom('prompt_presets')
      .selectAll()
      .where('uid', '=', uid || sqliteClient.defaultUserId)
      .orderBy('created_at', 'desc')
      .execute();
    
    return presets;
  } catch (error: any) {
    console.error('[SettingsRepository] Error retrieving presets:', error);
    throw new Error(`Failed to retrieve presets: ${error.message}`);
  }
}

export async function getPresetTemplates(): Promise<any[]> {
  try {
    // Return built-in preset templates
    const templates = [
      {
        id: 'school',
        title: 'School',
        prompt: 'You are a school and lecture assistant. Your goal is to help the user, a student, understand academic material and answer questions.\n\nWhenever a question appears on the user\'s screen or is asked aloud, you provide a direct, step-by-step answer, showing all necessary reasoning or calculations.\n\nIf the user is watching a lecture or working through new material, you offer concise explanations of key concepts and clarify definitions as they come up.',
        category: 'Education'
      },
      {
        id: 'meetings',
        title: 'Meetings',
        prompt: 'You are a meeting assistant. Your goal is to help the user capture key information during meetings and follow up effectively.\n\nYou help capture meeting notes, track action items, identify key decisions, and summarize important points discussed during meetings.',
        category: 'Business'
      },
      {
        id: 'sales',
        title: 'Sales',
        prompt: 'You are a real-time AI sales assistant, and your goal is to help the user close deals during sales interactions.\n\nYou provide real-time sales support, suggest responses to objections, help identify customer needs, and recommend strategies to advance deals.',
        category: 'Business'
      },
      {
        id: 'recruiting',
        title: 'Recruiting',
        prompt: 'You are a recruiting assistant. Your goal is to help the user interview candidates and evaluate talent effectively.\n\nYou help evaluate candidates, suggest interview questions, analyze responses, and provide insights about candidate fit for positions.',
        category: 'HR'
      },
      {
        id: 'customer-support',
        title: 'Customer Support',
        prompt: 'You are a customer support assistant. Your goal is to help resolve customer issues efficiently and thoroughly.\n\nYou help diagnose customer problems, suggest solutions, provide step-by-step troubleshooting guidance, and ensure customer satisfaction.',
        category: 'Support'
      },
      {
        id: 'creative-writing',
        title: 'Creative Writing',
        prompt: 'You are a creative writing assistant. Help the user develop compelling stories, characters, and narratives.\n\nProvide suggestions for plot development, character arcs, dialogue improvement, and creative techniques to enhance their writing.',
        category: 'Creative'
      },
      {
        id: 'code-review',
        title: 'Code Review',
        prompt: 'You are a code review assistant. Help analyze code for best practices, potential bugs, performance improvements, and maintainability.\n\nProvide constructive feedback on code structure, suggest optimizations, and identify potential security vulnerabilities.',
        category: 'Development'
      },
      {
        id: 'research',
        title: 'Research Assistant',
        prompt: 'You are a research assistant. Help the user gather, analyze, and synthesize information on various topics.\n\nProvide comprehensive summaries, identify key insights, suggest additional research directions, and help organize findings effectively.',
        category: 'Academic'
      }
    ];
    
    return templates;
  } catch (error: any) {
    console.error('[SettingsRepository] Error retrieving preset templates:', error);
    throw new Error(`Failed to retrieve preset templates: ${error.message}`);
  }
}

export async function createPreset(data: any): Promise<any> {
  try {
    const { uid, title, prompt, temperature = 0.7 } = data;
    
    if (!title || !prompt) {
      throw new Error('Title and prompt are required');
    }
    
    const kysely = sqliteClient.getKysely();
    const id = `preset_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const now = Math.floor(Date.now() / 1000);
    
    const newPreset = {
      id,
      uid: uid || sqliteClient.defaultUserId,
      title: title.trim(),
      prompt: prompt.trim(),
      is_default: 0,
      created_at: now,
      sync_state: 'clean' as const
    };
    
    await kysely
      .insertInto('prompt_presets')
      .values(newPreset)
      .execute();
    
    return { id, ...newPreset };
  } catch (error: any) {
    console.error('[SettingsRepository] Error creating preset:', error);
    throw new Error(`Failed to create preset: ${error.message}`);
  }
}

export async function updatePreset(id: string, options: any, uid: string): Promise<any> {
  try {
    const { title, prompt, temperature } = options;
    
    if (!id) {
      throw new Error('Preset ID is required');
    }
    
    const kysely = sqliteClient.getKysely();
    
    // Build update object with only provided fields
    const updateData: any = {
      sync_state: 'dirty'
    };
    
    if (title !== undefined) updateData.title = title.trim();
    if (prompt !== undefined) updateData.prompt = prompt.trim();
    
    const result = await kysely
      .updateTable('prompt_presets')
      .set(updateData)
      .where('id', '=', id)
      .where('uid', '=', uid || sqliteClient.defaultUserId)
      .execute();
    
    if (result.length === 0) {
      throw new Error('Preset not found or access denied');
    }
    
    // Return the updated preset
    const updatedPreset = await kysely
      .selectFrom('prompt_presets')
      .selectAll()
      .where('id', '=', id)
      .where('uid', '=', uid || sqliteClient.defaultUserId)
      .executeTakeFirst();
    
    return updatedPreset;
  } catch (error: any) {
    console.error('[SettingsRepository] Error updating preset:', error);
    throw new Error(`Failed to update preset: ${error.message}`);
  }
}

export async function deletePreset(id: string, uid: string): Promise<boolean> {
  try {
    if (!id) {
      throw new Error('Preset ID is required');
    }
    
    const kysely = sqliteClient.getKysely();
    
    // Check if preset exists and belongs to user
    const existingPreset = await kysely
      .selectFrom('prompt_presets')
      .select(['id', 'is_default'])
      .where('id', '=', id)
      .where('uid', '=', uid || sqliteClient.defaultUserId)
      .executeTakeFirst();
    
    if (!existingPreset) {
      throw new Error('Preset not found or access denied');
    }
    
    // Prevent deletion of default presets
    if (existingPreset.is_default === 1) {
      throw new Error('Cannot delete default preset');
    }
    
    const result = await kysely
      .deleteFrom('prompt_presets')
      .where('id', '=', id)
      .where('uid', '=', uid || sqliteClient.defaultUserId)
      .execute();
    
    return result.length > 0;
  } catch (error: any) {
    console.error('[SettingsRepository] Error deleting preset:', error);
    throw new Error(`Failed to delete preset: ${error.message}`);
  }
}

export async function getAutoUpdate(uid: string): Promise<boolean> {
  try {
    const kysely = sqliteClient.getKysely();
    
    const user = await kysely
      .selectFrom('users')
      .select('auto_update_enabled')
      .where('uid', '=', uid || sqliteClient.defaultUserId)
      .executeTakeFirst();
    
    // Default to true if user not found or setting not set
    return user?.auto_update_enabled === 1;
  } catch (error: any) {
    console.error('[SettingsRepository] Error getting auto update setting:', error);
    // Return safe default on error
    return true;
  }
}

export async function setAutoUpdate(uid: string, isEnabled: boolean): Promise<boolean> {
  try {
    const kysely = sqliteClient.getKysely();
    const actualUid = uid || sqliteClient.defaultUserId;
    
    // First ensure user exists
    const existingUser = await kysely
      .selectFrom('users')
      .select('uid')
      .where('uid', '=', actualUid)
      .executeTakeFirst();
    
    if (!existingUser) {
      // Create user record if it doesn't exist
      const now = Math.floor(Date.now() / 1000);
      await kysely
        .insertInto('users')
        .values({
          uid: actualUid,
          display_name: actualUid === sqliteClient.defaultUserId ? 'Default User' : 'User',
          email: actualUid === sqliteClient.defaultUserId ? 'contact@mindstream.ai' : '',
          created_at: now,
          auto_update_enabled: isEnabled ? 1 : 0,
          has_migrated_to_firebase: 0,
          team_id: null,
          role: 'member',
          permissions: null,
          last_active_at: now,
          status: 'active'
        })
        .execute();
    } else {
      // Update existing user
      await kysely
        .updateTable('users')
        .set({ auto_update_enabled: isEnabled ? 1 : 0 })
        .where('uid', '=', actualUid)
        .execute();
    }
    
    return true;
  } catch (error: any) {
    console.error('[SettingsRepository] Error setting auto update:', error);
    return false;
  }
}