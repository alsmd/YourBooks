using System.Net.Mail;

namespace YourBooks.Domain.Entities;

public sealed class User
{
    public const int MaxEmailLength = 254;

    public Guid Id { get; }
    public string Email { get; }
    public string NormalizedEmail => NormalizeEmail(Email);
    public string PasswordHash { get; }

    public User(Guid id, string email, string passwordHash)
    {
        email = email.Trim();
        if (email.Length > MaxEmailLength || !MailAddress.TryCreate(email, out var parsed) ||
            parsed.Address != email)
        {
            throw new DomainRuleException("Informe um endereço de e-mail válido.");
        }

        Id = id;
        Email = email;
        PasswordHash = passwordHash;
    }

    public static string NormalizeEmail(string email) => email.Trim().ToUpperInvariant();
}
