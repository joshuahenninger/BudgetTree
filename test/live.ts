// Runs the connection code against the real GitHub. Use a private repo made for testing, because it
// renames a category there and puts it back.
//   BUDGETTREE_TEST_REPO=owner/name GITHUB_TOKEN=... npm run test:live
import assert from 'node:assert/strict';
import { applyEdit } from '../src/edits.ts';
import { checkAccess } from '../src/github.ts';
import { githubHome } from '../src/session.ts';

const { BUDGETTREE_TEST_REPO: repo, GITHUB_TOKEN: key } = process.env;
if (!repo || !key) throw new Error('Set BUDGETTREE_TEST_REPO and GITHUB_TOKEN.');

const access = await checkAccess({ repo, key });
const phone = await githubHome(access).open();
const laptop = await githubHome(access).open();
assert.deepEqual(laptop, phone);
console.log(`ok: opened a budget with ${phone.books.budget.categories.length} categories`);

const [category] = phone.books.budget.categories;
assert.ok(category);
const saved = await githubHome(access).save(phone, applyEdit(phone.books, { kind: 'category', id: category.id, change: { name: 'Renamed 🥕' } }), 'Rename from the live test');
assert.deepEqual(await githubHome(access).open(), saved);
console.log('ok: a saved change reads back the same');

await assert.rejects(githubHome(access).save(laptop, applyEdit(laptop.books, { kind: 'plan', month: '2020-01', line: category.id, amount: 100 }), 'Stale save from the live test'), { kind: 'changed-elsewhere' });
assert.deepEqual(await githubHome(access).open(), saved);
console.log('ok: GitHub refused a save from an old copy');

await githubHome(access).save(saved, phone.books, 'Undo the live test');
assert.deepEqual((await githubHome(access).open()).books, phone.books);
console.log('ok: put back');
