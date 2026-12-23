import { canManagePoemAudio } from '../../policies/Policies';
import type {
	CommandsRepository,
	UpdatePoemAudioParams,
} from '../../../ports/commands';
import type { QueriesRepository } from '../../../ports/queries';
import { ensureAllowedCdnUrl } from '@SharedKernel/validators/Url';
import {
	ConflictError,
	UnknownError,
	UnprocessableEntityError,
} from '@DomainError';

function ensureAudioUrlBelongsToPoem(url: string, poemId: number): void {
	let segments: string[];
	try {
		segments = new URL(url).pathname.split('/').filter(Boolean);
	} catch {
		throw new UnprocessableEntityError('audioUrl must be a valid URL');
	}
	const matches = segments.some(
		(segment, index) =>
			segment === 'poems' &&
			segments[index + 1] === String(poemId) &&
			segments[index + 2] === 'audio' &&
			Boolean(segments[index + 3]),
	);
	if (!matches)
		throw new UnprocessableEntityError(
			'audioUrl must reference an upload for this poem',
		);
}

interface Dependencies {
	commandsRepository: CommandsRepository;
	queriesRepository: QueriesRepository;
}

export function updatePoemAudioFactory({
	commandsRepository,
	queriesRepository,
}: Dependencies) {
	return async function updatePoemAudio(params: UpdatePoemAudioParams) {
		const { poemId, audioUrl, meta } = params;

		const poem = await canManagePoemAudio({
			ctx: {
				author: {
					id: meta.requesterId,
					status: meta.requesterStatus,
					role: meta.requesterRole,
				},
			},
			poemId,
			queriesRepository,
		});

		if (audioUrl) {
			ensureAllowedCdnUrl(audioUrl, 'audioUrl');
			ensureAudioUrlBelongsToPoem(audioUrl, poemId);
		}

		const result = await commandsRepository.updatePoemAudio({
			poemId,
			audioUrl,
			expectedUpdatedAt: poem.updatedAt,
			moderationStatus:
				poem.status === 'published' &&
				poem.moderationStatus === 'approved' &&
				meta.requesterRole !== 'admin' &&
				meta.requesterRole !== 'moderator'
					? 'pending'
					: undefined,
		});
		if (!result.ok) {
			if (result.code === 'NOT_FOUND')
				throw new ConflictError('This poem changed. Reload it before saving.');
			throw new UnknownError('Failed to update poem audio');
		}

		return { audioUrl };
	};
}
