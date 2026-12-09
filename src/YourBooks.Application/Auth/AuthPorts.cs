using YourBooks.Application.Auth.Models;
using YourBooks.Domain.Entities;

namespace YourBooks.Application.Auth;

public interface IUserRepository
{
    Task<User?> FindByEmailAsync(string normalizedEmail, CancellationToken cancellationToken);
    Task<bool> TryAddAsync(User user, CancellationToken cancellationToken);
}

public interface IPasswordService
{
    string Hash(string password);
    bool Verify(string? hash, string password);
}

public interface IAccessTokenIssuer
{
    AuthResult Issue(User user);
}
