using MongoDB.Driver;
using YourBooks.Application.Catalogs;
using YourBooks.Application.Common;
using YourBooks.Domain.Entities;

namespace YourBooks.Infrastructure.Persistence;

internal sealed class MongoCatalogRepository(MongoLibrary library) : ICatalogRepository
{
    public async Task<IReadOnlyList<CatalogEntry>> ListAsync(Guid ownerId, CatalogKind kind, string? name,
        CancellationToken cancellationToken)
    {
        var matches = OwnedCatalog(ownerId, kind);
        if (MongoTextSearch.Contains(name) is { } pattern)
            matches &= Builders<CatalogDocument>.Filter.Regex(entry => entry.Name, pattern);

        var documents = await library.Catalog.Find(matches).SortBy(entry => entry.NormalizedName)
            .ToListAsync(cancellationToken);
        return documents.Select(entry => entry.ToDomain()).ToArray();
    }

    public async Task<CatalogEntry?> FindAsync(Guid ownerId, CatalogKind kind, Guid id,
        CancellationToken cancellationToken)
    {
        var document = await library.Catalog.Find(OwnedEntry(ownerId, kind, id)).FirstOrDefaultAsync(cancellationToken);
        return document?.ToDomain();
    }

    public async Task AddAsync(CatalogEntry entry, CancellationToken cancellationToken)
    {
        await library.EnsureIndexesAsync(cancellationToken);
        var document = CatalogDocument.FromDomain(entry);
        await EnsureNameAvailableAsync(document, OwnedCatalog(entry.OwnerId, entry.Kind), cancellationToken);
        try
        {
            await library.Catalog.InsertOneAsync(document, cancellationToken: cancellationToken);
        }
        catch (MongoWriteException exception) when (exception.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            throw DuplicateName();
        }
    }

    public async Task<bool> UpdateAsync(CatalogEntry entry, CancellationToken cancellationToken)
    {
        await library.EnsureIndexesAsync(cancellationToken);
        var existing = OwnedEntry(entry.OwnerId, entry.Kind, entry.Id);
        if (!await library.Catalog.Find(existing).AnyAsync(cancellationToken))
            return false;

        var document = CatalogDocument.FromDomain(entry);
        var siblings = OwnedCatalog(entry.OwnerId, entry.Kind) &
            Builders<CatalogDocument>.Filter.Ne(other => other.Id, document.Id);
        await EnsureNameAvailableAsync(document, siblings, cancellationToken);
        try
        {
            var result = await library.Catalog.ReplaceOneAsync(existing, document, cancellationToken: cancellationToken);
            return result.MatchedCount == 1;
        }
        catch (MongoWriteException exception) when (exception.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            throw DuplicateName();
        }
    }

    public async Task<bool> DeleteAsync(Guid ownerId, CatalogKind kind, Guid id, CancellationToken cancellationToken)
    {
        var result = await library.Catalog.DeleteOneAsync(OwnedEntry(ownerId, kind, id), cancellationToken);
        return result.DeletedCount == 1;
    }

    private static FilterDefinition<CatalogDocument> OwnedCatalog(Guid ownerId, CatalogKind kind)
    {
        var filter = Builders<CatalogDocument>.Filter;
        return filter.Eq(entry => entry.OwnerId, ownerId.ToString()) & filter.Eq(entry => entry.Kind, kind);
    }

    private static FilterDefinition<CatalogDocument> OwnedEntry(Guid ownerId, CatalogKind kind, Guid id) =>
        OwnedCatalog(ownerId, kind) & Builders<CatalogDocument>.Filter.Eq(entry => entry.Id, id.ToString());

    private async Task EnsureNameAvailableAsync(CatalogDocument document, FilterDefinition<CatalogDocument> scope,
        CancellationToken cancellationToken)
    {
        if (await MongoCatalogNames.ExistsAsync(library.Catalog, scope, entry => entry.CanonicalName,
            entry => entry.Name, document.CanonicalName!, cancellationToken))
        {
            throw DuplicateName();
        }
    }

    private static UseCaseException DuplicateName() =>
        new(Failure.Conflict, "Já existe um cadastro desse tipo com esse nome na sua biblioteca.");
}
