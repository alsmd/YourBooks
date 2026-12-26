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

    [HttpPatch("{id:guid}/cover")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateCover(Guid id, UpdateBookCoverInput input,
        [FromServices] UpdateBookCoverHandler handler, CancellationToken cancellationToken)
    {
        await handler.HandleAsync(new UpdateBookCoverModel(OwnerId, id, input.PhotoUrl), cancellationToken);
        return NoContent();
    }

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
    [RequestSizeLimit(BookImageUpload.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = BookImageUpload.MaxImageBytes)]
    [ProducesResponseType<RecognizedBook>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<RecognizedBook>> Recognize([FromForm] BookPhotoForm form,
        [FromServices] RecognizeBookHandler handler, CancellationToken cancellationToken)
    {
        BookImageUpload.ValidateLength(form.Image.Length);

        using var buffer = new MemoryStream((int)form.Image.Length);
        await form.Image.CopyToAsync(buffer, cancellationToken);
        var bytes = buffer.GetBuffer().AsMemory(0, (int)buffer.Length);
        var contentType = BookImageUpload.DetectContentType(bytes.Span);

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
