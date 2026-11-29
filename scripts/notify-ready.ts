/** Send the "video ready" notification for a finished folder. npx tsx scripts/notify-ready.ts "<title>" <folder> */
import {announce} from '../pipeline/pack/notify';
const [title, folder] = process.argv.slice(2);
await announce({ok: true, title, folder});
console.log('notified');
