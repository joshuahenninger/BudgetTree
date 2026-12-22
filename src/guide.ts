export const APP = 'https://joshuahenninger.github.io/BudgetTree/';
export const SOURCE = 'https://github.com/joshuahenninger/BudgetTree';

const AGENTS = `# Budget data

This private repo holds a household budget made with BudgetTree. The person edits it in the app at
${APP}

Read the guide before you change a file. It has the file formats and an example:
${SOURCE.replace('github.com', 'raw.githubusercontent.com')}/main/AGENTS.md

## Rules

1. Change only what the person asked you to change. Put other ideas in your reply.
2. Run \`git pull\` before you start. After a change, commit and push, so that the app sees it.
3. Don't work out totals yourself. Download the commands to a folder outside this repo, and run them here:
   \`${APP}budgettree.mjs\`
   - \`node <folder>/budgettree.mjs summary 2026-12\` prints a month's numbers, the same ones the app shows.
   - \`node <folder>/budgettree.mjs validate\` checks every file. Run it before each commit and fix what it finds.
4. Never put account numbers, passwords, or keys in this repo.
`;

/** The files that tell an AI agent how to work in a budget repo, by path. */
export const GUIDE: Record<string, string> = { 'AGENTS.md': AGENTS, 'CLAUDE.md': '@AGENTS.md\n' };
