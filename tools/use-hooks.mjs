// Turns on the hooks in .githooks after npm install. A copy without git, or CI, doesn't need them.
import { spawnSync } from 'node:child_process';

if (!process.env.CI) spawnSync('git', ['config', 'core.hooksPath', '.githooks']);
