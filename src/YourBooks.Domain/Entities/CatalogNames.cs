using System.Text;

namespace YourBooks.Domain.Entities;

public static class CatalogNames
{
    public static string Key(string name)
    {
        var key = new StringBuilder(name.Length);
        foreach (var character in name.Normalize(NormalizationForm.FormKD).EnumerateRunes())
        {
            if (Rune.IsLetterOrDigit(character))
                key.Append(Rune.ToUpperInvariant(character).ToString());
        }

        return key.Length > 0 ? key.ToString() : "raw:" + name.Trim().ToUpperInvariant();
    }
}
