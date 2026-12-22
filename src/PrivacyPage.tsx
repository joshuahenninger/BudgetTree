import { SOURCE } from './guide.ts';

export function PrivacyPage() {
	return (
		<main className="page settings">
			<a href="#">Back to the budget</a>
			<h1>Privacy</h1>
			<p>BudgetTree has no server and no accounts. We never receive your budget, your key, or anything about how you use the app.</p>

			<section>
				<h2>Where your budget is</h2>
				<p>
					Your budget is in a private repo in your own GitHub account, with a copy in this browser. Anyone who can open that repo can read it. The files are not encrypted beyond what
					GitHub does, so never enter account numbers or passwords.
				</p>
				<p>GitHub keeps the history of every change. A transaction you delete leaves the budget but stays in that history.</p>
			</section>

			<section>
				<h2>Your key</h2>
				<p>
					The key opens only the repo you chose, and it stays in this browser. The page sends it to GitHub and nowhere else. If you lose a device, delete its key on GitHub and that
					device can't open the repo anymore. It may still show the copy it has.
				</p>
			</section>

			<section>
				<h2>What this page contacts</h2>
				<p>
					The page can contact only its own address and GitHub's. It has no ads, no analytics, and no code from other sites. GitHub hosts the page and sees visits to it, as any web
					host does. <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">GitHub's privacy statement</a> covers that.
				</p>
				<p>
					Every page at joshuahenninger.github.io shares one browser storage, so another page published there could read what BudgetTree keeps in this browser. You can also run your own copy
					from <a href={SOURCE}>the source code</a>.
				</p>
			</section>

			<section>
				<h2>AI agents</h2>
				<p>BudgetTree never sends your budget to an AI service. If you open your budget with an agent, what it reads goes to the company that runs it.</p>
			</section>
		</main>
	);
}
