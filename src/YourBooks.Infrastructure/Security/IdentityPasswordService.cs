using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using YourBooks.Application.Auth;

namespace YourBooks.Infrastructure.Security;

internal sealed class IdentityPasswordService : IPasswordService
{
    private static readonly object HashContext = new();
    private readonly PasswordHasher<object> _hasher = new(Options.Create(new PasswordHasherOptions
    {
        IterationCount = 210_000
    }));
    private readonly string _dummyHash;

    public IdentityPasswordService()
    {
        _dummyHash = Hash(Guid.NewGuid().ToString());
    }

    public string Hash(string password) => _hasher.HashPassword(HashContext, password);

    public bool Verify(string? hash, string password)
    {
        var verified = _hasher.VerifyHashedPassword(HashContext, hash ?? _dummyHash, password);
        return hash is not null && verified != PasswordVerificationResult.Failed;
    }
}
