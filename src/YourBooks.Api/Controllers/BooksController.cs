using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;
using YourBooks.Application.Books.Handlers;
using YourBooks.Application.Books.Models;
using YourBooks.Application.Common;
using YourBooks.Domain.Entities;

namespace YourBooks.Api.Controllers;

[Route("api/books")]
public sealed class BooksController : LibraryController
{
    private const int MaxImageBytes = 8 * 1024 * 1024;
    private const int MaxRequestBytes = MaxImageBytes + 64 * 1024;

    [HttpGet]
    [ProducesResponseType<PageResult<BookResult>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PageResult<BookResult>>> List([FromQuery] BookListQuery query,
        [FromServices] ListBooksHandler handler, CancellationToken cancellationToken)
    {
        var pagination = new PageRequest(query.Page, query.PageSize);
        var model = new ListBooksModel(OwnerId, query.Authors, query.Publishers, query.Categories, pagination,
            query.Search, query.Isbn);
        return Ok(await handler.HandleAsync(model, cancellationToken));
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType<BookResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BookResult>> Get(Guid id, [FromServices] GetBookHandler handler,
        CancellationToken cancellationToken) =>
        Ok(await handler.HandleAsync(new GetBookModel(OwnerId, id), cancellationToken));

    [HttpPost]
    [ProducesResponseType<BookResult>(StatusCodes.Status201Created)]
    public async Task<ActionResult<BookResult>> Create(BookInput input, [FromServices] CreateBookHandler handler,
        CancellationToken cancellationToken)
    {
        var book = await handler.HandleAsync(new CreateBookModel(OwnerId, input), cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = book.Id }, book);
    }

    [HttpPut("{id:guid}")]
    [ProducesResponseType<BookResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BookResult>> Update(Guid id, BookInput input,
        [FromServices] UpdateBookHandler handler, CancellationToken cancellationToken) =>
        Ok(await handler.HandleAsync(new UpdateBookModel(OwnerId, id, input), cancellationToken));

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> Delete(Guid id, [FromServices] DeleteBookHandler handler,
        CancellationToken cancellationToken)
    {
        await handler.HandleAsync(new DeleteBookModel(OwnerId, id), cancellationToken);
        return NoContent();
    }

    [HttpPost("recognize")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxImageBytes)]
    [ProducesResponseType<RecognizedBook>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<RecognizedBook>> Recognize([FromForm] BookPhotoForm form,
        [FromServices] RecognizeBookHandler handler, CancellationToken cancellationToken)
    {
        if (form.Image.Length is < 1 or > MaxImageBytes)
            throw new UseCaseException(Failure.InvalidInput, "Envie uma foto com até 8 MiB.");

        using var buffer = new MemoryStream((int)form.Image.Length);
        await form.Image.CopyToAsync(buffer, cancellationToken);
        var bytes = buffer.GetBuffer().AsMemory(0, (int)buffer.Length);
        var contentType = DetectImageType(bytes.Span)
            ?? throw new UseCaseException(Failure.InvalidInput, "Envie uma imagem JPEG, PNG ou WebP válida.");

        return Ok(await handler.HandleAsync(new RecognizeBookModel(contentType, bytes), cancellationToken));
    }

    [HttpPost("recognize/isbn")]
    [ProducesResponseType<RecognizedBook>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<RecognizedBook>> RecognizeByIsbn(RecognizeBookByIsbnModel model,
        [FromServices] RecognizeBookByIsbnHandler handler, CancellationToken cancellationToken) =>
        Ok(await handler.HandleAsync(model, cancellationToken));

    private static string? DetectImageType(ReadOnlySpan<byte> bytes)
    {
        if (bytes.StartsWith(new byte[] { 0xff, 0xd8, 0xff }))
            return "image/jpeg";

        if (bytes.StartsWith(new byte[] { 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a }))
            return "image/png";

        if (bytes.Length >= 12 && bytes.StartsWith("RIFF"u8) && bytes[8..].StartsWith("WEBP"u8))
            return "image/webp";

        return null;
    }
}

public sealed class BookListQuery
{
    [FromQuery(Name = "search"), StringLength(Book.MaxTitleLength)]
    public string? Search { get; init; }

    [FromQuery(Name = "isbn"), StringLength(BookIsbn.MaxInputLength)]
    public string? Isbn { get; init; }

    [FromQuery(Name = "author")]
    public string[] Authors { get; init; } = [];

    [FromQuery(Name = "publisher")]
    public string[] Publishers { get; init; } = [];

    [FromQuery(Name = "categories")]
    public string[] Categories { get; init; } = [];

    [FromQuery(Name = "page"), Range(1, int.MaxValue)]
    public int Page { get; init; } = 1;

    [FromQuery(Name = "pageSize"), Range(1, PageRequest.MaxPageSize)]
    public int PageSize { get; init; } = PageRequest.DefaultPageSize;
}

public sealed class BookPhotoForm
{
    [Required]
    public IFormFile Image { get; init; } = null!;
}
