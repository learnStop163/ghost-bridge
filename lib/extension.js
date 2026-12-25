import chalk from 'chalk';
import { getUserExtensionDir, revealInFileManager } from './utils.js';
import fs from 'fs-extra';

export async function showExtension(options) {
    const extDir = getUserExtensionDir();
    
    // Check if it exists
    if (!fs.existsSync(extDir)) {
        console.log(chalk.yellow(`Extension directory not found at: ${extDir}`));
        console.log(chalk.white('Have you run `ghost-bridge init` yet?'));
        return;
    }

    console.log(chalk.bold('Chrome Extension Location:'));
    console.log(chalk.cyan(extDir));
    console.log('');
    console.log('To install in Chrome:');
    console.log('1. Go to chrome://extensions');
    console.log('2. Enable Developer Mode');
    console.log('3. Drag the directory above into that page, or click "Load unpacked" and select it.');

    if (options.open) {
        // Parent folder opened with the extension folder selected, ready to drag
        console.log(chalk.dim('Showing the folder in your file manager...'));
        await revealInFileManager(extDir);
    }
}
