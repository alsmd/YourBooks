using MongoDB.Driver;
using YourBooks.Application.Categories;
using YourBooks.Application.Common;
using YourBooks.Domain.Entities;

namespace YourBooks.Infrastructure.Persistence;

internal sealed class MongoCategoryRepository(MongoLibrary library) : ICategoryRepository
{
    public async Task<IReadOnlyList<Category>> ListAsync(Guid ownerId, string? name, CancellationToken cancellationToken)
    {
        var filter = Builders<CategoryDocument>.Filter;
        var matches = filter.Eq(category => category.OwnerId, ownerId.ToString());
        if (MongoTextSearch.Contains(name) is { } pattern)
            matches &= filter.Regex(category => category.Name, pattern);

        var documents = await library.Categories.Find(matches)
            .SortBy(category => category.NormalizedName).ToListAsync(cancellationToken);

        return documents.Select(category => category.ToDomain()).ToArray();
    }

    public async Task<Category?> FindAsync(Guid ownerId, Guid id, CancellationToken cancellationToken)
    {
        var document = await library.Categories.Find(OwnedCategory(ownerId, id))
            .FirstOrDefaultAsync(cancellationToken);

        return document?.ToDomain();
    }

    public async Task<HashSet<Guid>> FindExistingIdsAsync(Guid ownerId, IReadOnlyCollection<Guid> ids,
        CancellationToken cancellationToken)
    {
        var filter = Builders<CategoryDocument>.Filter;
        var existing = new HashSet<Guid>();
        foreach (var batch in ids.Chunk(500))
        {
            var ownedIds = filter.Eq(category => category.OwnerId, ownerId.ToString()) &
                filter.In(category => category.Id, batch.Select(id => id.ToString()));

            var documents = await library.Categories.Find(ownedIds).Project(category => category.Id)
                .ToListAsync(cancellationToken);
            existing.UnionWith(documents.Select(Guid.Parse));
        }

        return existing;
    }

    public async Task<HashSet<Guid>> FindIdsByNamesAsync(Guid ownerId, IReadOnlyCollection<string> names,
        CancellationToken cancellationToken)
    {
        var filter = Builders<CategoryDocument>.Filter;
        var ownedMatches = filter.Eq(category => category.OwnerId, ownerId.ToString()) &
            filter.Or(names.Select(name => filter.Regex(category => category.Name, MongoTextSearch.Contains(name)!)));

        var ids = await library.Categories.Find(ownedMatches).Project(category => category.Id)
            .ToListAsync(cancellationToken);
        return ids.Select(Guid.Parse).ToHashSet();
    }

    public async Task AddAsync(Category category, CancellationToken cancellationToken)
    {
        await library.EnsureIndexesAsync(cancellationToken);
        var document = CategoryDocument.FromDomain(category);
        await EnsureNameAvailableAsync(document, OwnedCategories(category.OwnerId), cancellationToken);
        try
        {
            await library.Categories.InsertOneAsync(document, cancellationToken: cancellationToken);
        }
        catch (MongoWriteException exception) when (exception.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            throw DuplicateName();
        }
    }

    public async Task<bool> UpdateAsync(Category category, CancellationToken cancellationToken)
    {
        await library.EnsureIndexesAsync(cancellationToken);
        var existing = OwnedCategory(category.OwnerId, category.Id);
        if (!await library.Categories.Find(existing).AnyAsync(cancellationToken))
            return false;

        var document = CategoryDocument.FromDomain(category);
        var siblings = OwnedCategories(category.OwnerId) &
            Builders<CategoryDocument>.Filter.Ne(other => other.Id, document.Id);
        await EnsureNameAvailableAsync(document, siblings, cancellationToken);
        try
        {
            var result = await library.Categories.ReplaceOneAsync(existing, document, cancellationToken: cancellationToken);

            return result.MatchedCount == 1;
        }
        catch (MongoWriteException exception) when (exception.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            throw DuplicateName();
        }
    }

    public async Task<bool> DeleteAsync(Guid ownerId, Guid id, CancellationToken cancellationToken)
    {
        var result = await library.Categories.DeleteOneAsync(OwnedCategory(ownerId, id), cancellationToken);
        return result.DeletedCount == 1;
    }

    private static FilterDefinition<CategoryDocument> OwnedCategories(Guid ownerId) =>
        Builders<CategoryDocument>.Filter.Eq(category => category.OwnerId, ownerId.ToString());

    private static FilterDefinition<CategoryDocument> OwnedCategory(Guid ownerId, Guid id) =>
        OwnedCategories(ownerId) & Builders<CategoryDocument>.Filter.Eq(category => category.Id, id.ToString());

    private async Task EnsureNameAvailableAsync(CategoryDocument document, FilterDefinition<CategoryDocument> scope,
        CancellationToken cancellationToken)
    {
        if (await MongoCatalogNames.ExistsAsync(library.Categories, scope, category => category.CanonicalName,
            category => category.Name, document.CanonicalName!, cancellationToken))
        {
            throw DuplicateName();
        }
    }

    private static UseCaseException DuplicateName() =>
        new(Failure.Conflict, "Já existe uma categoria com esse nome na sua biblioteca.");
}
