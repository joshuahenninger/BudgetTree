import { Rich } from './Rich.tsx';
import { SOURCE } from './guide.ts';
import { text } from './text.ts';

const GITHUB_PRIVACY = 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement';

export function PrivacyPage() {
	const words = text.privacyPage;
	return (
		<main className="page settings">
			<a href="#">{words.back}</a>
			<h1>{text.privacy}</h1>
			<p>{words.intro}</p>

			<section>
				<h2>{words.whereTitle}</h2>
				<p>{words.where}</p>
				<p>{words.history}</p>
				<p>{words.bankFiles}</p>
				<p>{words.orderFiles}</p>
			</section>

			<section>
				<h2>{words.keyTitle}</h2>
				<p>{words.key}</p>
			</section>

			<section>
				<h2>{words.contactsTitle}</h2>
				<p>
					<Rich links={{ github: { href: GITHUB_PRIVACY } }}>{words.contacts}</Rich>
				</p>
				<p>
					<Rich links={{ source: { href: SOURCE } }}>{words.sharedStorage}</Rich>
				</p>
			</section>

			<section>
				<h2>{text.aiAgents}</h2>
				<p>{words.agents}</p>
			</section>
		</main>
	);
}
