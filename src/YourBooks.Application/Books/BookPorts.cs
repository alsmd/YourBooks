using YourBooks.Application.Books.Models;
using YourBooks.Application.Common;
using YourBooks.Domain.Entities;

namespace YourBooks.Application.Books;

public interface IBookRepository
{
    Task<PageResult<Book>> ListAsync(BookSearch search, PageRequest pagination, CancellationToken cancellationToken);
    Task<Book?> FindAsync(Guid ownerId, Guid id, CancellationToken cancellationToken);
    Task AddAsync(Book book, CancellationToken cancellationToken);
    Task<bool> UpdateAsync(Book book, CancellationToken cancellationToken);
    Task<bool> UpdateCoverAsync(Guid ownerId, Guid id, string photoUrl, CancellationToken cancellationToken);
    Task<bool> DeleteAsync(Guid ownerId, Guid id, CancellationToken cancellationToken);
}

public sealed record BookSearch(Guid OwnerId, IReadOnlyCollection<string> Authors, IReadOnlyCollection<string> Publishers,
    IReadOnlyCollection<Guid>? CategoryIds, string? Text = null, string? Isbn = null);

public interface IBookRecognitionService
{
    Task<RecognizedBook> RecognizeAsync(RecognizeBookModel model, CancellationToken cancellationToken);
    Task<RecognizedBook> RecognizeByIsbnAsync(string isbn, CancellationToken cancellationToken);
}
