import { access, rename, rm } from 'node:fs/promises';

async function pathExists(path, fs) {
  try {
    await fs.access(path);
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT') return false;
    throw error;
  }
}

export async function replaceDirectoryAtomically({ stagedPath, targetPath, backupPath, fs = { access, rename, rm } }) {
  const hadTarget = await pathExists(targetPath, fs);
  let targetBackedUp = false;

  try {
    if (hadTarget) {
      await fs.rename(targetPath, backupPath);
      targetBackedUp = true;
    }

    await fs.rename(stagedPath, targetPath);
  } catch (replacementError) {
    if (targetBackedUp) {
      try {
        await fs.rename(backupPath, targetPath);
        targetBackedUp = false;
      } catch (rollbackError) {
        throw new AggregateError(
          [replacementError, rollbackError],
          'Failed to install the staged client and failed to restore the previous client.',
        );
      }
    }
    throw replacementError;
  }

  if (targetBackedUp) {
    await fs.rm(backupPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
  }
}
