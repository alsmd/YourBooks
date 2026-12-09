using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.JsonWebTokens;

namespace YourBooks.Api.Controllers;

[ApiController]
[Authorize]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
public abstract class LibraryController : ControllerBase
{
    protected Guid OwnerId => Guid.Parse(User.FindFirst(JwtRegisteredClaimNames.Sub)!.Value);
}
