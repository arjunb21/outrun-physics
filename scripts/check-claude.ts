/** Checks that headless Claude (claude -p) answers. npx tsx scripts/check-claude.ts */
import {claudeCliReady} from '../pipeline/llm/claude-cli';
const t0 = Date.now();
const r = await claudeCliReady();
console.log(JSON.stringify(r), `${((Date.now() - t0) / 1000).toFixed(1)}s`);
