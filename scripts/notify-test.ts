/** Sends a test phone alert through ntfy (npm run notify:test). */
import {ntfy} from '../pipeline/pack/notify';
const ok = await ntfy('Outrun Physics', 'Test alert: phone notifications are working. You will get a message like this when each daily video is ready.', 'white_check_mark');
console.log(ok ? 'sent' : 'not sent (no topic set, or ntfy unreachable)');
