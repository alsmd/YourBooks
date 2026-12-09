using Microsoft.AspNetCore.Mvc;
using YourBooks.Application.Categories.Handlers;
using YourBooks.Application.Categories.Models;

namespace YourBooks.Api.Controllers;

[Route("api/categories")]
public sealed class CategoriesController : LibraryController
{
    [HttpGet]
    [ProducesResponseType<CategoryResult[]>(StatusCodes.Status200OK)]
    public async Task<ActionResult<CategoryResult[]>> List([FromQuery] string? name,
        [FromServices] ListCategoriesHandler handler, CancellationToken cancellationToken) =>
        Ok(await handler.HandleAsync(new ListCategoriesModel(OwnerId, name), cancellationToken));

    [HttpGet("{id:guid}")]
    [ProducesResponseType<CategoryResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CategoryResult>> Get(Guid id, [FromServices] GetCategoryHandler handler,
        CancellationToken cancellationToken) =>
        Ok(await handler.HandleAsync(new GetCategoryModel(OwnerId, id), cancellationToken));

    [HttpPost]
    [ProducesResponseType<CategoryResult>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CategoryResult>> Create(CategoryInput input,
        [FromServices] CreateCategoryHandler handler, CancellationToken cancellationToken)
    {
        var category = await handler.HandleAsync(new CreateCategoryModel(OwnerId, input), cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = category.Id }, category);
    }

    [HttpPut("{id:guid}")]
    [ProducesResponseType<CategoryResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CategoryResult>> Update(Guid id, CategoryInput input,
        [FromServices] UpdateCategoryHandler handler, CancellationToken cancellationToken) =>
        Ok(await handler.HandleAsync(new UpdateCategoryModel(OwnerId, id, input), cancellationToken));

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> Delete(Guid id, [FromServices] DeleteCategoryHandler handler,
        CancellationToken cancellationToken)
    {
        await handler.HandleAsync(new DeleteCategoryModel(OwnerId, id), cancellationToken);
        return NoContent();
    }
}
