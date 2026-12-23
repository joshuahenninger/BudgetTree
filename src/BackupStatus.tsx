import type { KeeperState } from './keeper.ts';
import { needsNewKey } from './problem.ts';
import { CONNECT } from './route.ts';
import { text } from './text.ts';

/** Where the latest changes are, in a few words. */
export function backupStatus({ waiting, sync }: KeeperState): string {
	if (sync.kind === 'failed' && sync.problem.kind === 'offline') return waiting ? text.backup.offlineSaved : text.backup.offline;
	if (!waiting) return sync.kind === 'failed' ? text.backup.cantCheck : text.backup.savedToGitHub;
	return sync.kind === 'running' ? text.backup.saving : text.backup.savedHere;
}

interface Props {
	state: KeeperState;
	/** False while this device shows the sample. */
	connected: boolean;
	onRetry: () => void;
}

/** Explains a failed backup. Being offline isn't one, because the backup runs when the signal returns. */
export function BackupProblem({ state: { waiting, sync }, connected, onRetry }: Props) {
	if (sync.kind !== 'failed' || sync.problem.kind === 'offline') return null;
	return (
		<div className="error" role="alert">
			<p>
				{connected && waiting > 0 && `${text.backup.stillSafe} `}
				{sync.problem.message}
			</p>
			<div className="actions">
				<button type="button" onClick={onRetry}>
					{text.tryAgain}
				</button>
				{connected && needsNewKey(sync.problem) && (
					<a className="button" href={CONNECT}>
						{text.useNewKey}
					</a>
				)}
			</div>
		</div>
	);
}
