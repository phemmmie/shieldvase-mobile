// expo-clipboard is required lazily inside a try/catch so older OTA-update
// binaries that lack the ExpoClipboard native module degrade to a no-op
// instead of crashing at module scope (which hangs the splash screen).
export async function copyText(text: string): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Clipboard = require('expo-clipboard');
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}
