using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using Microsoft.Extensions.Configuration;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using VisareBR.Core.Entities;

namespace VisareBR.Core.Data;

public class ApplicationDbContext : IdentityDbContext<ApplicationUser>
{
    private readonly IConfiguration _configuration;

    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options, IConfiguration configuration)
        : base(options)
    {
        _configuration = configuration;
    }

    public DbSet<Article> Articles { get; set; }
    public DbSet<ArticleBlock> ArticleBlocks { get; set; }
    public DbSet<Evaluation> Evaluations { get; set; }
    public DbSet<SiteSettings> Settings { get; set; }
    public DbSet<Ds160Submission> Ds160Submissions { get; set; }
    public DbSet<Plan> Plans { get; set; }
    public DbSet<PlanBenefit> PlanBenefits { get; set; }
    public DbSet<PlanPricingTier> PlanPricingTiers { get; set; }
    public DbSet<StandaloneService> StandaloneServices { get; set; }
    public DbSet<CarouselItem> CarouselItems { get; set; }
    public DbSet<FaqItem> Faqs { get; set; }
    public DbSet<ProfileEvaluationLead> ProfileEvaluationLeads { get; set; }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        // Custom configurations if needed
        builder.Entity<Article>()
            .HasOne(p => p.Author)
            .WithMany()
            .HasForeignKey(p => p.AuthorId);

        builder.Entity<Article>()
            .HasIndex(a => a.Slug)
            .IsUnique();

        builder.Entity<Article>()
            .Property(a => a.IsPublished)
            .HasDefaultValue(true);

        var stringListConverter = new ValueConverter<List<string>, string>(
            v => JsonSerializer.Serialize(v, (JsonSerializerOptions)null!),
            v => JsonSerializer.Deserialize<List<string>>(v, (JsonSerializerOptions)null!) ?? new List<string>()
        );

        var intListConverter = new ValueConverter<List<int>, string>(
            v => JsonSerializer.Serialize(v, (JsonSerializerOptions)null!),
            v => JsonSerializer.Deserialize<List<int>>(v, (JsonSerializerOptions)null!) ?? new List<int>()
        );

        builder.Entity<Article>()
            .Property(a => a.Tags)
            .HasConversion(stringListConverter);

        builder.Entity<ArticleBlock>()
            .HasDiscriminator<string>("BlockType")
            .HasValue<TextBlock>("text")
            .HasValue<ImageBlock>("image")
            .HasValue<VideoBlock>("video")
            .HasValue<ButtonBlock>("button")
            .HasValue<RecommendationBlock>("recommendation");

        builder.Entity<RecommendationBlock>()
            .Property(b => b.RecommendedArticleIds)
            .HasConversion(intListConverter);

        builder.Entity<ArticleBlock>()
            .HasOne(b => b.Article)
            .WithMany(a => a.ContentBlocks)
            .HasForeignKey(b => b.ArticleId)
            .OnDelete(DeleteBehavior.Cascade);
            
        builder.Entity<Evaluation>()
            .Property(e => e.Rating)
            .IsRequired();

        // Security: Configure AES Encryption for the PassportNumber column
        // The key is now securely loaded from Render Environment Variables
        var encryptionKey = _configuration["EncryptionKey"] ?? "VisareBR_Super_Secret_Key_2026!!"; // Fallback for local dev

        var passportEncryptor = new ValueConverter<string, string>(
            v => Encrypt(v, encryptionKey),
            v => Decrypt(v, encryptionKey)
        );

        builder.Entity<Ds160Submission>()
            .Property(e => e.PassportNumber)
            .HasConversion(passportEncryptor);

        // Store the deeply nested form data natively as JSONB in PostgreSQL
        builder.Entity<Ds160Submission>()
            .Property(e => e.JsonData)
            .HasColumnType("jsonb");

        // Plan Pricing precision configuration
        builder.Entity<PlanPricingTier>()
            .Property(t => t.TotalPrice)
            .HasPrecision(18, 2);
            
        builder.Entity<StandaloneService>()
            .Property(s => s.Price)
            .HasPrecision(18, 2);

        // Seed Data: Plans
        builder.Entity<Plan>().HasData(
            new Plan { Id = 1, Name = "Padrão", ProcessingTime = "4 dias úteis", IsActive = true },
            new Plan { Id = 2, Name = "Intermediário", ProcessingTime = "2 dias úteis", IsActive = true },
            new Plan { Id = 3, Name = "Premium", ProcessingTime = "24 horas", IsActive = true },
            new Plan { Id = 4, Name = "VIP", ProcessingTime = "24 horas", IsActive = true }
        );

        // Seed Data: Plan Benefits
        builder.Entity<PlanBenefit>().HasData(
            // Padrão
            new PlanBenefit { Id = 1, PlanId = 1, Description = "Avaliação de perfil", IsIncluded = true },
            new PlanBenefit { Id = 2, PlanId = 1, Description = "Preenchimento do DS-160", IsIncluded = true },
            new PlanBenefit { Id = 3, PlanId = 1, Description = "Criação de conta no consulado", IsIncluded = true },
            new PlanBenefit { Id = 4, PlanId = 1, Description = "Defesa em caso de negativa", IsIncluded = false },
            new PlanBenefit { Id = 5, PlanId = 1, Description = "Atendimento exclusivo", IsIncluded = false },
            // Intermediário
            new PlanBenefit { Id = 6, PlanId = 2, Description = "Avaliação de perfil", IsIncluded = true },
            new PlanBenefit { Id = 7, PlanId = 2, Description = "Preenchimento do DS-160", IsIncluded = true },
            new PlanBenefit { Id = 8, PlanId = 2, Description = "Criação de conta no consulado", IsIncluded = true },
            new PlanBenefit { Id = 9, PlanId = 2, Description = "Defesa em caso de negativa", IsIncluded = true },
            new PlanBenefit { Id = 10, PlanId = 2, Description = "Atendimento exclusivo", IsIncluded = false },
            // Premium
            new PlanBenefit { Id = 11, PlanId = 3, Description = "Tudo do Intermediário", IsIncluded = true },
            new PlanBenefit { Id = 12, PlanId = 3, Description = "Atendimento exclusivo", IsIncluded = true },
            new PlanBenefit { Id = 13, PlanId = 3, Description = "Isenção de taxa na 1ª renovação", IsIncluded = true },
            new PlanBenefit { Id = 14, PlanId = 3, Description = "Representação e eTA Canadá", IsIncluded = false },
            // VIP
            new PlanBenefit { Id = 15, PlanId = 4, Description = "Tudo do Premium", IsIncluded = true },
            new PlanBenefit { Id = 16, PlanId = 4, Description = "Representação em processos", IsIncluded = true },
            new PlanBenefit { Id = 17, PlanId = 4, Description = "eTA Canadá grátis", IsIncluded = true },
            new PlanBenefit { Id = 18, PlanId = 4, Description = "Isenção em 2 renovações", IsIncluded = true }
        );

        // Seed Data: Plan Pricing Tiers (1 to 2 applicants initially)
        builder.Entity<PlanPricingTier>().HasData(
            new PlanPricingTier { Id = 1, PlanId = 1, ApplicantCount = 1, TotalPrice = 549.00m },
            new PlanPricingTier { Id = 2, PlanId = 1, ApplicantCount = 2, TotalPrice = 999.00m },
            new PlanPricingTier { Id = 3, PlanId = 2, ApplicantCount = 1, TotalPrice = 749.00m },
            new PlanPricingTier { Id = 4, PlanId = 2, ApplicantCount = 2, TotalPrice = 1399.00m },
            new PlanPricingTier { Id = 5, PlanId = 3, ApplicantCount = 1, TotalPrice = 949.00m },
            new PlanPricingTier { Id = 6, PlanId = 3, ApplicantCount = 2, TotalPrice = 1799.00m },
            new PlanPricingTier { Id = 7, PlanId = 4, ApplicantCount = 1, TotalPrice = 1299.00m },
            new PlanPricingTier { Id = 8, PlanId = 4, ApplicantCount = 2, TotalPrice = 2399.00m }
        );

        // Seed Data: Standalone Services
        // Usando Guids fixos para garantir que as migrações sejam aplicadas de forma consistente
        builder.Entity<StandaloneService>().HasData(
            new StandaloneService { Id = Guid.Parse("11111111-1111-1111-1111-111111111111"), Name = "Serviço de Passaporte", Price = 250.00m, IsActive = true },
            new StandaloneService { Id = Guid.Parse("22222222-2222-2222-2222-222222222222"), Name = "Emissão do eTA (eletrônico canadense)", Price = 250.00m, IsActive = true },
            new StandaloneService { Id = Guid.Parse("33333333-3333-3333-3333-333333333333"), Name = "Emissão do ESTA (eletrônico americano)", Price = 250.00m, IsActive = true },
            new StandaloneService { Id = Guid.Parse("44444444-4444-4444-4444-444444444444"), Name = "Serviço de Entrega Premium (renovação sem entrevista)", Price = 250.00m, IsActive = true },
            new StandaloneService { Id = Guid.Parse("55555555-5555-5555-5555-555555555555"), Name = "Visto Canadá Turismo", Price = 490.00m, IsActive = true },
            new StandaloneService { Id = Guid.Parse("66666666-6666-6666-6666-666666666666"), Name = "Reversão de Negativa", Price = 500.00m, IsActive = true },
            new StandaloneService { Id = Guid.Parse("77777777-7777-7777-7777-777777777777"), Name = "Somente Agendamento", Price = 250.00m, IsActive = true },
            new StandaloneService { Id = Guid.Parse("88888888-8888-8888-8888-888888888888"), Name = "Antecipação de Entrevista", Price = 150.00m, IsActive = true },
            new StandaloneService { Id = Guid.Parse("99999999-9999-9999-9999-999999999999"), Name = "Simulação de Entrevista", Price = 500.00m, IsActive = true },
            new StandaloneService { Id = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"), Name = "Revisão do DS-160", Price = 350.00m, IsActive = true }
        );

        // Seed Data: FAQs
        builder.Entity<FaqItem>().HasData(
            new FaqItem
            {
                Id = 1,
                Question = "O que é o visto americano e quem precisa dele?",
                Answer = "O visto americano é um documento que permite a entrada nos Estados Unidos para diversos fins, como turismo, negócios, estudo ou trabalho. Brasileiros precisam de visto para entrar nos EUA. A VisareBR auxilia em todo o processo de solicitação.",
                DisplayOrder = 1,
                IsActive = true,
                Category = "Geral"
            },
            new FaqItem
            {
                Id = 2,
                Question = "Quanto tempo demora para conseguir o visto americano?",
                Answer = "O tempo varia conforme a demanda do consulado. Após o pagamento das taxas e preenchimento do DS-160, é possível agendar a entrevista. A disponibilidade de datas varia entre consulados. Após a entrevista, se aprovado, o passaporte com o visto geralmente é devolvido em até 10 dias úteis.",
                DisplayOrder = 2,
                IsActive = true,
                Category = "Geral"
            },
            new FaqItem
            {
                Id = 3,
                Question = "Qual a diferença entre visto de turismo e visto de negócios?",
                Answer = "O visto B1/B2 é o mais comum e serve tanto para turismo quanto para negócios. O B1 (negócios) é para reuniões, conferências e consultas. O B2 (turismo) é para férias, visitar amigos/família e tratamento médico. Geralmente, ambos vêm juntos no mesmo visto.",
                DisplayOrder = 3,
                IsActive = true,
                Category = "Processo"
            },
            new FaqItem
            {
                Id = 4,
                Question = "É possível adiantar as datas da entrevista?",
                Answer = "Sim, a VisareBR conta com serviços de antecipação de datas para os próximos 60 dias. Temos um monitoramento de datas constante em que conseguimos pegar datas que liberam por diversos motivos como cancelamento de agendamento, reagendamento ou novos lotes de datas disponibilizados pelo Consulado.",
                DisplayOrder = 4,
                IsActive = true,
                Category = "Agendamento"
            },
            new FaqItem
            {
                Id = 5,
                Question = "Quais documentos preciso para solicitar o visto americano?",
                Answer = "Você precisará de: passaporte válido, formulário DS-160 preenchido, comprovante de pagamento das taxas (MRV), foto recente no padrão americano, e documentos que comprovem vínculos com o Brasil (emprego, propriedades, vínculos familiares) e capacidade financeira para a viagem.",
                DisplayOrder = 5,
                IsActive = true,
                Category = "Documentos"
            },
            new FaqItem
            {
                Id = 6,
                Question = "O que é o formulário DS-160?",
                Answer = "O DS-160 é o formulário de solicitação de visto não-imigrante. Deve ser preenchido online em inglês no site do Departamento de Estado dos EUA. Ele contém informações pessoais, sobre a viagem, educação, trabalho e segurança. É importante preencher com atenção e veracidade. A VisareBR auxilia no preenchimento correto.",
                DisplayOrder = 6,
                IsActive = true,
                Category = "Documentos"
            },
            new FaqItem
            {
                Id = 7,
                Question = "Como funciona a entrevista no consulado?",
                Answer = "A entrevista é presencial no consulado americano. Você apresentará seus documentos ao oficial consular, que fará perguntas sobre sua viagem, vínculos com o Brasil e situação financeira. É importante ser honesto e objetivo nas respostas. A VisareBR prepara você com orientações específicas sobre a entrevista.",
                DisplayOrder = 7,
                IsActive = true,
                Category = "Entrevista"
            },
            new FaqItem
            {
                Id = 8,
                Question = "Quais são os principais motivos de negativa de visto?",
                Answer = "Os principais motivos incluem: falta de comprovação de vínculos com o Brasil, suspeita de intenção de imigração, informações inconsistentes ou falsas no formulário ou entrevista, falta de recursos financeiros comprovados, e histórico de violação de leis de imigração. A preparação adequada reduz muito o risco de negativa.",
                DisplayOrder = 8,
                IsActive = true,
                Category = "Entrevista"
            },
            new FaqItem
            {
                Id = 9,
                Question = "Preciso de assessoria para tirar o visto americano?",
                Answer = "Não é obrigatório, mas uma assessoria especializada como a VisareBR aumenta significativamente suas chances de aprovação. Auxiliamos no preenchimento correto do DS-160, análise de documentos, preparação para a entrevista e acompanhamento de todo o processo, evitando erros que podem causar negativas.",
                DisplayOrder = 9,
                IsActive = true,
                Category = "Geral"
            },
            new FaqItem
            {
                Id = 10,
                Question = "É possível renovar o visto americano sem entrevista?",
                Answer = "Sim, em alguns casos é possível renovar através do programa de Renovação sem Entrevista. Alguns dos requisitos são ter o visto anterior ainda válido ou vencido há menos de 48 meses, mesma categoria de visto, e nunca ter tido problemas de imigração nos EUA. A VisareBR verifica sua elegibilidade.",
                DisplayOrder = 10,
                IsActive = true,
                Category = "Processo"
            }
        );
    }

    private static string Encrypt(string clearText, string key)
    {
        if (string.IsNullOrEmpty(clearText)) return clearText;
        using Aes aes = Aes.Create();
        aes.Key = Encoding.UTF8.GetBytes(key.PadRight(32).Substring(0, 32));
        aes.IV = new byte[16]; // Fixed IV for simplicity. Use random IV + cipher in production.
        var encryptor = aes.CreateEncryptor(aes.Key, aes.IV);
        using MemoryStream ms = new MemoryStream();
        using CryptoStream cs = new CryptoStream(ms, encryptor, CryptoStreamMode.Write);
        using (StreamWriter sw = new StreamWriter(cs)) { sw.Write(clearText); }
        return Convert.ToBase64String(ms.ToArray());
    }

    private static string Decrypt(string cipherText, string key)
    {
        if (string.IsNullOrEmpty(cipherText)) return cipherText;
        using Aes aes = Aes.Create();
        aes.Key = Encoding.UTF8.GetBytes(key.PadRight(32).Substring(0, 32));
        aes.IV = new byte[16];
        var decryptor = aes.CreateDecryptor(aes.Key, aes.IV);
        using MemoryStream ms = new MemoryStream(Convert.FromBase64String(cipherText));
        using CryptoStream cs = new CryptoStream(ms, decryptor, CryptoStreamMode.Read);
        using StreamReader sr = new StreamReader(cs);
        return sr.ReadToEnd();
    }
}
