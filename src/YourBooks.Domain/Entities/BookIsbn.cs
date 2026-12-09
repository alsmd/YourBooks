namespace YourBooks.Domain.Entities;

public static class BookIsbn
{
    public const int MaxInputLength = 32;

    public static string? Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > MaxInputLength)
            return null;

        var isbn = Compact(value);

        if (isbn.Length == 13 && (isbn.StartsWith("978", StringComparison.Ordinal) ||
            isbn.StartsWith("979", StringComparison.Ordinal)) && isbn.All(char.IsAsciiDigit))
        {
            return Isbn13CheckDigit(isbn[..12]) == isbn[^1] - '0' ? isbn : null;
        }

        if (isbn.Length == 10 && isbn.Take(9).All(char.IsAsciiDigit) &&
            (char.IsAsciiDigit(isbn[9]) || isbn[9] == 'X'))
        {
            return Isbn10CheckDigit(isbn[..9]) == isbn[^1] ? isbn : null;
        }

        return null;
    }

    public static string Compact(string value) =>
        string.Concat(value.Where(character => character != '-' && !char.IsWhiteSpace(character))).ToUpperInvariant();

    public static string? Alternate(string isbn)
    {
        if (isbn.Length == 10)
        {
            var prefix = "978" + isbn[..9];
            return prefix + Isbn13CheckDigit(prefix);
        }

        if (isbn.StartsWith("978", StringComparison.Ordinal))
        {
            var prefix = isbn[3..12];
            return prefix + Isbn10CheckDigit(prefix);
        }

        return null;
    }

    private static int Isbn13CheckDigit(string prefix) =>
        (10 - prefix.Select((digit, index) => (digit - '0') * (index % 2 == 0 ? 1 : 3)).Sum() % 10) % 10;

    private static char Isbn10CheckDigit(string prefix)
    {
        var digit = (11 - prefix.Select((character, index) => (character - '0') * (10 - index)).Sum() % 11) % 11;
        return digit == 10 ? 'X' : (char)('0' + digit);
    }
}
