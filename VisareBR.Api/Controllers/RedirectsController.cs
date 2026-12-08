using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using VisareBR.Api.Observability;
using VisareBR.Api.Services;

namespace VisareBR.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/admin/redirects")]
public class RedirectsController : ControllerBase
{
    private readonly ISlugRedirectService _redirectService;
    private readonly IMemoryCache _cache;

    public sealed class CreateRedirectDto
    {
        public string OldSlug { get; set; } = string.Empty;
        public string NewSlug { get; set; } = string.Empty;
    }

    public RedirectsController(ISlugRedirectService redirectService, IMemoryCache cache)
    {
        _redirectService = redirectService;
        _cache = cache;
    }

    [HttpGet]
    public ActionResult<IEnumerable<SlugRedirectEntry>> GetAll()
    {
        return Ok(_redirectService.GetAllRedirects());
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateRedirectDto dto)
    {
        string oldSlug = NormalizeSlugInput(dto.OldSlug);
        string newSlug = NormalizeSlugInput(dto.NewSlug);

        if (string.IsNullOrWhiteSpace(oldSlug) || string.IsNullOrWhiteSpace(newSlug))
        {
            return BadRequest("Informe o endereço antigo e o novo endereço.");
        }

        if (oldSlug.Equals(newSlug, StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest("O endereço antigo e o novo não podem ser iguais.");
        }

        await _redirectService.RegisterRedirectAsync(oldSlug, newSlug);
        InvalidateCaches(oldSlug, newSlug);
        VisareBRTelemetry.RecordAdminAction("redirect_created");

        return Ok(new SlugRedirectEntry(oldSlug, newSlug));
    }

    [HttpDelete("{oldSlug}")]
    public async Task<IActionResult> Delete(string oldSlug)
    {
        string normalized = NormalizeSlugInput(oldSlug);
        if (string.IsNullOrWhiteSpace(normalized)) return BadRequest();

        bool removed = await _redirectService.RemoveRedirectAsync(normalized);
        if (!removed) return NotFound();

        InvalidateCaches(normalized, null);
        VisareBRTelemetry.RecordAdminAction("redirect_deleted");

        return NoContent();
    }

    public static string NormalizeSlugInput(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return string.Empty;

        string value = input.Trim();
        if (Uri.TryCreate(value, UriKind.Absolute, out var uri))
        {
            value = uri.AbsolutePath;
        }

        value = value.Trim('/');
        if (value.StartsWith("artigos/", StringComparison.OrdinalIgnoreCase))
        {
            value = value.Substring("artigos/".Length);
        }
        else if (value.StartsWith("blog/", StringComparison.OrdinalIgnoreCase))
        {
            value = value.Substring("blog/".Length);
        }

        return value.Trim('/').ToLowerInvariant();
    }

    private void InvalidateCaches(string oldSlug, string? newSlug)
    {
        _cache.Remove("articles_list_all");
        _cache.Remove("sitemap_xml");
        _cache.Remove($"article_slug_{oldSlug}");
        _cache.Remove($"article_prerender_{oldSlug}");
        if (!string.IsNullOrWhiteSpace(newSlug))
        {
            _cache.Remove($"article_slug_{newSlug}");
            _cache.Remove($"article_prerender_{newSlug}");
        }
    }
}
