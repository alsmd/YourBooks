using System.ComponentModel.DataAnnotations;
using YourBooks.Domain.Entities;

namespace YourBooks.Application.Auth.Models;

public sealed record RegisterModel(
    [Required, StringLength(User.MaxEmailLength), EmailAddress] string Email,
    [Required, StringLength(128, MinimumLength = 8), DataType(DataType.Password)] string Password);

public sealed record LoginModel(
    [Required, StringLength(User.MaxEmailLength), EmailAddress] string Email,
    [Required, StringLength(128), DataType(DataType.Password)] string Password);

public sealed record AuthResult(Guid UserId, string Email, string Token, DateTimeOffset ExpiresAt);
