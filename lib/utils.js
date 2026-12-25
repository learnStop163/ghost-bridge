import path from 'path';
import os from 'os';
import { exec } from 'child_process';
import { fileURLToPath } from 'url';

export function getExtensionPath() {
   // When bundled, we are in dist/cli.js, extension is at ../extension
   // When running from source (lib/utils.js), extension is at ../extension
   const __filename = fileURLToPath(import.meta.url);
   const currentDir = path.dirname(__filename);
   // Check if we're in dist/ or lib/
   if (currentDir.endsWith('/dist') || currentDir.endsWith('\\dist')) {
     return path.resolve(currentDir, '../extension');
   }
   return path.resolve(currentDir, '../extension');
}

export function getServerPath() {
    // When bundled, server is at dist/server.js
    // When running from source, server is at src/server.js
    const __filename = fileURLToPath(import.meta.url);
    const currentDir = path.dirname(__filename);
    if (currentDir.endsWith('/dist') || currentDir.endsWith('\\dist')) {
      return path.resolve(currentDir, 'server.js');
    }
    return path.resolve(currentDir, '../dist/server.js');
}

export function getUserExtensionDir() {
    return path.join(os.homedir(), '.ghost-bridge', 'extension');
}

export function getServerCommandConfig() {
    return {
      type: 'stdio',
      command: process.execPath,
      args: [getServerPath()]
    };
}

// Opens the PARENT directory in the file manager with targetPath selected, so the
// user can drag the folder itself into the browser's extensions page. Opening the
// folder instead would show its contents and force the user to go up one level.
// Resolves to true when the command succeeded.
// macOS is verified; the Windows and Linux commands are not tested yet.
export function revealInFileManager(targetPath) {
  const platform = os.platform();
  let command = '';

  if (platform === 'darwin') {
    command = `open -R "${targetPath}"`;
  } else if (platform === 'win32') {
    command = `explorer /select,"${targetPath}"`;
  } else {
    // xdg-open has no option to pre-select an item, so only the parent opens
    command = `xdg-open "${path.dirname(targetPath)}"`;
  }

  return new Promise((resolve) => {
    exec(command, (err) => {
      // explorer.exe exits with code 1 even when it opened the folder
      if (err && !(platform === 'win32' && err.code === 1)) {
        console.error(`Failed to open folder: ${err.message}`);
        resolve(false);
        return;
      }
      resolve(true);
    });
  });
}
