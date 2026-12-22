import type { KeeperState } from './keeper.ts';
import { needsNewKey } from './problem.ts';

/** Where the latest changes are, in a few words. */
export function backupStatus({ waiting, sync }: KeeperState): string {
	if (sync.kind === 'failed' && sync.problem.kind === 'offline') return waiting ? 'Offline. Saved on this device' : 'Offline';
	if (!waiting) return sync.kind === 'failed' ? "Can't check GitHub" : 'Saved to GitHub';
	return sync.kind === 'running' ? 'Saving…' : 'Saved on this device';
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
				{connected && waiting > 0 && 'Your latest changes are safe on this device, but they are not on GitHub yet. '}
				{sync.problem.message}
			</p>
			<div className="actions">
				<button type="button" onClick={onRetry}>
					Try again
				</button>
				{connected && needsNewKey(sync.problem) && (
					<a className="button" href="#connect">
						Use a new key
					</a>
				)}
			</div>
		</div>
	);
}
