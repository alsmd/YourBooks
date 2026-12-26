using YourBooks.Application.Common;

namespace YourBooks.Api.Controllers;

internal static class BookImageUpload
{
    public const int MaxImageBytes = 8 * 1024 * 1024;
    public const int MaxRequestBytes = MaxImageBytes + 64 * 1024;

    public static void ValidateLength(long length)
    {
        if (length is < 1 or > MaxImageBytes)
            throw new UseCaseException(Failure.InvalidInput, "Envie uma foto com até 8 MiB.");
    }

    public static string DetectContentType(ReadOnlySpan<byte> bytes)
    {
        if (bytes.StartsWith(new byte[] { 0xff, 0xd8, 0xff }))
            return "image/jpeg";

        if (bytes.StartsWith(new byte[] { 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a }))
            return "image/png";

        if (bytes.Length >= 12 && bytes.StartsWith("RIFF"u8) && bytes[8..].StartsWith("WEBP"u8))
            return "image/webp";

        throw new UseCaseException(Failure.InvalidInput, "Envie uma imagem JPEG, PNG ou WebP válida.");
    }
}
