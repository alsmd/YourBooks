using System.Linq.Expressions;
using System.Text.RegularExpressions;
using MongoDB.Bson;
using MongoDB.Driver;

namespace YourBooks.Infrastructure.Persistence;

internal static class MongoTextSearch
{
    public static BsonRegularExpression? Contains(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : new BsonRegularExpression(Regex.Escape(value.Trim()), "i");

    public static FilterDefinition<TDocument> ContainsAny<TDocument>(Expression<Func<TDocument, object>> field,
        IReadOnlyCollection<string> values)
    {
        var filter = Builders<TDocument>.Filter;
        var alternatives = values.Select(Contains).OfType<BsonRegularExpression>()
            .Select(pattern => filter.Regex(field, pattern)).ToArray();

        return alternatives.Length == 0 ? filter.Empty : filter.Or(alternatives);
    }
}
