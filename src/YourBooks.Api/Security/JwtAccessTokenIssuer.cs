using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using YourBooks.Application.Auth;
using YourBooks.Application.Auth.Models;
using YourBooks.Domain.Entities;

namespace YourBooks.Api.Security;

internal sealed record JwtSettings(string Issuer, string Audience, TimeSpan Lifetime, SymmetricSecurityKey Key)
{
    public static JwtSettings Load(IConfiguration configuration, bool development)
    {
        var configuredKey = configuration["Jwt:SigningKey"];
        byte[] key;
        if (string.IsNullOrWhiteSpace(configuredKey) && development)
        {
            key = RandomNumberGenerator.GetBytes(32);
        }
        else
        {
            key = new byte[configuredKey?.Length ?? 0];
            if (configuredKey is null || !Convert.TryFromBase64String(configuredKey, key, out var length) ||
                length < 32)
            {
                throw new InvalidOperationException("Configure Jwt__SigningKey com pelo menos 32 bytes em Base64.");
            }

            key = key[..length];
        }

        var lifetimeMinutes = configuration.GetValue("Jwt:LifetimeMinutes", 60);
        if (lifetimeMinutes is < 1 or > 1_440)
            throw new InvalidOperationException("Jwt__LifetimeMinutes deve estar entre 1 e 1440.");

        return new JwtSettings(
            configuration["Jwt:Issuer"] ?? "YourBooks",
            configuration["Jwt:Audience"] ?? "YourBooks",
            TimeSpan.FromMinutes(lifetimeMinutes),
            new SymmetricSecurityKey(key));
    }
}

internal sealed class JwtAccessTokenIssuer(JwtSettings settings, TimeProvider clock) : IAccessTokenIssuer
{
    private readonly JsonWebTokenHandler _handler = new();

    public AuthResult Issue(User user)
    {
        var issuedAt = DateTimeOffset.FromUnixTimeSeconds(clock.GetUtcNow().ToUnixTimeSeconds());
        var expiresAt = issuedAt + settings.Lifetime;
        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = settings.Issuer,
            Audience = settings.Audience,
            Subject = new ClaimsIdentity([new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString())]),
            SigningCredentials = new SigningCredentials(settings.Key, SecurityAlgorithms.HmacSha256),
            IssuedAt = issuedAt.UtcDateTime,
            NotBefore = issuedAt.UtcDateTime,
            Expires = expiresAt.UtcDateTime
        };

        return new AuthResult(user.Id, user.Email, _handler.CreateToken(descriptor), expiresAt);
    }
}
