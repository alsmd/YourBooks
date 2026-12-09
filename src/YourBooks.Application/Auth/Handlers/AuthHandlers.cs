using YourBooks.Application.Auth.Models;
using YourBooks.Application.Common;
using YourBooks.Domain.Entities;

namespace YourBooks.Application.Auth.Handlers;

public sealed class RegisterHandler(IUserRepository users, IPasswordService passwords, IAccessTokenIssuer tokens)
{
    public async Task<AuthResult> HandleAsync(RegisterModel model, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(model.Password) || model.Password.Length is < 8 or > 128)
            throw new UseCaseException(Failure.InvalidInput, "A senha deve ter entre 8 e 128 caracteres.");

        var user = new User(Guid.NewGuid(), model.Email, passwords.Hash(model.Password));
        if (!await users.TryAddAsync(user, cancellationToken))
            throw new UseCaseException(Failure.Conflict, "Já existe uma conta com esse e-mail.");

        return tokens.Issue(user);
    }
}

public sealed class LoginHandler(IUserRepository users, IPasswordService passwords, IAccessTokenIssuer tokens)
{
    public async Task<AuthResult> HandleAsync(LoginModel model, CancellationToken cancellationToken)
    {
        var user = await users.FindByEmailAsync(User.NormalizeEmail(model.Email), cancellationToken);
        if (!passwords.Verify(user?.PasswordHash, model.Password) || user is null)
            throw new UseCaseException(Failure.Unauthorized, "E-mail ou senha inválidos.");

        return tokens.Issue(user);
    }
}
