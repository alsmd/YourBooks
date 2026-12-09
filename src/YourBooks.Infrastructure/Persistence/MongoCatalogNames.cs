using System.Linq.Expressions;
using MongoDB.Driver;
using YourBooks.Domain.Entities;

namespace YourBooks.Infrastructure.Persistence;

internal static class MongoCatalogNames
{
    public static async Task<bool> ExistsAsync<TDocument>(IMongoCollection<TDocument> collection,
        FilterDefinition<TDocument> scope, Expression<Func<TDocument, string?>> storedKey,
        Expression<Func<TDocument, string>> storedName, string key, CancellationToken cancellationToken)
    {
        var filter = Builders<TDocument>.Filter;
        var candidates = scope & (filter.Eq(storedKey, key) | filter.Eq(storedKey, null));
        using var cursor = await collection.Find(candidates).Project(storedName).ToCursorAsync(cancellationToken);

        while (await cursor.MoveNextAsync(cancellationToken))
        {
            if (cursor.Current.Any(name => CatalogNames.Key(name) == key))
                return true;
        }

        return false;
    }
}
