namespace YourBooks.Application.Books;

public interface IBookCoverStorage
{
    Task<Guid> UploadAsync(Stream image, string contentType, CancellationToken cancellationToken);
    Task<StoredBookCover?> GetAsync(Guid id, CancellationToken cancellationToken);
}

public sealed record StoredBookCover(Stream Content, string ContentType);
