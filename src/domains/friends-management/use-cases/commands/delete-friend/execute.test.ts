import { ConflictError, NotFoundError, UnknownError } from '@DomainError';
import { expectError } from '@GenericSubdomains/utils/testing/utils';
import { describe, expect, it } from 'bun:test';
import { makeFriendsManagementScenario } from '../../test-helpers/Helper';

describe('USE-CASE - Friends Management', () => {
	describe('Delete Friend', () => {
		it('Does not allow self request', async () => {
			const scenario = makeFriendsManagementScenario();

			await expectError(
				scenario.executeDeleteFriend({ requesterId: 1, addresseeId: 1 }),
				ConflictError,
			);
		});

		it('Does not allow deleting when friendship does not exist', async () => {
			const scenario = makeFriendsManagementScenario().withNoFriendship();

			await expectError(scenario.executeDeleteFriend(), NotFoundError);
		});

		it('Should delete the friend and return the result when no errors occur', async () => {
			const scenario = makeFriendsManagementScenario()
				.withFriendship()
				.withDeletedFriend();

			const result = await scenario.executeDeleteFriend();

			expect(result).toHaveProperty('removedById', 1);
			expect(result).toHaveProperty('removedId', 2);
		});
		it('maps repository failures to domain errors', async () => {
			for (const [code, errorType] of [
				['NOT_FOUND', NotFoundError],
				['CONFLICT', ConflictError],
				['UNKNOWN', UnknownError],
			] as const) {
				const scenario = makeFriendsManagementScenario().withFriendship();
				scenario.mocks.commandsRepository.deleteFriend.mockResolvedValue({
					ok: false,
					data: null,
					code,
					message: 'Internal repository details',
				});
				await expectError(scenario.executeDeleteFriend(), errorType);
			}
		});

		it('does not expose repository error messages', async () => {
			const scenario = makeFriendsManagementScenario().withFriendship();
			scenario.mocks.commandsRepository.deleteFriend.mockResolvedValue({
				ok: false,
				data: null,
				code: 'UNKNOWN',
				message: 'Internal repository details',
			});
			await expect(scenario.executeDeleteFriend()).rejects.toThrow(
				'Failed to delete friend',
			);
		});
	});
});
