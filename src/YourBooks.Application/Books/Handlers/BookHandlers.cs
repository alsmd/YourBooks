using YourBooks.Application.Books.Models;
using YourBooks.Application.Categories;
using YourBooks.Application.Common;
using YourBooks.Domain.Entities;

namespace YourBooks.Application.Books.Handlers;

public sealed class CreateBookHandler(IBookRepository books, BookCategories categories)
{
    public async Task<BookResult> HandleAsync(CreateBookModel model, CancellationToken cancellationToken)
    {
        var book = BookCategories.CreateBook(Guid.NewGuid(), model.OwnerId, model.Input);
        await categories.ValidateAsync(book, cancellationToken);
        await books.AddAsync(book, cancellationToken);
        return BookCategories.ToResult(book);
    }
}

public sealed class GetBookHandler(IBookRepository books, BookCategories categories)
{
    public async Task<BookResult> HandleAsync(GetBookModel model, CancellationToken cancellationToken)
    {
        var book = await books.FindAsync(model.OwnerId, model.Id, cancellationToken)
            ?? throw new UseCaseException(Failure.NotFound, "Livro não encontrado.");

        var activeIds = await categories.FindExistingIdsAsync(model.OwnerId, book.CategoryIds, cancellationToken);
        return BookCategories.ToResult(book, activeIds);
    }
}

public sealed class ListBooksHandler(IBookRepository books, ICategoryRepository categories, BookCategories bookCategories)
{
    public async Task<PageResult<BookResult>> HandleAsync(ListBooksModel model, CancellationToken cancellationToken)
    {
        var isbn = string.IsNullOrWhiteSpace(model.Isbn) ? null : BookIsbn.Normalize(model.Isbn)
            ?? throw new UseCaseException(Failure.InvalidInput, "Informe um ISBN-10 ou ISBN-13 válido.");
        var names = model.Categories.Where(name => !string.IsNullOrWhiteSpace(name))
            .Select(name => name.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var matchingIds = names.Length == 0 ? null :
            await categories.FindIdsByNamesAsync(model.OwnerId, names, cancellationToken);

        var search = new BookSearch(model.OwnerId, model.Authors, model.Publishers, matchingIds, model.Search, isbn);
        var result = await books.ListAsync(search, model.Pagination, cancellationToken);
        var ids = result.Items.SelectMany(book => book.CategoryIds).Distinct().ToArray();
        var activeIds = await bookCategories.FindExistingIdsAsync(model.OwnerId, ids, cancellationToken);
        var items = result.Items.Select(book => BookCategories.ToResult(book, activeIds)).ToArray();

        return new PageResult<BookResult>(items, result.Page, result.PageSize, result.TotalItems);
    }
}

public sealed class UpdateBookHandler(IBookRepository books, BookCategories categories)
{
    public async Task<BookResult> HandleAsync(UpdateBookModel model, CancellationToken cancellationToken)
    {
        if (await books.FindAsync(model.OwnerId, model.Id, cancellationToken) is null)
            throw new UseCaseException(Failure.NotFound, "Livro não encontrado.");

        var book = BookCategories.CreateBook(model.Id, model.OwnerId, model.Input);
        await categories.ValidateAsync(book, cancellationToken);
        if (!await books.UpdateAsync(book, cancellationToken))
            throw new UseCaseException(Failure.NotFound, "Livro não encontrado.");

        return BookCategories.ToResult(book);
    }
}

public sealed class UpdateBookCoverHandler(IBookRepository books)
{
    public async Task HandleAsync(UpdateBookCoverModel model, CancellationToken cancellationToken)
    {
        var photoUrl = Book.NormalizePhotoUrl(model.PhotoUrl)
            ?? throw new UseCaseException(Failure.InvalidInput, "Informe a URL da nova capa.");
        if (!await books.UpdateCoverAsync(model.OwnerId, model.Id, photoUrl, cancellationToken))
            throw new UseCaseException(Failure.NotFound, "Livro não encontrado.");
    }
}

public sealed class DeleteBookHandler(IBookRepository books)
{
    public async Task HandleAsync(DeleteBookModel model, CancellationToken cancellationToken)
    {
        if (!await books.DeleteAsync(model.OwnerId, model.Id, cancellationToken))
            throw new UseCaseException(Failure.NotFound, "Livro não encontrado.");
    }
}

public sealed class RecognizeBookHandler(IBookRecognitionService recognition)
{
    public Task<RecognizedBook> HandleAsync(RecognizeBookModel model, CancellationToken cancellationToken)
        => recognition.RecognizeAsync(model, cancellationToken);
}

public sealed class RecognizeBookByIsbnHandler(IBookRecognitionService recognition)
{
    public Task<RecognizedBook> HandleAsync(RecognizeBookByIsbnModel model, CancellationToken cancellationToken)
    {
        var isbn = BookIsbn.Normalize(model.Isbn)
            ?? throw new UseCaseException(Failure.InvalidInput, "Informe um ISBN-10 ou ISBN-13 válido.");

        return recognition.RecognizeByIsbnAsync(isbn, cancellationToken);
    }
}

public sealed class BookCategories(ICategoryRepository categories)
{
    public async Task ValidateAsync(Book book, CancellationToken cancellationToken)
    {
        var activeIds = await FindExistingIdsAsync(book.OwnerId, book.CategoryIds, cancellationToken);
        if (activeIds.Count != book.CategoryIds.Count)
            throw new UseCaseException(Failure.InvalidInput, "Uma ou mais categorias não estão na sua biblioteca.");
    }

    public Task<HashSet<Guid>> FindExistingIdsAsync(Guid ownerId, IReadOnlyCollection<Guid> ids,
        CancellationToken cancellationToken) =>
        ids.Count == 0 ? Task.FromResult(new HashSet<Guid>()) :
        categories.FindExistingIdsAsync(ownerId, ids, cancellationToken);

    public static Book CreateBook(Guid id, Guid ownerId, BookInput input) =>
        new(id, ownerId, input.Title, input.Description, input.IsRead, input.PhotoUrl, input.CategoryIds ?? [],
            input.Publisher, input.Author, input.Isbn);

    public static BookResult ToResult(Book book, HashSet<Guid>? activeIds = null) =>
        new(book.Id, book.Title, book.Description, book.IsRead, book.PhotoUrl,
            activeIds is null ? book.CategoryIds.ToArray() : book.CategoryIds.Where(activeIds.Contains).ToArray(),
            book.Publisher, book.Author, book.Isbn);
}
