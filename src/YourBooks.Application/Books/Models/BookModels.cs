using System.ComponentModel.DataAnnotations;
using YourBooks.Application.Common;
using YourBooks.Domain.Entities;

namespace YourBooks.Application.Books.Models;

public sealed record BookInput(
    [Required, StringLength(Book.MaxTitleLength)] string Title,
    [StringLength(Book.MaxDescriptionLength)] string? Description = null,
    bool IsRead = false,
    [StringLength(Book.MaxPhotoUrlLength)] string? PhotoUrl = null,
    [MaxLength(Book.MaxCategories)] Guid[]? CategoryIds = null,
    string? Publisher = null,
    string? Author = null,
    [StringLength(BookIsbn.MaxInputLength)] string? Isbn = null);

public sealed record BookResult(Guid Id, string Title, string? Description, bool IsRead, string? PhotoUrl,
    Guid[] CategoryIds, string? Publisher = null, string? Author = null, string? Isbn = null);

public sealed record CreateBookModel(Guid OwnerId, BookInput Input);
public sealed record GetBookModel(Guid OwnerId, Guid Id);
public sealed record ListBooksModel(Guid OwnerId, IReadOnlyCollection<string> Authors, IReadOnlyCollection<string> Publishers,
    IReadOnlyCollection<string> Categories, PageRequest Pagination, string? Search = null, string? Isbn = null);
public sealed record UpdateBookModel(Guid OwnerId, Guid Id, BookInput Input);
public sealed record UpdateBookCoverInput([Required, StringLength(Book.MaxPhotoUrlLength)] string PhotoUrl);
public sealed record UpdateBookCoverModel(Guid OwnerId, Guid Id, string PhotoUrl);
public sealed record DeleteBookModel(Guid OwnerId, Guid Id);
public sealed record RecognizeBookModel(string ContentType, ReadOnlyMemory<byte> Image);
public sealed record RecognizeBookByIsbnModel([Required, StringLength(BookIsbn.MaxInputLength)] string Isbn);
public sealed record RecognizedBook(string Title, string? Description, string[] Categories, string? Publisher = null,
    string? Author = null, string? PhotoUrl = null, string? Isbn = null, int? TokensUsed = null);
