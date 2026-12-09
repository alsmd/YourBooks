using Microsoft.AspNetCore.Mvc;
using YourBooks.Application.Catalogs.Handlers;
using YourBooks.Application.Catalogs.Models;
using YourBooks.Domain.Entities;

namespace YourBooks.Api.Controllers;

public abstract class CatalogController : LibraryController
{
    protected abstract CatalogKind Kind { get; }

    [HttpGet]
    [ProducesResponseType<CatalogResult[]>(StatusCodes.Status200OK)]
    public async Task<ActionResult<CatalogResult[]>> List([FromQuery] string? name,
        [FromServices] ListCatalogEntriesHandler handler, CancellationToken cancellationToken) =>
        Ok(await handler.HandleAsync(new ListCatalogEntriesModel(OwnerId, Kind, name), cancellationToken));

    [HttpGet("{id:guid}")]
    [ProducesResponseType<CatalogResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CatalogResult>> Get(Guid id, [FromServices] GetCatalogEntryHandler handler,
        CancellationToken cancellationToken) =>
        Ok(await handler.HandleAsync(new GetCatalogEntryModel(OwnerId, Kind, id), cancellationToken));

    [HttpPost]
    [ProducesResponseType<CatalogResult>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CatalogResult>> Create(CatalogInput input,
        [FromServices] CreateCatalogEntryHandler handler, CancellationToken cancellationToken)
    {
        var entry = await handler.HandleAsync(new CreateCatalogEntryModel(OwnerId, Kind, input), cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = entry.Id }, entry);
    }

    [HttpPut("{id:guid}")]
    [ProducesResponseType<CatalogResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CatalogResult>> Update(Guid id, CatalogInput input,
        [FromServices] UpdateCatalogEntryHandler handler, CancellationToken cancellationToken) =>
        Ok(await handler.HandleAsync(new UpdateCatalogEntryModel(OwnerId, Kind, id, input), cancellationToken));

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> Delete(Guid id, [FromServices] DeleteCatalogEntryHandler handler,
        CancellationToken cancellationToken)
    {
        await handler.HandleAsync(new DeleteCatalogEntryModel(OwnerId, Kind, id), cancellationToken);
        return NoContent();
    }
}

[Route("api/authors")]
public sealed class AuthorsController : CatalogController
{
    protected override CatalogKind Kind => CatalogKind.Author;
}

[Route("api/publishers")]
public sealed class PublishersController : CatalogController
{
    protected override CatalogKind Kind => CatalogKind.Publisher;
}
