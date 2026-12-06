import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeManifest } from './scan-notes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const NOTES_DIR = path.join(ROOT_DIR, 'notes');

function runBuild() {
  const { manifest, targetPath, updatedFiles } = writeManifest(ROOT_DIR, { applyTransforms: true });
  console.log(
    `[megahub] Indexed ${manifest.noteCount} note(s), ${manifest.conceptCount} concept(s), updated ${updatedFiles} themed note(s) -> ${path.relative(ROOT_DIR, targetPath)}`
  );
  for (const n of manifest.notes) {
    const code = n.courseCode ? `[${n.courseCode}] ` : '';
    const mode = n.isStandalone ? 'standalone' : 'themed';
    console.log(
      `  ${n.folio}  ${code}${n.title}  (${n.domain} · ${mode} · ${n.outgoingLinks.length} out / ${n.backlinks.length} backlinks)`
    );
  }
}

runBuild();

if (process.argv.includes('--watch')) {
  if (!fs.existsSync(NOTES_DIR)) {
    fs.mkdirSync(NOTES_DIR, { recursive: true });
  }
  console.log(`[megahub] Watching ${NOTES_DIR} for .html changes (Ctrl+C to stop)...`);
  let timer = null;
  let isBuilding = false;
  const schedule = () => {
    if (isBuilding) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      isBuilding = true;
      try {
        runBuild();
      } catch (err) {
        console.error('[megahub] Scan error (retrying in 500ms):', err.message);
        setTimeout(() => {
          try {
            runBuild();
          } catch (retryErr) {
            console.error('[megahub] Retry failed:', retryErr.message);
          }
        }, 500);
      } finally {
        setTimeout(() => {
          isBuilding = false;
        }, 250);
      }
    }, 250);
  };

  const watcher = fs.watch(NOTES_DIR, { recursive: true }, (_eventType, filename) => {
    if (!filename) {
      schedule();
      return;
    }
    const base = path.basename(filename);
    if (base.startsWith('.') || base.startsWith('_') || /\.(?:tmp|crdownload|part)$/i.test(base)) {
      return;
    }
    if (/\.html?$/i.test(base) || !base.includes('.')) {
      schedule();
    }
  });

  watcher.on('error', (err) => {
    console.error('[megahub] Watcher error:', err.message);
  });
}
