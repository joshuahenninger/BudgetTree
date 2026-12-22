import type { ComponentProps } from 'react';

interface Props {
	/** Text with **bold words** and [links](name). */
	children: string;
	/** Where each link goes, by name. */
	links?: Record<string, ComponentProps<'a'>>;
}

/** Shows the marks in the app's text as bold words and links. */
export function Rich({ children, links = {} }: Props) {
	return children.split(/(\*\*.+?\*\*|\[.+?\]\(\w+\))/).map((part, index) => {
		const [, words, name] = part.match(/^\[(.+)\]\((\w+)\)$/) ?? [];
		if (name)
			return (
				<a key={index} {...links[name]}>
					{words}
				</a>
			);
		return part.startsWith('**') ? <strong key={index}>{part.slice(2, -2)}</strong> : part;
	});
}
