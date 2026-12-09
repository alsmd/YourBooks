using MongoDB.Bson;
using MongoDB.Driver;

namespace YourBooks.Infrastructure.Persistence;

internal sealed class MongoLibrary(IMongoDatabase database) : IDisposable
{
    private readonly SemaphoreSlim _indexLock = new(1);
    private volatile bool _indexesReady;

    public IMongoCollection<UserDocument> Users { get; } = database.GetCollection<UserDocument>("users");
    public IMongoCollection<CategoryDocument> Categories { get; } = database.GetCollection<CategoryDocument>("categories");
    public IMongoCollection<BookDocument> Books { get; } = database.GetCollection<BookDocument>("books");
    public IMongoCollection<CatalogDocument> Catalog { get; } = database.GetCollection<CatalogDocument>("catalog");

    public async Task EnsureIndexesAsync(CancellationToken cancellationToken)
    {
        if (_indexesReady)
            return;

        await _indexLock.WaitAsync(cancellationToken);
        try
        {
            if (_indexesReady)
                return;

            await Users.Indexes.CreateOneAsync(new CreateIndexModel<UserDocument>(
                Builders<UserDocument>.IndexKeys.Ascending(user => user.NormalizedEmail),
                new CreateIndexOptions { Unique = true }), cancellationToken: cancellationToken);

            await Categories.Indexes.CreateOneAsync(new CreateIndexModel<CategoryDocument>(
                Builders<CategoryDocument>.IndexKeys.Ascending(category => category.OwnerId)
                    .Ascending(category => category.NormalizedName),
                new CreateIndexOptions { Unique = true }), cancellationToken: cancellationToken);

            await Categories.Indexes.CreateOneAsync(new CreateIndexModel<CategoryDocument>(
                Builders<CategoryDocument>.IndexKeys.Ascending(category => category.OwnerId)
                    .Ascending(category => category.CanonicalName),
                new CreateIndexOptions<CategoryDocument>
                {
                    Unique = true,
                    PartialFilterExpression = Builders<CategoryDocument>.Filter.Type(category => category.CanonicalName!,
                        BsonType.String)
                }), cancellationToken: cancellationToken);

            await Books.Indexes.CreateOneAsync(new CreateIndexModel<BookDocument>(
                Builders<BookDocument>.IndexKeys.Ascending(book => book.OwnerId).Ascending(book => book.Title)),
                cancellationToken: cancellationToken);

            await Books.Indexes.CreateOneAsync(new CreateIndexModel<BookDocument>(
                Builders<BookDocument>.IndexKeys.Ascending(book => book.OwnerId).Ascending(book => book.Isbn)),
                cancellationToken: cancellationToken);

            await Catalog.Indexes.CreateOneAsync(new CreateIndexModel<CatalogDocument>(
                Builders<CatalogDocument>.IndexKeys.Ascending(entry => entry.OwnerId)
                    .Ascending(entry => entry.Kind).Ascending(entry => entry.NormalizedName),
                new CreateIndexOptions { Unique = true }), cancellationToken: cancellationToken);

            await Catalog.Indexes.CreateOneAsync(new CreateIndexModel<CatalogDocument>(
                Builders<CatalogDocument>.IndexKeys.Ascending(entry => entry.OwnerId)
                    .Ascending(entry => entry.Kind).Ascending(entry => entry.CanonicalName),
                new CreateIndexOptions<CatalogDocument>
                {
                    Unique = true,
                    PartialFilterExpression = Builders<CatalogDocument>.Filter.Type(entry => entry.CanonicalName!,
                        BsonType.String)
                }), cancellationToken: cancellationToken);

            _indexesReady = true;
        }
        finally
        {
            _indexLock.Release();
        }
    }

    public void Dispose() => _indexLock.Dispose();
}
