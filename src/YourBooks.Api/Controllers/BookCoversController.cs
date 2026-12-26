using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YourBooks.Application.Books;

namespace YourBooks.Api.Controllers;

[Route("api/book-covers")]
public sealed class BookCoversController(IBookCoverStorage storage) : LibraryController
{
    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(BookImageUpload.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = BookImageUpload.MaxImageBytes)]
    [ProducesResponseType<BookCoverUploadResult>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<BookCoverUploadResult>> Upload([FromForm] BookPhotoForm form,
        CancellationToken cancellationToken)
    {
        BookImageUpload.ValidateLength(form.Image.Length);
        using var image = form.Image.OpenReadStream();
        var header = new byte[Math.Min(12, (int)form.Image.Length)];
        await image.ReadExactlyAsync(header, cancellationToken);
        var contentType = BookImageUpload.DetectContentType(header);
        image.Position = 0;
        var id = await storage.UploadAsync(image, contentType, cancellationToken);
        var path = Url.Action(nameof(Get), new { id = id.ToString("N") })!;
        return Created(path, new BookCoverUploadResult(path));
    }

    [AllowAnonymous]
    [HttpGet("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Get(Guid id, CancellationToken cancellationToken)
    {
        var cover = await storage.GetAsync(id, cancellationToken);
        if (cover is null) return NotFound();

        Response.Headers.CacheControl = "public, max-age=3600";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(cover.Content, cover.ContentType);
    }
}

public sealed record BookCoverUploadResult(string Path);
