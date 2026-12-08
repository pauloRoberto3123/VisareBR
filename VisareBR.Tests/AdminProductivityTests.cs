using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using VisareBR.Api.Controllers;
using VisareBR.Api.Services;
using VisareBR.Core.Data;
using VisareBR.Core.Entities;
using VisareBR.Core.Events;
using Xunit;

namespace VisareBR.Tests;

public class AdminProductivityTests
{
    private static ApplicationDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        var config = new Mock<IConfiguration>();
        config.Setup(c => c["EncryptionKey"]).Returns("Test_Super_Secret_Key_2026_Key!");

        var context = new ApplicationDbContext(options, config.Object);
        context.Users.Add(new ApplicationUser
        {
            Id = "test-author-id",
            UserName = "author@visarebr.com",
            FullName = "Test Author"
        });
        context.SaveChanges();
        return context;
    }

    private static BlogController CreateBlogController(
        ApplicationDbContext context,
        IMemoryCache cache,
        Mock<IArticleEventDispatcher> dispatcher)
    {
        var user = new ClaimsPrincipal(new ClaimsIdentity(
        [
            new Claim(ClaimTypes.NameIdentifier, "test-author-id")
        ], "mock"));

        return new BlogController(context, cache, dispatcher.Object)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = user }
            }
        };
    }

    [Theory]
    [InlineData("https://www.visarebr.com.br/artigos/meu-artigo/", "meu-artigo")]
    [InlineData("/artigos/meu-artigo", "meu-artigo")]
    [InlineData("/blog/meu-artigo/", "meu-artigo")]
    [InlineData("  Meu-Artigo  ", "meu-artigo")]
    public void NormalizeSlugInput_ShouldExtractCleanSlug(string input, string expected)
    {
        Assert.Equal(expected, RedirectsController.NormalizeSlugInput(input));
    }

    [Fact]
    public async Task RedirectsController_ShouldCreateListAndDeleteRedirects()
    {
        var redirectService = new SlugRedirectService(
            Mock.Of<IServiceScopeFactory>(),
            NullLogger<SlugRedirectService>.Instance);
        using var cache = new MemoryCache(new MemoryCacheOptions());
        cache.Set("sitemap_xml", "<urlset/>");

        var controller = new RedirectsController(redirectService, cache);

        var badResult = await controller.Create(new RedirectsController.CreateRedirectDto
        {
            OldSlug = "mesmo-slug",
            NewSlug = "/artigos/mesmo-slug"
        });
        Assert.IsType<BadRequestObjectResult>(badResult);

        var okResult = await controller.Create(new RedirectsController.CreateRedirectDto
        {
            OldSlug = "/artigos/antigo-teste",
            NewSlug = "https://www.visarebr.com.br/artigos/novo-teste"
        });
        Assert.IsType<OkObjectResult>(okResult);
        Assert.False(cache.TryGetValue("sitemap_xml", out _));
        Assert.True(redirectService.TryGetTargetSlug("antigo-teste", out string target));
        Assert.Equal("novo-teste", target);

        var deleteResult = await controller.Delete("antigo-teste");
        Assert.IsType<NoContentResult>(deleteResult);
        Assert.False(redirectService.TryGetTargetSlug("antigo-teste", out _));
    }

    [Fact]
    public async Task DraftArticle_ShouldStayHiddenPubliclyAndVisibleInAdminPreview()
    {
        using var context = CreateContext();
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var dispatcher = new Mock<IArticleEventDispatcher>();
        var controller = CreateBlogController(context, cache, dispatcher);

        var createDto = new BlogController.ArticleCreateDto
        {
            Title = "Artigo em Rascunho",
            Summary = "Resumo rascunho",
            IsPublished = false,
            ContentBlocks = [new TextBlock { Content = "<p>Conteúdo privado</p>", Order = 0 }]
        };

        var createResult = await controller.CreateArticle(createDto);
        var created = Assert.IsType<CreatedAtActionResult>(createResult.Result);
        var createdArticle = Assert.IsType<Article>(created.Value);

        Assert.False(createdArticle.IsPublished);
        dispatcher.Verify(d => d.DispatchAsync(It.IsAny<ArticlePublishedOrUpdatedEvent>()), Times.Never);

        // Public endpoints must hide draft
        var publicListRes = await controller.GetArticles();
        var publicListOk = Assert.IsType<OkObjectResult>(publicListRes.Result);
        var publicArticles = Assert.IsAssignableFrom<IEnumerable<Article>>(publicListOk.Value);
        Assert.Empty(publicArticles);

        var publicBySlug = await controller.GetArticleBySlug(createdArticle.Slug);
        Assert.IsType<NotFoundResult>(publicBySlug.Result);

        // Admin preview must return draft
        var previewRes = await controller.GetAdminPreviewBySlug(createdArticle.Slug);
        var previewOk = Assert.IsType<OkObjectResult>(previewRes.Result);
        var previewArticle = Assert.IsType<Article>(previewOk.Value);
        Assert.Equal("Artigo em Rascunho", previewArticle.Title);
    }

    [Fact]
    public async Task SavingDraftOnPublishedArticle_ShouldNotAlterLiveVersionUntilPublished()
    {
        using var context = CreateContext();
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var dispatcher = new Mock<IArticleEventDispatcher>();
        var controller = CreateBlogController(context, cache, dispatcher);

        var liveArticle = new Article
        {
            Id = 77,
            Title = "Versão No Ar",
            Slug = "versao-no-ar",
            Summary = "Resumo no ar",
            IsPublished = true,
            AuthorId = "test-author-id",
            ContentBlocks = [new TextBlock { ArticleId = 77, Content = "<p>Texto ao vivo</p>", Order = 0 }]
        };
        context.Articles.Add(liveArticle);
        await context.SaveChangesAsync();
        context.ChangeTracker.Clear();

        // Save pending draft changes without publishing
        var draftDto = new BlogController.ArticleCreateDto
        {
            Title = "Versão Editada em Rascunho",
            Summary = "Resumo editado",
            IsPublished = false,
            ContentBlocks = [new TextBlock { Content = "<p>Texto novo ainda em rascunho</p>", Order = 0 }]
        };

        var draftSaveResult = await controller.UpdateArticle(77, draftDto);
        Assert.IsType<NoContentResult>(draftSaveResult);
        dispatcher.Verify(d => d.DispatchAsync(It.IsAny<ArticlePublishedOrUpdatedEvent>()), Times.Never);

        // Public article must still be the live version
        var publicRes = await controller.GetArticleBySlug("versao-no-ar");
        var publicOk = Assert.IsType<OkObjectResult>(publicRes.Result);
        var publicArt = Assert.IsType<Article>(publicOk.Value);
        Assert.Equal("Versão No Ar", publicArt.Title);

        // Preview must overlay the pending draft
        var previewRes = await controller.GetAdminPreviewBySlug("versao-no-ar");
        var previewOk = Assert.IsType<OkObjectResult>(previewRes.Result);
        var previewArt = Assert.IsType<Article>(previewOk.Value);
        Assert.Equal("Versão Editada em Rascunho", previewArt.Title);

        // Now publish the changes
        draftDto.IsPublished = true;
        var publishResult = await controller.UpdateArticle(77, draftDto);
        Assert.IsType<NoContentResult>(publishResult);
        dispatcher.Verify(d => d.DispatchAsync(It.IsAny<ArticlePublishedOrUpdatedEvent>()), Times.Once);

        var dbArticle = await context.Articles.AsNoTracking().FirstAsync(a => a.Id == 77);
        Assert.Equal("Versão Editada em Rascunho", dbArticle.Title);
        Assert.Null(dbArticle.DraftJson);
    }
}
