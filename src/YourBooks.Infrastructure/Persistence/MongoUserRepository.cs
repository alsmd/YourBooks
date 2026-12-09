using MongoDB.Driver;
using YourBooks.Application.Auth;
using YourBooks.Domain.Entities;

namespace YourBooks.Infrastructure.Persistence;

internal sealed class MongoUserRepository(MongoLibrary library) : IUserRepository
{
    public async Task<User?> FindByEmailAsync(string normalizedEmail, CancellationToken cancellationToken)
    {
        var document = await library.Users.Find(user => user.NormalizedEmail == normalizedEmail)
            .FirstOrDefaultAsync(cancellationToken);

        return document?.ToDomain();
    }

    public async Task<bool> TryAddAsync(User user, CancellationToken cancellationToken)
    {
        await library.EnsureIndexesAsync(cancellationToken);
        try
        {
            await library.Users.InsertOneAsync(UserDocument.FromDomain(user), cancellationToken: cancellationToken);
            return true;
        }
        catch (MongoWriteException exception) when (exception.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            return false;
        }
    }
}
