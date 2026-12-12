import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { mapPoem } from './helpers';

type FindManyArgs = {
	where?: Record<string, unknown>;
	select?: Record<string, unknown>;
	[key: string]: unknown;
};
const findManyPoems = mock((_args: FindManyArgs) =>
	Promise.resolve([] as unknown[]),
);
const findManySavedPoems = mock((_args: FindManyArgs) =>
	Promise.resolve([] as unknown[]),
);
const findManyCollections = mock((_args: FindManyArgs) =>
	Promise.resolve([] as unknown[]),
);
const findFirstOrThrow = mock(() => Promise.resolve({ id: 7 }));
const createItem = mock(() => Promise.resolve({}));
const deleteItem = mock(() => Promise.resolve({}));
const transaction = mock((callback: (tx: any) => Promise<void>) =>
	callback({
		collection: { findFirstOrThrow },
		collectionItem: { create: createItem, delete: deleteItem },
	}),
);

mock.module('@Prisma/PrismaClient', () => ({
	prisma: {
		poem: { findMany: findManyPoems },
		savedPoem: { findMany: findManySavedPoems },
		collection: { findMany: findManyCollections },
		$transaction: transaction,
	},
}));

mock.module('@Prisma/PrismaErrorHandler', () => ({
	withPrismaErrorHandling: (callback: () => Promise<unknown>) => callback(),
	withPrismaResult: async (callback: () => Promise<unknown>) => {
		try {
			return { ok: true, data: await callback() };
		} catch {
			return { ok: false, code: 'NOT_FOUND' };
		}
	},
}));

const { selectPoems, queriesRepository } = await import('./repository');
const { commandsRepository } = await import(
	'../commands-repository/repository'
);

describe('mapPoem', () => {
	it('maps dedications to users with friendIds and stats', () => {
		const poem = {
			id: 1,
			dedications: [
				{
					toUser: {
						id: 10,
						name: 'User A',
						nickname: 'usera',
						avatarUrl: null,
						friendshipsFrom: [{ userBId: 2 }],
						friendshipsTo: [{ userAId: 3 }],
					},
				},
			],
			_count: { poemLikes: 5, comments: 2 },
		};

		const mapped = mapPoem(poem);

		expect(mapped.toUsers).toHaveLength(1);
		expect(mapped.toUsers[0]).toHaveProperty('id', 10);
		expect(mapped.toUsers[0].friendIds).toEqual([2, 3]);
		expect(mapped.stats).toEqual({ likesCount: 5, commentsCount: 2 });
	});

	it('adds author friendIds when author is provided', () => {
		const poem = {
			id: 2,
			dedications: [],
			_count: { poemLikes: 0, comments: 0 },
		};
		const author = {
			id: 99,
			friendshipsFrom: [{ userBId: 7 }],
			friendshipsTo: [{ userAId: 8 }],
		};

		const mapped = mapPoem(poem, author);

		expect(mapped.author?.id).toBe(99);
		expect(mapped.author?.friendIds).toEqual([7, 8]);
	});
});

describe('selectCollections visibility', () => {
	it('filters stale items to poems visible to the collection owner', async () => {
		await queriesRepository.selectCollections(41);
		const select = findManyCollections.mock.calls[0]?.[0]?.select as
			| { items?: { where?: { poem?: unknown } } }
			| undefined;
		const itemWhere = select?.items?.where?.poem;
		expect(itemWhere).toMatchObject({
			deletedAt: null,
			OR: [
				{ authorId: 41 },
				{
					status: 'published',
					moderationStatus: 'approved',
					OR: [
						{ visibility: 'public', author: { status: { not: 'banned' } } },
						{ visibility: 'friends' },
					],
				},
			],
		});
	});
});

describe('selectSavedPoems visibility', () => {
	it('returns only public or currently accessible friends poems', async () => {
		await queriesRepository.selectSavedPoems(41);
		const savedWhere = findManySavedPoems.mock.calls[0]?.[0]?.where as
			| { poem?: unknown }
			| undefined;
		const poemWhere = savedWhere?.poem;
		expect(poemWhere).toMatchObject({
			deletedAt: null,
			status: 'published',
			moderationStatus: 'approved',
			OR: [
				{ visibility: 'public', author: { status: { not: 'banned' } } },
				{
					visibility: 'friends',
					author: {
						AND: [
							{ status: { not: 'banned' } },
							{
								OR: [
									{ friendshipsFrom: { some: { userBId: 41 } } },
									{ friendshipsTo: { some: { userAId: 41 } } },
								],
							},
							{ blockedUsers: { none: { blockedId: 41 } } },
							{ blockedBy: { none: { blockerId: 41 } } },
						],
					},
				},
			],
		});
	});
});

describe('selectPoems public search', () => {
	beforeEach(() => {
		findManyPoems.mockReset();
		findManyPoems.mockResolvedValue([]);
	});

	it('returns only published, approved, public poems from available authors', async () => {
		await selectPoems({
			navigationOptions: {},
			sortOptions: { orderBy: 'createdAt', orderDirection: 'desc' },
			filterOptions: {},
		});

		const where = findManyPoems.mock.calls[0]?.[0]?.where;
		expect(where).toMatchObject({
			deletedAt: null,
			status: 'published',
			visibility: 'public',
			moderationStatus: 'approved',
			author: { status: { not: 'banned' } },
		});
	});

	it('combines title search with a match on any selected tag', async () => {
		await selectPoems({
			navigationOptions: {},
			sortOptions: { orderBy: 'title', orderDirection: 'asc' },
			filterOptions: { searchTitle: 'river', tags: ['nature', 'water'] },
		});

		const where = findManyPoems.mock.calls[0]?.[0]?.where;
		expect(where).toMatchObject({
			title: { contains: 'river', mode: 'insensitive' },
			tags: { some: { name: { in: ['nature', 'water'] } } },
		});
	});
});

describe('collection item ownership', () => {
	beforeEach(() => {
		findFirstOrThrow.mockReset();
		findFirstOrThrow.mockResolvedValue({ id: 7 });
		createItem.mockReset();
		deleteItem.mockReset();
		transaction.mockClear();
	});

	it('scopes collection addition to the authenticated owner', async () => {
		await commandsRepository.addItemToCollection({
			collectionId: 7,
			poemId: 12,
			userId: 3,
		});
		expect(findFirstOrThrow).toHaveBeenCalledWith({
			where: { id: 7, userId: 3 },
			select: { id: true },
		});
		expect(createItem).toHaveBeenCalledWith({
			data: { collectionId: 7, poemId: 12 },
		});
	});

	it('checks ownership before deleting a collection item', async () => {
		await commandsRepository.removeItemFromCollection({
			collectionId: 7,
			poemId: 12,
			userId: 3,
		});
		expect(findFirstOrThrow).toHaveBeenCalledWith({
			where: { id: 7, userId: 3 },
			select: { id: true },
		});
		expect(deleteItem).toHaveBeenCalledWith({
			where: { collectionId_poemId: { collectionId: 7, poemId: 12 } },
		});
	});

	it('does not mutate a collection when the requester is not its owner', async () => {
		findFirstOrThrow.mockRejectedValueOnce(new Error('not found'));
		const result = await commandsRepository.addItemToCollection({
			collectionId: 7,
			poemId: 12,
			userId: 3,
		});
		expect(result).toMatchObject({ ok: false, code: 'NOT_FOUND' });
		expect(createItem).not.toHaveBeenCalled();
	});
});
