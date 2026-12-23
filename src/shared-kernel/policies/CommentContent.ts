import { UnprocessableEntityError } from '@DomainError';
import { ensure } from '../validators/Esnure';

const DEFAULT_BLOCKED_WORDS = ['merda', 'caralho', 'porra', 'fuck', 'shit'];

export function createCommentContentValidator(words: readonly string[]) {
	function normalize(value: string) {
		return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
	}
	const patterns = words
		.map((word) => normalize(word.trim()))
		.filter(Boolean)
		.map((word) => {
			const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u');
		});

	return (content: string): string => {
		const trimmed = content.trim();
		ensure(trimmed).minLength(1).maxLength(3000);
		const normalized = normalize(trimmed);
		if (patterns.some((pattern) => pattern.test(normalized)))
			throw new UnprocessableEntityError('Comment contains prohibited words');
		return trimmed;
	};
}

const configuredWords = process.env.COMMENT_BLOCKED_WORDS;
export const validateCommentContent = createCommentContentValidator(
	configuredWords === undefined
		? DEFAULT_BLOCKED_WORDS
		: configuredWords.split(','),
);
