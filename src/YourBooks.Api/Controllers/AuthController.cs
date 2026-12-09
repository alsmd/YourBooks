using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using YourBooks.Application.Auth.Handlers;
using YourBooks.Application.Auth.Models;

namespace YourBooks.Api.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/auth")]
public sealed class AuthController : ControllerBase
{
    [HttpPost("register")]
    [ProducesResponseType<AuthResult>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<AuthResult>> Register(RegisterModel model, [FromServices] RegisterHandler handler,
        CancellationToken cancellationToken) =>
        StatusCode(StatusCodes.Status201Created, await handler.HandleAsync(model, cancellationToken));

    [HttpPost("login")]
    [ProducesResponseType<AuthResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<AuthResult>> Login(LoginModel model, [FromServices] LoginHandler handler,
        CancellationToken cancellationToken) =>
        Ok(await handler.HandleAsync(model, cancellationToken));
}
