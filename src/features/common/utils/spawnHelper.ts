import { spawn, ChildProcess, SpawnOptions } from 'child_process';

/**
 * Result of a spawned process execution
 */
export interface SpawnResult {
  stdout: string;
  stderr: string;
}

/**
 * Error object for failed spawn processes
 */
export interface SpawnError extends Error {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Options for spawning a process
 */
export interface AsyncSpawnOptions extends SpawnOptions {
  // Additional options can be added here if needed
}

/**
 * Spawns a child process asynchronously and returns a promise
 * @param command - The command to run
 * @param args - Arguments to pass to the command
 * @param options - Spawn options
 * @returns Promise resolving to stdout/stderr or rejecting with error details
 */
export function spawnAsync(
  command: string, 
  args: string[] = [], 
  options: AsyncSpawnOptions = {}
): Promise<SpawnResult> {
  return new Promise((resolve, reject) => {
    const child: ChildProcess = spawn(command, args, options);
    let stdout = '';
    let stderr = '';

    if (child.stdout) {
      child.stdout.on('data', (data: Buffer) => {
        stdout += data.toString();
      });
    }

    if (child.stderr) {
      child.stderr.on('data', (data: Buffer) => {
        stderr += data.toString();
      });
    }

    child.on('error', (error: Error) => {
      reject(error);
    });

    child.on('close', (code: number | null) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const error = new Error(`Command failed with code ${code}: ${stderr || stdout}`) as SpawnError;
        error.code = code || -1;
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
      }
    });
  });
}