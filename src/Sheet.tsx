import { type ReactNode, useEffect, useId, useRef } from 'react';

interface Props {
	title: string;
	/** Starts in the first text field, which opens a phone's keyboard. */
	typing: boolean;
	onClose: () => void;
	children: ReactNode;
}

/** A dialog that is a sheet from the bottom on a phone. It is open while it is on the page. */
export function Sheet({ title, typing, onClose, children }: Props) {
	const dialog = useRef<HTMLDialogElement>(null);
	const heading = useRef<HTMLHeadingElement>(null);
	const titleId = useId();

	useEffect(() => {
		const element = dialog.current;
		element?.showModal();
		if (typing) element?.querySelector('input')?.focus();
		else heading.current?.focus();
		// Closing puts the focus back where it was. Taking the dialog off the page doesn't.
		return () => element?.close();
	}, []);

	/*
	    12/22/26 - JMH

	    A phone's keyboard covers the bottom of the page without making the page
	    shorter, so a sheet at the bottom would end up behind it. The part of the
	    page that is still visible says how far up to move the sheet.

	    Reason: Keep the sheet above a phone's keyboard.
	*/
	useEffect(() => {
		const visible = window.visualViewport;
		if (!visible) return;
		function fit() {
			// Zooming in also shrinks the visible part, and the sheet should stay put then.
			const covered = visible!.scale > 1 ? 0 : Math.max(0, innerHeight - visible!.height - visible!.offsetTop);
			dialog.current?.style.setProperty('--keyboard', `${covered}px`);
		}
		fit();
		visible.addEventListener('resize', fit);
		visible.addEventListener('scroll', fit);
		return () => {
			visible.removeEventListener('resize', fit);
			visible.removeEventListener('scroll', fit);
		};
	}, []);

	return (
		<dialog ref={dialog} aria-labelledby={titleId} onClose={onClose}>
			<h2 id={titleId} ref={heading} tabIndex={-1}>
				{title}
			</h2>
			{children}
		</dialog>
	);
}
