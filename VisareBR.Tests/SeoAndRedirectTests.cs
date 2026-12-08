using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using VisareBR.Api.Controllers;
using VisareBR.Api.Services;
using VisareBR.Core.Data;
using VisareBR.Core.Entities;
using VisareBR.Core.Events;
using Xunit;

namespace VisareBR.Tests;

public class SeoAndRedirectTests
{
    private sealed class FakeWebHostEnvironment(string webRootPath) : IWebHostEnvironment
    {
        public string WebRootPath { get; set; } = webRootPath;
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string ApplicationName { get; set; } = "VisareBR.Api";
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
        public string ContentRootPath { get; set; } = webRootPath;
        public string EnvironmentName { get; set; } = "Production";
    }

    private static ApplicationDbContext CreateInMemoryContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        var config = new Mock<IConfiguration>();
        config.Setup(c => c["EncryptionKey"]).Returns("Test_Super_Secret_Key_2026_Key!");

        return new ApplicationDbContext(options, config.Object);
    }

    private static SlugRedirectService CreateRedirectService() =>
        new(Mock.Of<IServiceScopeFactory>(), NullLogger<SlugRedirectService>.Instance);

    [Theory]
    [InlineData("quanto-custa-para-tirar-o-visto-de-turista-para-os-estados-unidos", "valor-do-visto-americano-quanto-custa-e-como-pagar")]
    [InlineData("como-tirar-visto-americano-de-turismo", "o-processo-completo-para-tirar-o-visto-americano-de-turismo-guia-ultra-detalhado")]
    [InlineData("visto-americano-de-turismo-o-guia-estrategico", "o-processo-completo-para-tirar-o-visto-americano-de-turismo-guia-ultra-detalhado")]
    [InlineData("renovacao-de-visto-americano-preciso-fazer-entrevista", "renovacao-do-visto-americano-em-2026-passo-a-passo-e-mudancas")]
    public void SlugRedirectService_ShouldIncludeConfiguredArticleRedirects(string oldSlug, string expectedNewSlug)
    {
        var service = CreateRedirectService();
        bool found = service.TryGetTargetSlug(oldSlug, out string actualTarget);

        Assert.True(found);
        Assert.Equal(expectedNewSlug, actualTarget);
    }

    [Theory]
    [InlineData("/admin", true)]
    [InlineData("/admin/config", true)]
    [InlineData("/login", true)]
    [InlineData("/", false)]
    [InlineData("/artigos", false)]
    [InlineData("/avaliacao-de-perfil", false)]
    public void ShouldNoIndexRoute_ShouldMatchAdminAndLoginOnly(string path, bool expected)
    {
        Assert.Equal(expected, SpaPrerenderService.ShouldNoIndexRoute(path));
    }

    [Fact]
    public async Task RenderPageAsync_ShouldReturn404AndNoIndex_WhenArticleDoesNotExist()
    {
        string tempDir = Path.Combine(Path.GetTempPath(), "visare_test_" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tempDir);
        try
        {
            await File.WriteAllTextAsync(
                Path.Combine(tempDir, "index.html"),
                "<!doctype html><html><head><title>VisareBR</title><meta name=\"robots\" content=\"index, follow\" /></head><body><div id=\"root\"></div></body></html>");

            using var context = CreateInMemoryContext();
            using var cache = new MemoryCache(new MemoryCacheOptions());
            var service = new SpaPrerenderService(context, cache, new FakeWebHostEnvironment(tempDir), CreateRedirectService());

            var result = await service.RenderPageAsync("/artigos/slug-que-nao-existe");

            Assert.Equal(StatusCodes.Status404NotFound, result.StatusCode);
            Assert.True(result.NoIndex);
            Assert.Contains("content=\"noindex, nofollow\"", result.Html);
        }
        finally
        {
            Directory.Delete(tempDir, recursive: true);
        }
    }

    [Theory]
    [InlineData("/admin")]
    [InlineData("/login")]
    public async Task RenderPageAsync_ShouldInjectNoIndex_ForAdminAndLogin(string route)
    {
        string tempDir = Path.Combine(Path.GetTempPath(), "visare_test_" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tempDir);
        try
        {
            await File.WriteAllTextAsync(
                Path.Combine(tempDir, "index.html"),
                "<!doctype html><html><head><title>VisareBR</title><meta name=\"robots\" content=\"index, follow\" /></head><body><div id=\"root\"></div></body></html>");

            using var context = CreateInMemoryContext();
            using var cache = new MemoryCache(new MemoryCacheOptions());
            var service = new SpaPrerenderService(context, cache, new FakeWebHostEnvironment(tempDir), CreateRedirectService());

            var result = await service.RenderPageAsync(route);

            Assert.Equal(StatusCodes.Status200OK, result.StatusCode);
            Assert.True(result.NoIndex);
            Assert.Contains("content=\"noindex, nofollow\"", result.Html);
        }
        finally
        {
            Directory.Delete(tempDir, recursive: true);
        }
    }

    [Fact]
    public void NormalizeHtmlSpaces_ShouldReplaceNbspAndNonBreakingSpace()
    {
        string input = "<p>Visto&nbsp;americano\u00a0para&NBSP;turismo.</p>";
        string output = ArticleHtmlHelper.NormalizeHtmlSpaces(input);

        Assert.Equal("<p>Visto americano para turismo.</p>", output);
    }

    [Fact]
    public async Task GetArticles_ShouldExcludeRedirectedArticlesAndCleanRecommendations()
    {
        using var context = CreateInMemoryContext();
        context.Users.Add(new ApplicationUser
        {
            Id = "test-author-id",
            UserName = "author@visarebr.com",
            FullName = "Test Author"
        });
        var oldArticle = new Article
        {
            Id = 10,
            Title = "Artigo Antigo",
            Slug = "como-tirar-visto-americano-de-turismo",
            Summary = "Antigo",
            AuthorId = "test-author-id"
        };
        var activeArticle = new Article
        {
            Id = 20,
            Title = "Guia Completo",
            Slug = "o-processo-completo-para-tirar-o-visto-americano-de-turismo-guia-ultra-detalhado",
            Summary = "Novo",
            AuthorId = "test-author-id",
            ContentBlocks = new List<ArticleBlock>
            {
                new RecommendationBlock
                {
                    ArticleId = 20,
                    Order = 0,
                    RecommendedArticleIds = new List<int> { 10, 30 }
                }
            }
        };
        var otherArticle = new Article
        {
            Id = 30,
            Title = "Outro Artigo",
            Slug = "outro-artigo",
            Summary = "Outro",
            AuthorId = "test-author-id"
        };

        context.Articles.AddRange(oldArticle, activeArticle, otherArticle);
        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();

        using var cache = new MemoryCache(new MemoryCacheOptions());
        var controller = new BlogController(
            context,
            cache,
            Mock.Of<IArticleEventDispatcher>(),
            CreateRedirectService());

        var actionResult = await controller.GetArticles();
        var okResult = Assert.IsType<OkObjectResult>(actionResult.Result);
        var returned = Assert.IsAssignableFrom<IEnumerable<Article>>(okResult.Value).ToList();

        Assert.DoesNotContain(returned, a => a.Id == 10);
        var keptActive = returned.Single(a => a.Id == 20);
        var recBlock = keptActive.ContentBlocks.OfType<RecommendationBlock>().Single();
        Assert.Equal(new List<int> { 30 }, recBlock.RecommendedArticleIds);
    }
}
