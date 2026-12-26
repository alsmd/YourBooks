using MongoDB.Driver;
using YourBooks.Application.Books;
using YourBooks.Application.Common;
using YourBooks.Domain.Entities;

namespace YourBooks.Infrastructure.Persistence;

internal sealed class MongoBookRepository(MongoLibrary library) : IBookRepository
{
    public async Task<PageResult<Book>> ListAsync(BookSearch search, PageRequest pagination,
        CancellationToken cancellationToken)
    {
        var filter = Builders<BookDocument>.Filter;
        var matches = filter.Eq(book => book.OwnerId, search.OwnerId.ToString()) &
            MongoTextSearch.ContainsAny<BookDocument>(book => book.Author!, search.Authors) &
            MongoTextSearch.ContainsAny<BookDocument>(book => book.Publisher!, search.Publishers);
        if (search.CategoryIds is { } categories)
            matches &= filter.AnyIn(book => book.CategoryIds, categories.Select(id => id.ToString()));
        if (search.Isbn is { } isbn)
            matches &= MatchIsbn(isbn);
        if (MongoTextSearch.Contains(search.Text) is { } title && search.Text is { } text)
        {
            var term = filter.Regex(book => book.Title, title);
            if (BookIsbn.Normalize(text) is { } completeIsbn)
                term |= MatchIsbn(completeIsbn);
            else if (MongoTextSearch.Contains(BookIsbn.Compact(text)) is { } partialIsbn)
                term |= filter.Regex(book => book.Isbn, partialIsbn);
            matches &= term;
        }

        var total = library.Books.CountDocumentsAsync(matches, cancellationToken: cancellationToken);
        var documents = library.Books.Find(matches).SortBy(book => book.Title).ThenBy(book => book.Id)
            .Skip(pagination.Offset).Limit(pagination.PageSize).ToListAsync(cancellationToken);

        await Task.WhenAll(total, documents);
        var items = (await documents).Select(book => book.ToDomain()).ToArray();
        return new PageResult<Book>(items, pagination.Page, pagination.PageSize, await total);
    }

    public async Task<Book?> FindAsync(Guid ownerId, Guid id, CancellationToken cancellationToken)
    {
        var document = await library.Books.Find(OwnedBook(ownerId, id)).FirstOrDefaultAsync(cancellationToken);
        return document?.ToDomain();
    }

    public async Task AddAsync(Book book, CancellationToken cancellationToken)
    {
        await library.EnsureIndexesAsync(cancellationToken);
        await library.Books.InsertOneAsync(BookDocument.FromDomain(book), cancellationToken: cancellationToken);
    }

    public async Task<bool> UpdateAsync(Book book, CancellationToken cancellationToken)
    {
        var result = await library.Books.ReplaceOneAsync(OwnedBook(book.OwnerId, book.Id),
            BookDocument.FromDomain(book), cancellationToken: cancellationToken);

        return result.MatchedCount == 1;
    }

    public async Task<bool> UpdateCoverAsync(Guid ownerId, Guid id, string photoUrl, CancellationToken cancellationToken)
    {
        var update = Builders<BookDocument>.Update.Set(book => book.PhotoUrl, photoUrl);
        var result = await library.Books.UpdateOneAsync(OwnedBook(ownerId, id), update, cancellationToken: cancellationToken);
        return result.MatchedCount == 1;
    }

    public async Task<bool> DeleteAsync(Guid ownerId, Guid id, CancellationToken cancellationToken)
    {
        var result = await library.Books.DeleteOneAsync(OwnedBook(ownerId, id), cancellationToken);
        return result.DeletedCount == 1;
    }

    private static FilterDefinition<BookDocument> OwnedBook(Guid ownerId, Guid id)
    {
        var filter = Builders<BookDocument>.Filter;
        return filter.Eq(book => book.OwnerId, ownerId.ToString()) & filter.Eq(book => book.Id, id.ToString());
    }

    private static FilterDefinition<BookDocument> MatchIsbn(string isbn)
    {
        var filter = Builders<BookDocument>.Filter;
        var alternate = BookIsbn.Alternate(isbn);
        return alternate is null ? filter.Eq(book => book.Isbn, isbn) : filter.In(book => book.Isbn, [isbn, alternate]);
    }
}
