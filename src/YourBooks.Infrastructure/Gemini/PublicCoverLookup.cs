using System.Net;
using System.Net.Sockets;
using YourBooks.Domain.Entities;

namespace YourBooks.Infrastructure.Gemini;

internal sealed class PublicCoverLookup(HttpClient client)
{
    private const int MaxRedirects = 3;

    public async Task<string?> FindAsync(string? suggestedUrl, CancellationToken cancellationToken)
    {
        if (!Uri.TryCreate(suggestedUrl?.Trim(), UriKind.Absolute, out var original) || !IsWebAddress(original))
            return null;

        original = DisableOpenLibraryPlaceholder(original);
        if (original.AbsoluteUri.Length > Book.MaxPhotoUrlLength)
            return null;
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(TimeSpan.FromSeconds(5));
        var current = original;
        try
        {
            for (var redirects = 0; redirects <= MaxRedirects; redirects++)
            {
                using var response = await client.GetAsync(current, HttpCompletionOption.ResponseHeadersRead, deadline.Token);
                if (response.StatusCode is HttpStatusCode.OK or HttpStatusCode.PartialContent)
                {
                    return response.Content.Headers.ContentLength != 0 &&
                        response.Content.Headers.ContentType?.MediaType?.StartsWith("image/", StringComparison.OrdinalIgnoreCase) is true
                        ? original.AbsoluteUri : null;
                }

                if (response.StatusCode is not (HttpStatusCode.MovedPermanently or HttpStatusCode.Found or
                    HttpStatusCode.SeeOther or HttpStatusCode.TemporaryRedirect or HttpStatusCode.PermanentRedirect) ||
                    response.Headers.Location is not { } location || !Uri.TryCreate(current, location, out var next) ||
                    !IsWebAddress(next))
                    return null;

                current = DisableOpenLibraryPlaceholder(next);
            }
        }
        catch (Exception exception) when (exception is HttpRequestException ||
            exception is OperationCanceledException && !cancellationToken.IsCancellationRequested)
        {
            return null;
        }

        return null;
    }

    public static SocketsHttpHandler CreateHandler() => new()
    {
        AllowAutoRedirect = false,
        UseCookies = false,
        UseProxy = false,
        MaxResponseDrainSize = 0,
        PooledConnectionLifetime = TimeSpan.FromMinutes(2),
        ConnectCallback = ConnectPublicAsync
    };

    private static bool IsWebAddress(Uri uri) =>
        uri.Scheme is "http" or "https" && uri.IsDefaultPort && !uri.IsLoopback && uri.UserInfo.Length == 0 &&
        uri.Host.Length > 0 && uri.AbsoluteUri.Length <= Book.MaxPhotoUrlLength;

    private static Uri DisableOpenLibraryPlaceholder(Uri uri)
    {
        if (uri.Host != "covers.openlibrary.org" || !uri.AbsolutePath.StartsWith("/b/", StringComparison.Ordinal))
            return uri;

        var query = uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries)
            .Where(parameter => !parameter.StartsWith("default=", StringComparison.OrdinalIgnoreCase));
        return new UriBuilder(uri) { Query = string.Join('&', query.Append("default=false")) }.Uri;
    }

    private static async ValueTask<Stream> ConnectPublicAsync(SocketsHttpConnectionContext context,
        CancellationToken cancellationToken)
    {
        var endpoint = context.DnsEndPoint;
        var addresses = await Dns.GetHostAddressesAsync(endpoint.Host, cancellationToken);
        // Connect to the checked address so the request cannot resolve that hostname again.
        foreach (var address in addresses.Where(IsPublicAddress).OrderBy(address => address.AddressFamily != AddressFamily.InterNetwork))
        {
            var socket = new Socket(address.AddressFamily, SocketType.Stream, ProtocolType.Tcp);
            try
            {
                await socket.ConnectAsync(new IPEndPoint(address, endpoint.Port), cancellationToken);
                return new NetworkStream(socket, ownsSocket: true);
            }
            catch (SocketException)
            {
                socket.Dispose();
            }
            catch
            {
                socket.Dispose();
                throw;
            }
        }

        throw new HttpRequestException("A capa não pôde ser acessada em um endereço público.");
    }

    private static bool IsPublicAddress(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6)
            address = address.MapToIPv4();

        var bytes = address.GetAddressBytes();
        if (address.AddressFamily == AddressFamily.InterNetwork)
        {
            return bytes is not ([0 or 10 or 127 or >= 224, ..] or [100, >= 64 and <= 127, ..] or
                [169, 254, ..] or [172, >= 16 and <= 31, ..] or [192, 168, ..] or [192, 0, 0 or 2, _] or
                [192, 88, 99, _] or [198, 18 or 19, ..] or [198, 51, 100, _] or [203, 0, 113, _] or [168, 63, 129, 16]);
        }

        return address.AddressFamily == AddressFamily.InterNetworkV6 && (bytes[0] & 0xE0) == 0x20 &&
            bytes is not ([0x20, 0x02, ..] or [0x20, 0x01, 0x00, 0x00, ..] or [0x20, 0x01, 0x0D, 0xB8, ..]);
    }
}
