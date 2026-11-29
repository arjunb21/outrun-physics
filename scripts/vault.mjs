#!/usr/bin/env node
/**
 * Locks a folder into one encrypted file, and unlocks it again. Used so the
 * videos made in the cloud can be stored on GitHub without anyone else being
 * able to watch them: only someone with the password can open them.
 *
 *   node scripts/vault.mjs lock   <folder> <file.opv>     (password in OUTRUN_VAULT_PASSWORD)
 *   node scripts/vault.mjs unlock <file.opv> <folder>
 *
 * Format: "OPV1" + salt (16) + iv (12) + AES-256-GCM(tar of the folder) + tag (16).
 * The key comes from the password with scrypt. Nothing but Node and tar.
 */
import {spawn} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';

const MAGIC = Buffer.from('OPV1');
const password = process.env.OUTRUN_VAULT_PASSWORD;
const key = (salt) => crypto.scryptSync(password, salt, 32, {N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024});

const waitFor = (child, what) =>
	new Promise((resolve, reject) => {
		child.on('error', reject);
		child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${what} exited with code ${code}`))));
	});

export const lock = async (folder, file) => {
	const salt = crypto.randomBytes(16);
	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv('aes-256-gcm', key(salt), iv);
	const out = fs.createWriteStream(file);
	out.write(Buffer.concat([MAGIC, salt, iv]));
	const tar = spawn('tar', ['-cf', '-', '-C', folder, '.'], {stdio: ['ignore', 'pipe', 'inherit']});
	const done = waitFor(tar, 'tar');
	await pipeline(tar.stdout, cipher, out, {end: false});
	await done;
	await new Promise((r) => out.end(cipher.getAuthTag(), r));
};

export const unlock = async (file, folder) => {
	const size = fs.statSync(file).size;
	const fd = fs.openSync(file, 'r');
	const head = Buffer.alloc(32);
	const tag = Buffer.alloc(16);
	fs.readSync(fd, head, 0, 32, 0);
	fs.readSync(fd, tag, 0, 16, size - 16);
	fs.closeSync(fd);
	if (!head.subarray(0, 4).equals(MAGIC)) throw new Error(`${file} is not a locked Outrun Physics file`);
	const decipher = crypto.createDecipheriv('aes-256-gcm', key(head.subarray(4, 20)), head.subarray(20, 32));
	decipher.setAuthTag(tag);
	fs.mkdirSync(folder, {recursive: true});
	const tar = spawn('tar', ['-xf', '-', '-C', folder], {stdio: ['pipe', 'inherit', 'pipe']});
	tar.stderr?.resume();
	const results = await Promise.allSettled([pipeline(fs.createReadStream(file, {start: 32, end: size - 17}), decipher, tar.stdin), waitFor(tar, 'tar')]);
	if (results.some((r) => r.status === 'rejected')) throw new Error(`Could not unlock ${path.basename(file)}: wrong password, or the file is damaged.`);
};

if (import.meta.url === `file://${process.argv[1]}`) try {
	const [cmd, a, b] = process.argv.slice(2);
	if (!password) {
		console.error('Set OUTRUN_VAULT_PASSWORD first.');
		process.exit(1);
	}
	if (cmd === 'lock' && a && b) await lock(path.resolve(a), path.resolve(b));
	else if (cmd === 'unlock' && a && b) await unlock(path.resolve(a), path.resolve(b));
	else {
		console.error('Usage: node scripts/vault.mjs lock <folder> <file.opv> | unlock <file.opv> <folder>');
		process.exit(1);
	}
} catch (e) {
	console.error(e.message);
	process.exit(1);
}
