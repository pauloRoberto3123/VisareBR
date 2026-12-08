import { useState, useEffect, useRef } from 'react';
import api, {
  getAdminArticles,
  getAdminArticleById,
  getRedirects,
  createRedirect,
  deleteRedirect,
  getAdminProfileEvaluationLeads,
  deleteAdminProfileEvaluationLead
} from '../api/blogService';
import type { Article, ArticleBlock, Evaluation, Ds160Submission, FaqItem, SlugRedirectEntry, ProfileEvaluationLead } from '../api/blogService';
import { clearAuthSession, getRememberMe } from '../api/authService';
import type { Plan } from './PricingSection';
import { Plus, Trash2, CheckCircle, XCircle, DollarSign, LogOut, BarChart3, FileText, MessageSquare, TrendingUp, Edit, Upload, ChevronDown, ChevronUp, AlertCircle, Eye, ExternalLink, Save } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ReactQuill, { Quill } from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import {
  getAllCarouselItems,
  createCarouselItem,
  updateCarouselItem,
  deleteCarouselItem,
  toggleCarouselItem,
  reorderCarouselItems
} from '../api/carouselService';
import type { CarouselItem } from '../api/carouselService';
import Ds160Visualizer from '../components/Ds160Visualizer';
import { compressImageFile, compressBase64Image } from '../utils/imageCompressor';

const YoutubeIcon = ({ size = 20, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25a29 29 0 0 0-.46-5.33z" />
    <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" fill="currentColor" />
  </svg>
);

const Delta = Quill.import('delta') as any;
const ColorStyle = Quill.import('attributors/style/color') as any;
const BackgroundStyle = Quill.import('attributors/style/background') as any;
Quill.register(ColorStyle, true);
Quill.register(BackgroundStyle, true);

interface StandaloneService {
  id: string;
  name: string;
  price: number;
  isActive: boolean;
  description: string;
  features: string;
  iconName: string;
  order?: number;
  whatsappCustomMessage?: string;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'overview' | 'blog' | 'redirects' | 'profile-leads' | 'evaluations' | 'settings' | 'ds160' | 'pricing' | 'metrics' | 'menu-vistos' | 'carousel' | 'faq'>('overview');
  const [posts, setPosts] = useState<Article[]>([]);
  const [profileLeads, setProfileLeads] = useState<ProfileEvaluationLead[]>([]);
  const [redirectsList, setRedirectsList] = useState<SlugRedirectEntry[]>([]);
  const [newRedirectOld, setNewRedirectOld] = useState('');
  const [newRedirectNew, setNewRedirectNew] = useState('');
  const [evals, setEvals] = useState<Evaluation[]>([]);
  const [ds160Forms, setDs160Forms] = useState<Ds160Submission[]>([]);
  const [selectedDs160, setSelectedDs160] = useState<Ds160Submission | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [standaloneServices, setStandaloneServices] = useState<StandaloneService[]>([]);
  const [editingStandaloneService, setEditingStandaloneService] = useState<StandaloneService | null>(null);
  const [plansSectionOpen, setPlansSectionOpen] = useState(true);
  const [standaloneSectionOpen, setStandaloneSectionOpen] = useState(true);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [editingFaq, setEditingFaq] = useState<FaqItem | null>(null);
  const [vistosSubTab, setVistosSubTab] = useState<'american' | 'others'>('american');

  const [optimizingState, setOptimizingState] = useState({
    isOptimizing: false,
    currentTask: '',
    progress: 0,
    detail: '',
    resultMessage: ''
  });

  const runDatabaseOptimization = async () => {
    setOptimizingState({
      isOptimizing: true,
      currentTask: 'Iniciando varredura...',
      progress: 5,
      detail: 'Conectando ao banco de dados...',
      resultMessage: ''
    });

    let optimizedCount = 0;
    let bytesSaved = 0;

    try {
      // 1. Process Carousel Items
      setOptimizingState(p => ({ ...p, currentTask: 'Carrossel de Slides', progress: 10, detail: 'Buscando slides do carrossel...' }));
      const carouselRes = await getAllCarouselItems();
      const slides = carouselRes.data;
      
      for (let i = 0; i < slides.length; i++) {
        const slide = slides[i];
        if (slide.imageUrl && slide.imageUrl.startsWith('data:image')) {
          setOptimizingState(p => ({ ...p, detail: `Otimizando slide ${i + 1}/${slides.length}...` }));
          const originalLen = slide.imageUrl.length;
          const compressed = await compressBase64Image(slide.imageUrl, 1920, 0.75);
          if (compressed.length < originalLen) {
            await updateCarouselItem(slide.id, {
              ...slide,
              imageUrl: compressed
            });
            optimizedCount++;
            bytesSaved += (originalLen - compressed.length);
          }
        }
      }

      // 2. Process Standalone Services Custom Icons
      setOptimizingState(p => ({ ...p, currentTask: 'Serviços Avulsos', progress: 30, detail: 'Buscando ícones de serviços...' }));
      const servicesRes = await api.get<StandaloneService[]>('/services/standalone');
      const sServices = servicesRes.data;

      for (let i = 0; i < sServices.length; i++) {
        const svc = sServices[i];
        if (svc.iconName && svc.iconName.startsWith('data:image')) {
          setOptimizingState(p => ({ ...p, detail: `Otimizando ícone de ${svc.name}...` }));
          const originalLen = svc.iconName.length;
          const compressed = await compressBase64Image(svc.iconName, 400, 0.75);
          if (compressed.length < originalLen) {
            await api.put(`/services/standalone/${svc.id}`, {
              ...svc,
              iconName: compressed
            });
            optimizedCount++;
            bytesSaved += (originalLen - compressed.length);
          }
        }
      }

      // 3. Process Articles (Capa and Content Blocks)
      setOptimizingState(p => ({ ...p, currentTask: 'Artigos do Blog', progress: 50, detail: 'Buscando artigos do blog...' }));
      const articlesRes = await api.get<Article[]>('/blog');
      const articles = articlesRes.data;

      for (let i = 0; i < articles.length; i++) {
        const article = articles[i];
        let hasChanges = false;
        let updatedArticle = { ...article };

        setOptimizingState(p => ({ ...p, detail: `Otimizando artigo "${article.title.substring(0, 20)}..."` }));

        // Check featured Cover image
        if (article.featuredImageUrl && article.featuredImageUrl.startsWith('data:image')) {
          const originalLen = article.featuredImageUrl.length;
          const compressed = await compressBase64Image(article.featuredImageUrl, 1200, 0.75);
          if (compressed.length < originalLen) {
            updatedArticle.featuredImageUrl = compressed;
            hasChanges = true;
            optimizedCount++;
            bytesSaved += (originalLen - compressed.length);
          }
        }

        // Check blocks
        if (article.contentBlocks && article.contentBlocks.length > 0) {
          const updatedBlocks = [...article.contentBlocks];
          for (let bIdx = 0; bIdx < updatedBlocks.length; bIdx++) {
            const block = updatedBlocks[bIdx];
            if (block.type === 'image' && block.imageUrl && block.imageUrl.startsWith('data:image')) {
              const originalLen = block.imageUrl.length;
              const compressed = await compressBase64Image(block.imageUrl, 1000, 0.75);
              if (compressed.length < originalLen) {
                updatedBlocks[bIdx] = { ...block, imageUrl: compressed };
                hasChanges = true;
                optimizedCount++;
                bytesSaved += (originalLen - compressed.length);
              }
            }
          }
          if (hasChanges) {
            updatedArticle.contentBlocks = updatedBlocks;
          }
        }

        if (hasChanges) {
          await api.put(`/blog/${article.id}`, updatedArticle);
        }
      }

      // 4. Process DS-160 passportPhotoBase64 Submissions
      setOptimizingState(p => ({ ...p, currentTask: 'Formulários DS-160', progress: 80, detail: 'Buscando cópias de passaportes...' }));
      const dsRes = await api.get<Ds160Submission[]>('/ds160/admin');
      const dsSubmissions = dsRes.data;

      for (let i = 0; i < dsSubmissions.length; i++) {
        const sub = dsSubmissions[i];
        if (sub.jsonData) {
          try {
            const parsedJson = JSON.parse(sub.jsonData);
            const passportPhoto = parsedJson?.step3?.passportPhotoBase64;
            
            if (passportPhoto && passportPhoto.startsWith('data:image')) {
              setOptimizingState(p => ({ ...p, detail: `Otimizando passaporte de ${sub.applicantName}...` }));
              const originalLen = passportPhoto.length;
              const compressed = await compressBase64Image(passportPhoto, 1600, 0.70);
              
              if (compressed.length < originalLen) {
                parsedJson.step3.passportPhotoBase64 = compressed;
                const updatedSubmission = {
                  ...sub,
                  jsonData: JSON.stringify(parsedJson)
                };
                
                await api.put(`/ds160/${sub.id}`, updatedSubmission);
                optimizedCount++;
                bytesSaved += (originalLen - compressed.length);
              }
            }
          } catch (e) {
            console.error("Erro ao otimizar JSON do DS-160:", e);
          }
        }
      }

      // Done
      const mbSaved = (bytesSaved / (1024 * 1024)).toFixed(2);
      setOptimizingState({
        isOptimizing: false,
        currentTask: '',
        progress: 100,
        detail: '',
        resultMessage: `Sucesso! Otimização concluída. Foram otimizadas ${optimizedCount} imagens retroativas, resultando em uma economia estimada de ${mbSaved} MB no banco de dados e mitigação imediata de tráfego!`
      });
      alert(`Otimização concluída com sucesso! Economia de ${mbSaved} MB no banco de dados.`);
      fetchData();
    } catch (err) {
      console.error(err);
      setOptimizingState(p => ({
        ...p,
        isOptimizing: false,
        resultMessage: 'Erro durante o processo de otimização automática. Verifique logs do console.'
      }));
      alert("Erro ao realizar otimização do banco de dados.");
    }
  };

  // Carousel Form State
  const [carouselItems, setCarouselItems] = useState<CarouselItem[]>([]);
  const [newSlide, setNewSlide] = useState({
    imageUrl: '',
    title: '',
    subtitle: '',
    linkUrl: '',
    isActive: true
  });
  const [editingSlideId, setEditingSlideId] = useState<number | null>(null);

  const handleSaveSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlide.imageUrl) {
      alert("Por favor, selecione ou faça upload de uma imagem.");
      return;
    }

    try {
      if (editingSlideId !== null) {
        await updateCarouselItem(editingSlideId, {
          imageUrl: newSlide.imageUrl,
          title: newSlide.title,
          subtitle: newSlide.subtitle,
          linkUrl: newSlide.linkUrl,
          isActive: newSlide.isActive,
          order: carouselItems.find(x => x.id === editingSlideId)?.order || 0
        });
        alert("Slide atualizado com sucesso!");
      } else {
        await createCarouselItem({
          imageUrl: newSlide.imageUrl,
          title: newSlide.title,
          subtitle: newSlide.subtitle,
          linkUrl: newSlide.linkUrl,
          isActive: newSlide.isActive,
          order: carouselItems.length
        });
        alert("Slide criado com sucesso!");
      }

      setNewSlide({
        imageUrl: '',
        title: '',
        subtitle: '',
        linkUrl: '',
        isActive: true
      });
      setEditingSlideId(null);

      const res = await getAllCarouselItems();
      setCarouselItems(res.data);
    } catch (err) {
      alert("Erro ao salvar o slide.");
    }
  };

  const handleEditSlide = (slide: CarouselItem) => {
    setNewSlide({
      imageUrl: slide.imageUrl,
      title: slide.title || '',
      subtitle: slide.subtitle || '',
      linkUrl: slide.linkUrl || '',
      isActive: slide.isActive
    });
    setEditingSlideId(slide.id);
  };

  const handleDeleteSlide = async (id: number) => {
    if (confirm("Deseja realmente excluir este slide?")) {
      try {
        await deleteCarouselItem(id);
        const res = await getAllCarouselItems();
        setCarouselItems(res.data);
      } catch (err) {
        alert("Erro ao excluir slide.");
      }
    }
  };

  const handleToggleSlide = async (id: number, currentStatus: boolean) => {
    try {
      await toggleCarouselItem(id, !currentStatus);
      setCarouselItems(prev => prev.map(item => item.id === id ? { ...item, isActive: !currentStatus } : item));
    } catch (err) {
      alert("Erro ao alterar status do slide.");
    }
  };

  const handleMoveSlide = async (index: number, direction: 'up' | 'down') => {
    const items = [...carouselItems];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const temp = items[index];
    items[index] = items[targetIndex];
    items[targetIndex] = temp;

    try {
      const ids = items.map(item => item.id);
      await reorderCarouselItems(ids);
      setCarouselItems(items.map((item, idx) => ({ ...item, order: idx })));
    } catch (err) {
      alert("Erro ao reordenar slides.");
    }
  };

  const handleSlideImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const compressed = await compressImageFile(file, 1920, 0.75);
      setNewSlide(prev => ({ ...prev, imageUrl: compressed }));
    } catch (err) {
      alert("Erro ao processar imagem do slide.");
    }
  };

  // Blog Form State
  const [newPost, setNewPost] = useState({
    title: '',
    summary: '',
    readTimeMinutes: 3,
    featuredImageUrl: '',
    metaTitle: '',
    metaDescription: '',
    tags: '',
    contentBlocks: [] as ArticleBlock[],
    authorName: '',
    showInVisaDropdown: false,
    showInOthersDropdown: false
  });
  const [editorMode, setEditorMode] = useState<'list' | 'create' | 'edit'>('list');
  const [editingPostId, setEditingPostId] = useState<number | null>(null);
  const [editingPostSlug, setEditingPostSlug] = useState<string | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<string>('');
  const [isSavingPost, setIsSavingPost] = useState<boolean>(false);
  const [isDraggingBlogImage, setIsDraggingBlogImage] = useState(false);

  const addBlock = (type: 'text' | 'image' | 'video' | 'button' | 'recommendation') => {
    const newBlock: ArticleBlock = {
      type,
      order: newPost.contentBlocks.length,
      content: type === 'text' ? '' : undefined,
      imageUrl: type === 'image' ? '' : undefined,
      altText: type === 'image' ? '' : undefined,
      sourceUrl: type === 'video' ? '' : undefined,
      label: type === 'button' ? '' : undefined,
      targetUrl: type === 'button' ? '' : undefined,
      hexColorCode: type === 'button' ? '#0A3161' : undefined,
      recommendedArticleIds: type === 'recommendation' ? [] : undefined
    };
    setNewPost({
      ...newPost,
      contentBlocks: [...newPost.contentBlocks, newBlock]
    });
  };

  const removeBlock = (index: number) => {
    const updatedBlocks = newPost.contentBlocks.filter((_, idx) => idx !== index);
    setNewPost({
      ...newPost,
      contentBlocks: updatedBlocks.map((b, idx) => ({ ...b, order: idx }))
    });
  };

  const moveBlock = (index: number, direction: 'up' | 'down') => {
    const blocks = [...newPost.contentBlocks];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= blocks.length) return;

    const temp = blocks[index];
    blocks[index] = blocks[targetIndex];
    blocks[targetIndex] = temp;

    setNewPost({
      ...newPost,
      contentBlocks: blocks.map((b, idx) => ({ ...b, order: idx }))
    });
  };

  const updateBlock = (index: number, updatedBlock: ArticleBlock) => {
    const updatedBlocks = [...newPost.contentBlocks];
    updatedBlocks[index] = updatedBlock;
    setNewPost({
      ...newPost,
      contentBlocks: updatedBlocks
    });
  };

  // Video Embed State
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [videoEmbedUrl, setVideoEmbedUrl] = useState('');
  const [videoCaption, setVideoCaption] = useState('');
  const [videoPreviewId, setVideoPreviewId] = useState<string | null>(null);

  useEffect(() => {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = videoEmbedUrl.match(regExp);
    const id = (match && match[2].length === 11) ? match[2] : null;
    setVideoPreviewId(id);
  }, [videoEmbedUrl]);

  // Settings State
  const [settings, setSettings] = useState({
    whatsappNumber: '',
    whatsappDefaultMessage: '',
    cnpj: '',
    address: '',
    companyEmail: '',
    youtubeChannelId: '',
    googleAnalyticsId: '',
    customYoutubeVideos: '[]',
    metric1Value: '',
    metric1Label: '',
    metric2Value: '',
    metric2Label: '',
    metric3Value: '',
    metric3Label: ''
  });

  const [customVideos, setCustomVideos] = useState<{ id: string; title: string; videoUrl: string }[]>([]);

  useEffect(() => {
    if (settings.customYoutubeVideos) {
      try {
        setCustomVideos(JSON.parse(settings.customYoutubeVideos));
      } catch (e) {
        setCustomVideos([]);
      }
    } else {
      setCustomVideos([]);
    }
  }, [settings.customYoutubeVideos]);

  const updateCustomVideosState = (newVideos: typeof customVideos) => {
    setCustomVideos(newVideos);
    setSettings(prev => ({ ...prev, customYoutubeVideos: JSON.stringify(newVideos) }));
  };

  const quillModules = {
    history: {
      delay: 500,
      maxStack: 1000,
      userOnly: true
    },
    keyboard: {
      bindings: {
        customUndo: {
          key: 'Z',
          shortKey: true,
          handler: function (this: any) {
            this.quill.history.undo();
          }
        },
        customRedo: {
          key: 'Y',
          shortKey: true,
          handler: function (this: any) {
            this.quill.history.redo();
          }
        },
        customRedoShift: {
          key: 'Z',
          shortKey: true,
          shiftKey: true,
          handler: function (this: any) {
            this.quill.history.redo();
          }
        }
      }
    },
    toolbar: {
      container: [
        [{ 'header': [1, 2, 3, 4, 5, 6, false] }, { 'font': [] }],
        [{ 'size': ['small', false, 'large', 'huge'] }],
        ['bold', 'italic', 'underline', 'strike', 'blockquote'],
        [{ 'list': 'ordered' }, { 'list': 'bullet' }, { 'indent': '-1' }, { 'indent': '+1' }],
        [{ 'color': [] }, { 'background': [] }],
        [{ 'align': [] }],
        ['link', 'image', 'video'],
        ['clean']
      ],
      handlers: {
        video: function () {
          const quill = (this as any).quill;
          (window as any).currentQuillInstance = quill;
          setIsVideoModalOpen(true);
        }
      }
    },
    clipboard: {
      matchVisual: false,
      matchers: [
        ['B', (node: any, delta: any) => {
          if (node.style && node.style.fontWeight === 'normal') {
            return delta;
          }
          return delta.compose(new Delta().retain(delta.length(), { bold: true }));
        }],
        ['SPAN', (node: any, delta: any) => {
          const styles = node.style;
          if (!styles) return delta;

          const attributes: Record<string, any> = {};

          if (styles.fontWeight === '700' || styles.fontWeight === 'bold') {
            attributes.bold = true;
          }
          if (styles.fontStyle === 'italic') {
            attributes.italic = true;
          }
          if (styles.textDecoration && styles.textDecoration.includes('underline')) {
            attributes.underline = true;
          }
          if (styles.textDecoration && styles.textDecoration.includes('line-through')) {
            attributes.strike = true;
          }
          if (styles.color) {
            attributes.color = styles.color;
          }
          if (styles.backgroundColor) {
            attributes.background = styles.backgroundColor;
          }

          if (Object.keys(attributes).length > 0) {
            return delta.compose(new Delta().retain(delta.length(), attributes));
          }
          return delta;
        }]
      ]
    }
  };

  useEffect(() => {
    fetchData();
    fetchSettings();
  }, [activeTab]);

  const handleManualLogout = () => {
    clearAuthSession();
    navigate('/login');
  };

  // Inactivity Logout Timer (15 minutos) — desativado quando "Manter conectado por 30 dias" estiver ativo
  useEffect(() => {
    if (getRememberMe()) {
      return;
    }
    let timeoutId: ReturnType<typeof setTimeout>;

    const resetTimer = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        alert('Sua sessão expirou por inatividade.');
        handleManualLogout();
      }, 900000);
    };

    resetTimer();
    const events = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'];
    events.forEach(e => window.addEventListener(e, resetTimer));

    return () => {
      clearTimeout(timeoutId);
      events.forEach(e => window.removeEventListener(e, resetTimer));
    };
  }, [navigate]);

  const fetchData = async () => {
    try {
      if (activeTab === 'overview') {
        const [postsRes, evalsRes, ds160Res] = await Promise.all([
          getAdminArticles(),
          api.get('/evaluations/admin'),
          api.get('/ds160/admin')
        ]);
        setPosts(Array.isArray(postsRes?.data) ? postsRes.data : []);
        setEvals(Array.isArray(evalsRes?.data) ? evalsRes.data : []);
        setDs160Forms(Array.isArray(ds160Res?.data) ? ds160Res.data : []);
      } else if (activeTab === 'blog' || activeTab === 'menu-vistos') {
        const res = await getAdminArticles();
        setPosts(Array.isArray(res?.data) ? res.data : []);
      } else if (activeTab === 'redirects') {
        const res = await getRedirects();
        setRedirectsList(Array.isArray(res?.data) ? res.data : []);
      } else if (activeTab === 'profile-leads') {
        const res = await getAdminProfileEvaluationLeads();
        setProfileLeads(Array.isArray(res?.data) ? res.data : []);
      } else if (activeTab === 'evaluations') {
        const res = await api.get('/evaluations/admin');
        setEvals(Array.isArray(res?.data) ? res.data : []);
      } else if (activeTab === 'ds160') {
        const res = await api.get('/ds160/admin');
        setDs160Forms(Array.isArray(res?.data) ? res.data : []);
      } else if (activeTab === 'pricing') {
        const [plansRes, servicesRes] = await Promise.all([
          api.get('/pricing'),
          api.get('/services/standalone')
        ]);
        setPlans(Array.isArray(plansRes?.data) ? plansRes.data : []);
        setStandaloneServices(Array.isArray(servicesRes?.data) ? servicesRes.data : []);
      } else if (activeTab === 'carousel') {
        const res = await getAllCarouselItems();
        setCarouselItems(Array.isArray(res?.data) ? res.data : []);
      } else if (activeTab === 'faq') {
        const res = await api.get('/faqs/admin-all');
        setFaqs(Array.isArray(res?.data) ? res.data : []);
      }
    } catch (err) {
      console.error("Fetch error:", err);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await api.get('/settings');
      setSettings(res.data);
    } catch (err) {
      console.error("Error fetching settings:", err);
    }
  };

  const saveArticle = async (publish: boolean, isAutoSave = false) => {
    if (isSavingPost) return;

    if (isAutoSave) {
      if (!newPost.title.trim() || newPost.contentBlocks.length === 0) return;
    } else {
      if (!newPost.title.trim()) {
        alert('Informe o título do artigo.');
        return;
      }
      if (newPost.contentBlocks.length === 0) {
        alert('O artigo precisa ter pelo menos um bloco de conteúdo.');
        return;
      }
      for (const block of newPost.contentBlocks) {
        if (block.type === 'image' && !block.altText) {
          alert('Todos os blocos de imagem precisam de um texto alternativo (alt text) para acessibilidade.');
          return;
        }
      }
    }

    setIsSavingPost(true);
    try {
      const tagsArray = newPost.tags
        ? newPost.tags.split(',').map(t => t.trim()).filter(Boolean).slice(0, 3)
        : [];

      const payload = {
        title: newPost.title,
        summary: newPost.summary,
        readTimeMinutes: Number(newPost.readTimeMinutes) || 3,
        featuredImageUrl: newPost.featuredImageUrl,
        metaTitle: newPost.metaTitle || newPost.title,
        metaDescription: newPost.metaDescription || newPost.summary,
        tags: tagsArray,
        contentBlocks: newPost.contentBlocks,
        authorName: newPost.authorName,
        showInVisaDropdown: newPost.showInVisaDropdown,
        showInOthersDropdown: newPost.showInOthersDropdown,
        isPublished: publish
      };

      if (editorMode === 'edit' && editingPostId !== null) {
        await api.put(`/blog/${editingPostId}`, payload);
      } else {
        const res = await api.post<Article>('/blog', payload);
        if (!publish && res?.data?.id) {
          setEditingPostId(res.data.id);
          setEditingPostSlug(res.data.slug);
          setEditorMode('edit');
        }
      }

      const nowTime = new Date().toLocaleTimeString('pt-BR');
      if (isAutoSave) {
        setAutoSaveStatus(`Rascunho salvo automaticamente às ${nowTime}`);
        fetchData();
        return;
      }

      if (!publish) {
        setAutoSaveStatus(`Rascunho salvo às ${nowTime}`);
        alert('Rascunho salvo com sucesso!');
        fetchData();
        return;
      }

      alert(editorMode === 'edit' ? 'Artigo publicado/atualizado com sucesso!' : 'Artigo publicado com sucesso!');
      setNewPost({
        title: '',
        summary: '',
        readTimeMinutes: 3,
        featuredImageUrl: '',
        metaTitle: '',
        metaDescription: '',
        tags: '',
        contentBlocks: [],
        authorName: '',
        showInVisaDropdown: false,
        showInOthersDropdown: false
      });
      setEditingPostId(null);
      setEditingPostSlug(null);
      setAutoSaveStatus('');
      setEditorMode('list');
      fetchData();
    } catch {
      if (!isAutoSave) {
        alert('Erro ao salvar o artigo.');
      }
    } finally {
      setIsSavingPost(false);
    }
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveArticle(true, false);
  };

  const saveArticleRef = useRef(saveArticle);
  saveArticleRef.current = saveArticle;

  // Auto-save draft every 60 seconds while editing/creating an article
  useEffect(() => {
    if (activeTab !== 'blog' || (editorMode !== 'create' && editorMode !== 'edit')) {
      return;
    }
    const intervalId = setInterval(() => {
      saveArticleRef.current(false, true);
    }, 60000);
    return () => clearInterval(intervalId);
  }, [activeTab, editorMode]);

  const handleEditClick = async (post: Article) => {
    let sourcePost = post;
    try {
      const res = await getAdminArticleById(post.id);
      if (res?.data) {
        sourcePost = res.data;
      }
    } catch {
      // Fallback to list item if detail fetch fails
    }

    setNewPost({
      title: sourcePost.title,
      summary: sourcePost.summary,
      readTimeMinutes: sourcePost.readTimeMinutes || 3,
      featuredImageUrl: sourcePost.featuredImageUrl || '',
      metaTitle: sourcePost.metaTitle || '',
      metaDescription: sourcePost.metaDescription || '',
      tags: Array.isArray(sourcePost.tags) ? sourcePost.tags.join(', ') : (sourcePost.tags || ''),
      contentBlocks: sourcePost.contentBlocks || [],
      authorName: sourcePost.authorName || '',
      showInVisaDropdown: sourcePost.showInVisaDropdown || false,
      showInOthersDropdown: sourcePost.showInOthersDropdown || false
    });
    setEditingPostId(sourcePost.id);
    setEditingPostSlug(sourcePost.slug);
    setAutoSaveStatus(sourcePost.hasPendingDraft && sourcePost.draftUpdatedAt
      ? `Rascunho pendente carregado (${new Date(sourcePost.draftUpdatedAt).toLocaleString('pt-BR')})`
      : '');
    setEditorMode('edit');
  };

  const handleNewPostClick = () => {
    setNewPost({
      title: '',
      summary: '',
      readTimeMinutes: 3,
      featuredImageUrl: '',
      metaTitle: '',
      metaDescription: '',
      tags: '',
      contentBlocks: [],
      authorName: '',
      showInVisaDropdown: false,
      showInOthersDropdown: false
    });
    setEditingPostId(null);
    setEditingPostSlug(null);
    setAutoSaveStatus('');
    setEditorMode('create');
  };

  const processFile = async (file: File) => {
    try {
      const compressed = await compressImageFile(file, 1200, 0.75);
      setNewPost({ ...newPost, featuredImageUrl: compressed });
    } catch (err) {
      alert("Erro ao processar imagem de capa.");
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleBlogImageDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingBlogImage(true);
  };

  const handleBlogImageDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingBlogImage(false);
  };

  const handleBlogImageDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingBlogImage(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      if (file.type.startsWith('image/')) {
        processFile(file);
      } else {
        alert('Por favor, selecione apenas arquivos de imagem.');
      }
    }
  };

  const handleDeletePost = async (id: number) => {
    if (confirm('Deseja excluir este post?')) {
      await api.delete(`/blog/${id}`);
      if (editingPostId === id) {
        setEditorMode('list');
        setEditingPostId(null);
        setNewPost({
          title: '',
          summary: '',
          readTimeMinutes: 3,
          featuredImageUrl: '',
          metaTitle: '',
          metaDescription: '',
          tags: '',
          contentBlocks: [],
          authorName: '',
          showInVisaDropdown: false,
          showInOthersDropdown: false
        });
      }
      fetchData();
    }
  };

  const handleApproveEval = async (id: number, approve: boolean) => {
    await api.put(`/evaluations/${id}/approve?approve=${approve}`);
    fetchData();
  };

  const handleUpdateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/settings', settings);
      alert('Configurações atualizadas!');
    } catch (err) {
      alert('Erro ao atualizar configurações.');
    }
  };

  const handleUpdatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;

    try {
      await api.put(`/pricing/${selectedPlan.id}`, selectedPlan);
      alert('Valores do plano atualizados com sucesso!');
      setSelectedPlan(null);
      fetchData();
    } catch (err) {
      alert('Erro ao atualizar plano.');
    }
  };

  const handleTierChange = (applicantCount: number, price: string) => {
    if (!selectedPlan) return;
    const updatedTiers = [...selectedPlan.pricingTiers];
    const tierIndex = updatedTiers.findIndex(t => t.applicantCount === applicantCount);

    if (price === '') {
      if (tierIndex >= 0) updatedTiers.splice(tierIndex, 1);
    } else {
      const numPrice = parseFloat(price.replace(',', '.')) || 0;
      if (tierIndex >= 0) updatedTiers[tierIndex].totalPrice = numPrice;
      else updatedTiers.push({ id: 0, applicantCount: applicantCount, totalPrice: numPrice });
    }

    setSelectedPlan({ ...selectedPlan, pricingTiers: updatedTiers });
  };

  const handleSaveStandaloneService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStandaloneService) return;

    const serviceToSave = {
      ...editingStandaloneService,
      price: Number(editingStandaloneService.price) || 0
    };

    try {
      if (serviceToSave.id !== '00000000-0000-0000-0000-000000000000') {
        await api.put(`/services/standalone/${serviceToSave.id}`, serviceToSave);
      } else {
        const { id, ...newService } = serviceToSave;
        await api.post('/services/standalone', newService);
      }
      alert('Serviço salvo com sucesso!');
      setEditingStandaloneService(null);
      fetchData();
    } catch (err) {
      alert('Erro ao salvar serviço.');
      console.error(err);
    }
  };

  const handleDeleteStandaloneService = async (id: string) => {
    if (confirm('Tem certeza que deseja excluir este serviço avulso?')) {
      try {
        await api.delete(`/services/standalone/${id}`);
        alert('Serviço excluído com sucesso!');
        fetchData();
      } catch (err) {
        alert('Erro ao excluir serviço.');
      }
    }
  };

  const handleMoveService = async (index: number, direction: 'up' | 'down') => {
    const items = [...standaloneServices];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const temp = items[index];
    items[index] = items[targetIndex];
    items[targetIndex] = temp;

    try {
      const ids = items.map(item => item.id);
      await api.post('/services/standalone/reorder', ids);
      setStandaloneServices(items.map((item, idx) => ({ ...item, order: idx })));
    } catch (err) {
      alert("Erro ao reordenar serviços.");
    }
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFaq) return;

    try {
      if (editingFaq.id !== 0) {
        await api.put(`/faqs/${editingFaq.id}`, editingFaq);
      } else {
        await api.post('/faqs', editingFaq);
      }
      alert('Dúvida salva com sucesso!');
      setEditingFaq(null);
      fetchData();
    } catch (err) {
      alert('Erro ao salvar dúvida.');
      console.error(err);
    }
  };

  const handleDeleteFaq = async (id: number) => {
    if (confirm('Tem certeza que deseja excluir esta dúvida?')) {
      try {
        await api.delete(`/faqs/${id}`);
        alert('Dúvida excluída com sucesso!');
        fetchData();
      } catch (err) {
        alert('Erro ao excluir dúvida.');
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 bg-secondary min-h-[80vh]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4 print:hidden">
        <h1 className="text-3xl font-bold text-primary">Painel de Controle</h1>
        <button
          onClick={handleManualLogout}
          className="flex items-center gap-2 bg-red-50 text-red-600 px-5 py-2.5 rounded-xl font-bold hover:bg-red-100 transition-colors border border-red-200"
        >
          <LogOut size={20} /> Sair do Sistema
        </button>
      </div>

      <div className="flex gap-4 mb-10 border-b border-light-gray overflow-x-auto whitespace-nowrap pb-2 -mx-4 px-4 print:hidden">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'overview' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Visão Geral
        </button>
        <button
          onClick={() => setActiveTab('blog')}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'blog' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Gerenciar Artigos
        </button>
        <button
          onClick={() => setActiveTab('redirects')}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'redirects' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Redirecionamentos 301
        </button>
        <button
          onClick={() => setActiveTab('profile-leads')}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'profile-leads' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Leads (Avaliação)
        </button>
        <button
          onClick={() => setActiveTab('carousel')}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'carousel' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Banner Carrossel
        </button>
        <button
          onClick={() => setActiveTab('menu-vistos')}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'menu-vistos' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Vistos no Menu
        </button>
        <button
          onClick={() => setActiveTab('evaluations')}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'evaluations' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Aprovar Avaliações
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'settings' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Configurações do Site
        </button>
        <button
          onClick={() => { setActiveTab('metrics'); }}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'metrics' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Métricas da Home
        </button>
        <button
          onClick={() => { setActiveTab('ds160'); setSelectedDs160(null); }}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'ds160' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Formulários DS-160
        </button>
        <button
          onClick={() => { setActiveTab('pricing'); setSelectedPlan(null); setEditingStandaloneService(null); }}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'pricing' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Serviços e Preços
        </button>
        <button
          onClick={() => { setActiveTab('faq'); setEditingFaq(null); }}
          className={`pb-4 px-4 font-bold transition-colors ${activeTab === 'faq' ? 'border-b-4 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'}`}
        >
          Dúvidas Frequentes
        </button>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-8 animate-fade-in">
          <h2 className="text-2xl font-bold text-primary">Dashboard de Desempenho</h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div
              onClick={() => { setActiveTab('ds160'); setSelectedDs160(null); }}
              className="bg-secondary p-6 rounded-2xl border border-light-gray shadow-sm flex items-center gap-4 cursor-pointer hover:shadow-md hover:border-accent-gold/30 hover:scale-[1.01] transition-all duration-300"
            >
              <div className="p-4 bg-accent-gold/[0.2] text-accent-gold rounded-xl">
                <FileText size={32} />
              </div>
              <div>
                <p className="text-dark-gray text-sm font-bold uppercase tracking-wider">DS-160 Recebidos</p>
                <p className="text-3xl font-black text-primary">{ds160Forms.length}</p>
              </div>
            </div>

            <div
              onClick={() => setActiveTab('evaluations')}
              className="bg-secondary p-6 rounded-2xl border border-light-gray shadow-sm flex items-center gap-4 cursor-pointer hover:shadow-md hover:border-accent-gold/30 hover:scale-[1.01] transition-all duration-300"
            >
              <div className="p-4 bg-accent-red/[0.1] text-accent-red rounded-xl">
                <MessageSquare size={32} />
              </div>
              <div>
                <p className="text-dark-gray text-sm font-bold uppercase tracking-wider">Depoimentos Pendentes</p>
                <p className="text-3xl font-black text-primary">{evals.filter(e => !e.isApproved).length}</p>
              </div>
            </div>

            <div
              onClick={() => setActiveTab('blog')}
              className="bg-secondary p-6 rounded-2xl border border-light-gray shadow-sm flex items-center gap-4 cursor-pointer hover:shadow-md hover:border-accent-gold/30 hover:scale-[1.01] transition-all duration-300"
            >
              <div className="p-4 bg-green-500/10 text-green-500 rounded-xl">
                <TrendingUp size={32} />
              </div>
              <div>
                <p className="text-dark-gray text-sm font-bold uppercase tracking-wider">Artigos Publicados</p>
                <p className="text-3xl font-black text-primary">{posts.length}</p>
              </div>
            </div>
          </div>

          <div className="bg-secondary p-8 rounded-2xl border border-light-gray shadow-sm">
            <h3 className="text-lg font-bold text-primary flex items-center gap-2 mb-6">
              <BarChart3 size={20} className="text-accent-gold" />
              Submissões de Visto (Últimos 7 dias)
            </h3>

            <div className="h-64 flex items-end justify-between gap-2 sm:gap-4 mt-8 relative">
              {/* Linhas de fundo do gráfico */}
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-10">
                <div className="border-b border-dark-gray w-full h-0"></div>
                <div className="border-b border-dark-gray w-full h-0"></div>
                <div className="border-b border-dark-gray w-full h-0"></div>
                <div className="border-b border-dark-gray w-full h-0"></div>
              </div>

              {(() => {
                // Construindo o eixo X para os últimos 7 dias dinamicamente
                const last7Days = [...Array(7)].map((_, i) => {
                  const d = new Date();
                  d.setDate(d.getDate() - (6 - i));
                  return d.toISOString().split('T')[0];
                });

                const chartData = last7Days.map(date => {
                  const count = ds160Forms.filter(f => new Date(f.createdAt).toISOString().split('T')[0] === date).length;
                  const dateObj = new Date(date + 'T12:00:00Z');
                  return {
                    date: dateObj.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
                    count
                  };
                });

                const maxCount = Math.max(...chartData.map(d => d.count), 5); // Teto mínimo visual de 5

                return chartData.map((d, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-2 z-10 h-full justify-end group">
                    <div className="text-xs font-bold text-dark-gray opacity-0 group-hover:opacity-100 transition-opacity">
                      {d.count}
                    </div>
                    <div
                      className="w-full bg-accent-gold rounded-t-md transition-all duration-1000 ease-out hover:bg-opacity-80"
                      style={{ height: `${(d.count / maxCount) * 100}%`, minHeight: d.count > 0 ? '8px' : '2px' }}
                    ></div>
                    <span className="text-xs font-medium text-dark-gray">{d.date}</span>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'blog' && editorMode === 'list' && (
        <div className="space-y-6 animate-fade-in">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-primary">Gerenciar Artigos</h2>
            <button
              onClick={handleNewPostClick}
              className="flex items-center gap-2 bg-primary text-secondary px-5 py-2.5 rounded-xl font-bold hover:bg-opacity-95 transition-all shadow-md cursor-pointer"
            >
              <Plus size={20} /> Novo Artigo
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6">
            {posts.length === 0 ? (
              <div className="bg-secondary p-12 text-center rounded-2xl border border-light-gray shadow-sm text-dark-gray">
                Nenhum artigo publicado ainda. Clique em "Novo Artigo" para começar.
              </div>
            ) : (
              posts.map(post => (
                <div key={post.id} className="bg-secondary border border-light-gray rounded-2xl overflow-hidden shadow-sm flex flex-col md:flex-row hover:shadow-md transition-shadow">
                  {post.featuredImageUrl ? (
                    <img
                      src={post.featuredImageUrl}
                      alt={post.title}
                      className="w-full md:w-56 h-40 md:h-auto object-cover"
                    />
                  ) : (
                    <div className="w-full md:w-56 h-40 md:h-auto bg-light-gray flex items-center justify-center text-dark-gray/30 border-r border-light-gray min-h-[160px]">
                      <FileText size={48} />
                    </div>
                  )}
                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        {post.isPublished === false ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                            Rascunho
                          </span>
                        ) : post.hasPendingDraft ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-300">
                            Publicado + Rascunho pendente
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            Publicado
                          </span>
                        )}
                        <span className="text-xs text-dark-gray/60 font-semibold uppercase tracking-wider">
                          {new Date(post.createdAt).toLocaleDateString('pt-BR')}
                        </span>
                        {(post.authorName || post.author) && (
                          <>
                            <span className="text-dark-gray/30">•</span>
                            <span className="text-xs text-dark-gray/60 font-semibold">
                              Por {post.authorName || post.author?.fullName}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-xl font-bold text-primary mb-2">{post.title}</h3>
                      <p className="text-dark-gray text-sm line-clamp-2">{post.summary}</p>
                    </div>
                    <div className="flex flex-wrap gap-3 mt-6 pt-4 border-t border-light-gray justify-end">
                      <a
                        href={`/artigos/${post.slug}?preview=true`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-amber-700 hover:bg-amber-50 px-4 py-2 rounded-xl font-bold transition-colors text-sm"
                      >
                        <Eye size={16} /> Pré-visualizar
                      </a>
                      <button
                        onClick={() => handleEditClick(post)}
                        className="flex items-center gap-1.5 text-primary hover:bg-primary/5 px-4 py-2 rounded-xl font-bold transition-colors text-sm cursor-pointer"
                      >
                        <Edit size={16} /> Editar
                      </button>
                      <button
                        onClick={() => handleDeletePost(post.id)}
                        className="flex items-center gap-1.5 text-red-600 hover:bg-red-50 px-4 py-2 rounded-xl font-bold transition-colors text-sm cursor-pointer"
                      >
                        <Trash2 size={16} /> Excluir
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'blog' && (editorMode === 'create' || editorMode === 'edit') && (
        <div className="space-y-6 animate-fade-in">
          {/* Header Bar */}
          <div className="flex flex-wrap justify-between items-center gap-3 border-b border-light-gray pb-4">
            <button
              onClick={() => { setEditorMode('list'); setEditingPostId(null); setEditingPostSlug(null); setAutoSaveStatus(''); }}
              className="text-primary font-bold hover:underline flex items-center gap-2 text-sm cursor-pointer"
            >
              ← Voltar para lista
            </button>
            <div className="text-center">
              <h2 className="text-xl font-extrabold text-primary">
                {editorMode === 'edit' ? 'Editar Artigo' : 'Novo Artigo'}
              </h2>
              {autoSaveStatus && (
                <p className="text-xs text-dark-gray/70 font-medium mt-0.5">{autoSaveStatus}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2.5">
              {editingPostSlug && (
                <a
                  href={`/artigos/${editingPostSlug}?preview=true`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-amber-50 text-amber-800 border border-amber-300 px-4 py-2.5 rounded-xl font-bold hover:bg-amber-100 transition-colors text-sm flex items-center gap-1.5"
                >
                  <Eye size={16} /> Pré-visualizar
                </a>
              )}
              <button
                type="button"
                onClick={() => { setEditorMode('list'); setEditingPostId(null); setEditingPostSlug(null); setAutoSaveStatus(''); }}
                className="bg-light-gray text-dark-gray border border-dark-gray/20 px-4 py-2.5 rounded-xl font-bold hover:bg-gray-100 transition-colors text-sm cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSavingPost}
                onClick={() => saveArticle(false, false)}
                className="bg-secondary text-primary border border-primary/30 px-4 py-2.5 rounded-xl font-bold hover:bg-primary/5 transition-colors text-sm cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save size={16} /> Salvar rascunho
              </button>
              <button
                onClick={handleSavePost}
                disabled={isSavingPost}
                className="bg-accent-red text-secondary px-6 py-2.5 rounded-xl font-bold hover:bg-opacity-90 transition-colors text-sm shadow-md cursor-pointer disabled:opacity-50"
              >
                {editorMode === 'edit' ? 'Publicar Alterações' : 'Publicar Artigo'}
              </button>
            </div>
          </div>

          {/* Desktop/Workspace Canvas background for the sheet paper */}
          <div className="bg-slate-50 border border-gray-200/60 rounded-3xl p-4 md:p-8 lg:p-12 min-h-[90vh]">
            {/* Sheet of Paper */}
            <div className="max-w-4xl mx-auto bg-white shadow-xl rounded-sm border border-gray-200/50 min-h-[297mm] flex flex-col p-8 md:p-16 relative">
              <form onSubmit={handleSavePost} className="space-y-6 flex-1 flex flex-col">
                {/* Image Cover URL & Preview */}
                <div className="space-y-3 text-left">
                  <label className="block text-sm font-bold text-primary">Imagem de Capa do Artigo</label>
                  {newPost.featuredImageUrl ? (
                    <div className="relative w-full h-64 bg-slate-100 rounded-2xl overflow-hidden group shadow-inner">
                      <img
                        src={newPost.featuredImageUrl}
                        alt="Capa do artigo"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4">
                        <button
                          type="button"
                          onClick={() => setNewPost({ ...newPost, featuredImageUrl: '' })}
                          className="bg-red-600 text-white font-bold px-4 py-2 rounded-lg text-xs hover:bg-red-700 transition cursor-pointer"
                        >
                          Remover Imagem
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label
                      onDragOver={handleBlogImageDragOver}
                      onDragLeave={handleBlogImageDragLeave}
                      onDrop={handleBlogImageDrop}
                      className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-center text-dark-gray transition-all cursor-pointer ${isDraggingBlogImage
                        ? 'border-accent-gold bg-accent-gold/5'
                        : 'border-gray-200 bg-slate-50 hover:border-accent-gold/50'
                        }`}
                    >
                      <Upload size={36} className={`mb-2 transition-colors ${isDraggingBlogImage ? 'text-accent-gold' : 'text-gray-400'}`} />
                      <p className="text-sm font-bold text-gray-500">
                        {isDraggingBlogImage ? 'Solte a imagem aqui' : 'Arraste ou clique para selecionar uma imagem'}
                      </p>
                      <p className="text-xs text-gray-400 mt-1">PNG, JPG, JPEG até 2MB</p>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImageUpload}
                      />
                    </label>
                  )}

                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      placeholder="URL da Imagem de Capa (ex: https://exemplo.com/capa.jpg)"
                      className="flex-1 p-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent-gold focus:outline-none text-primary disabled:bg-gray-50 disabled:text-gray-400"
                      value={newPost.featuredImageUrl.startsWith('data:image') ? 'Imagem carregada localmente (Base64)' : newPost.featuredImageUrl}
                      onChange={e => setNewPost({ ...newPost, featuredImageUrl: e.target.value })}
                      disabled={newPost.featuredImageUrl.startsWith('data:image')}
                    />
                    <label className="bg-primary text-secondary px-5 py-2.5 rounded-xl font-bold hover:bg-opacity-95 transition-all text-sm cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shadow-sm">
                      <Upload size={16} /> Selecionar Arquivo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImageUpload}
                      />
                    </label>
                  </div>
                </div>

                {/* Article Title */}
                <div className="border-b border-gray-100 focus-within:border-accent-gold/40 pb-2 transition-colors space-y-1">
                  <input
                    type="text"
                    placeholder="Título do Artigo..."
                    className="w-full text-3xl md:text-4xl font-extrabold text-primary placeholder:text-gray-200 focus:outline-none bg-transparent"
                    value={newPost.title}
                    onChange={e => setNewPost({ ...newPost, title: e.target.value })}
                    required
                  />
                  <div className="text-right text-xs text-dark-gray/40">
                    {newPost.title.length} caracteres
                  </div>
                </div>

                {/* Article Summary */}
                <div className="border-b border-gray-100 focus-within:border-accent-gold/40 pb-2 transition-colors space-y-1">
                  <textarea
                    placeholder="Resumo ou descrição curta (aparece nos cards da listagem)..."
                    rows={2}
                    className="w-full text-base text-dark-gray/80 placeholder:text-gray-300 focus:outline-none bg-transparent resize-none italic"
                    value={newPost.summary}
                    onChange={e => setNewPost({ ...newPost, summary: e.target.value })}
                    required
                  />
                  <div className="text-right text-xs text-dark-gray/40">
                    {newPost.summary.length} caracteres (Ideal: 150-160)
                  </div>
                </div>

                {/* Read Time Input */}
                <div className="border-b border-gray-100 focus-within:border-accent-gold/40 pb-2 transition-colors space-y-1 text-left">
                  <label className="block text-xs font-bold text-gray-500">Tempo de Leitura Estimado (Minutos)</label>
                  <input
                    type="number"
                    placeholder="Tempo estimado em minutos..."
                    className="w-full text-base text-primary focus:outline-none bg-transparent font-medium"
                    value={newPost.readTimeMinutes}
                    onChange={e => setNewPost({ ...newPost, readTimeMinutes: parseInt(e.target.value) || 3 })}
                    min="1"
                  />
                </div>

                {/* Author/Editor Override */}
                <div className="border-b border-gray-100 focus-within:border-accent-gold/40 pb-2 transition-colors space-y-1">
                  <input
                    type="text"
                    placeholder="Nome do Autor / Editor (Ex: VisareBR)..."
                    className="w-full text-base text-primary placeholder:text-gray-300 focus:outline-none bg-transparent font-medium"
                    value={newPost.authorName}
                    onChange={e => setNewPost({ ...newPost, authorName: e.target.value })}
                  />
                  <div className="text-right text-xs text-dark-gray/40">
                    Opcional (deixe em branco para usar seu nome de usuário atual)
                  </div>
                </div>

                {/* Styles override for rich text */}
                <style>{`
                  .admin-editor {
                    margin-top: 0.5rem;
                  }
                  .admin-editor .quill {
                    display: flex;
                    flex-direction: column;
                  }
                  .admin-editor .ql-toolbar.ql-snow {
                    border: 1px solid #e2e8f0;
                    border-radius: 0.75rem;
                    background-color: #f8fafc;
                    padding: 0.5rem;
                  }
                  .admin-editor .ql-container.ql-snow {
                    border: 1px solid #e2e8f0;
                    border-radius: 0.75rem;
                    margin-top: 0.5rem;
                    min-height: 200px;
                  }
                  .admin-editor .ql-editor {
                    min-height: 200px;
                    font-family: Inter, system-ui, sans-serif;
                    font-size: 1rem;
                  }
                `}</style>

                {/* Dynamic Blocks Container */}
                <div className="space-y-6 text-left my-8">
                  <label className="block text-lg font-black text-primary border-b border-gray-100 pb-2">
                    Blocos de Conteúdo ({newPost.contentBlocks.length})
                  </label>

                  {newPost.contentBlocks.length === 0 ? (
                    <div className="border-2 border-dashed border-gray-200 rounded-2xl p-8 bg-slate-50 text-center text-dark-gray/60 italic">
                      Nenhum bloco de conteúdo adicionado ainda. Use os botões abaixo para montar seu artigo.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {newPost.contentBlocks.map((block, index) => (
                        <div key={index} className="bg-slate-50 border border-gray-200 rounded-2xl p-4 md:p-6 space-y-4 shadow-sm relative text-left">
                          <div className="flex justify-between items-center border-b border-gray-200 pb-2">
                            <span className="text-xs font-black uppercase text-accent-gold tracking-widest">
                              #{index + 1} - Bloco de {block.type === 'text' ? 'Texto' : block.type === 'image' ? 'Imagem' : block.type === 'video' ? 'Vídeo' : block.type === 'recommendation' ? 'Recomendados' : 'Botão CTA'}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => moveBlock(index, 'up')}
                                disabled={index === 0}
                                className="p-1 px-2.5 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-30 cursor-pointer text-sm font-bold"
                                title="Mover para cima"
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                onClick={() => moveBlock(index, 'down')}
                                disabled={index === newPost.contentBlocks.length - 1}
                                className="p-1 px-2.5 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-30 cursor-pointer text-sm font-bold"
                                title="Mover para baixo"
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                onClick={() => removeBlock(index)}
                                className="p-1 px-2.5 bg-red-50 text-red-600 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer text-sm font-bold"
                                title="Excluir bloco"
                              >
                                ×
                              </button>
                            </div>
                          </div>

                          {block.type === 'text' && (
                            <div className="admin-editor ql-snow">
                              <ReactQuill
                                theme="snow"
                                modules={quillModules}
                                value={block.content || ''}
                                onChange={(content: string) => updateBlock(index, { ...block, content })}
                                placeholder="Digite o conteúdo textual (rich text) do bloco..."
                              />
                            </div>
                          )}

                           {block.type === 'image' && (
                            <div className="space-y-3 text-left">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1">
                                  <label className="text-xs font-bold text-gray-500 block mb-1">Origem da Imagem (URL ou Arquivo Local)</label>
                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      value={(block.imageUrl || '').startsWith('data:image') ? 'Imagem carregada localmente (Base64)' : (block.imageUrl || '')}
                                      onChange={(e) => updateBlock(index, { ...block, imageUrl: e.target.value })}
                                      placeholder="https://exemplo.com/imagem.jpg"
                                      disabled={(block.imageUrl || '').startsWith('data:image')}
                                      className="flex-grow p-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent-gold focus:outline-none text-primary disabled:bg-gray-50 disabled:text-gray-400"
                                    />
                                    {(block.imageUrl || '').startsWith('data:image') ? (
                                      <button
                                        type="button"
                                        onClick={() => updateBlock(index, { ...block, imageUrl: '' })}
                                        className="bg-red-600 text-white px-3 py-2 rounded-xl font-bold hover:bg-red-700 transition-all text-xs cursor-pointer shadow-sm shrink-0"
                                      >
                                        Limpar
                                      </button>
                                    ) : (
                                      <label className="bg-primary text-secondary px-3 py-2 rounded-xl font-bold hover:bg-opacity-95 transition-all text-xs cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm shrink-0">
                                        <Upload size={14} /> Local
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="hidden"
                                          onChange={async (e) => {
                                            const file = e.target.files?.[0];
                                            if (file) {
                                              try {
                                                const compressed = await compressImageFile(file, 1000, 0.75);
                                                updateBlock(index, { ...block, imageUrl: compressed });
                                              } catch (err) {
                                                alert("Erro ao processar imagem do bloco.");
                                              }
                                            }
                                          }}
                                        />
                                      </label>
                                    )}
                                  </div>
                                </div>
                                <div className="space-y-1">
                                  <label className="text-xs font-bold text-gray-500 flex items-center gap-1">
                                    Texto Alternativo <span className="text-red-500">*</span> (Alt Text)
                                  </label>
                                  <input
                                    type="text"
                                    value={block.altText || ''}
                                    onChange={(e) => updateBlock(index, { ...block, altText: e.target.value })}
                                    placeholder="Alt text obrigatório para acessibilidade..."
                                    className="w-full p-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent-gold focus:outline-none text-primary"
                                    required
                                  />
                                </div>
                              </div>
                              {block.imageUrl && (
                                <div className="w-48 h-32 overflow-hidden rounded-xl border border-gray-200 shadow-sm mt-2">
                                  <img src={block.imageUrl} alt={block.altText} className="w-full h-full object-cover" />
                                </div>
                              )}
                            </div>
                          )}

                          {block.type === 'video' && (
                            <div className="space-y-2">
                              <label className="text-xs font-bold text-gray-500 block">URL de Origem do Vídeo</label>
                              <input
                                type="text"
                                value={block.sourceUrl || ''}
                                onChange={(e) => updateBlock(index, { ...block, sourceUrl: e.target.value })}
                                placeholder="Ex: https://www.youtube.com/watch?v=dQw4w9WgXcQ"
                                className="w-full p-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent-gold focus:outline-none text-primary"
                              />
                              <p className="text-xs text-dark-gray/50 italic">Insira links do YouTube, Instagram ou TikTok. O sistema converterá automaticamente para o player nativo.</p>
                            </div>
                          )}

                          {block.type === 'button' && (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                              <div className="space-y-1">
                                <label className="text-xs font-bold text-gray-500">Texto do Botão (Label)</label>
                                <input
                                  type="text"
                                  value={block.label || ''}
                                  onChange={(e) => updateBlock(index, { ...block, label: e.target.value })}
                                  placeholder="Ex: Contratar Assessoria"
                                  className="w-full p-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent-gold focus:outline-none text-primary"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-xs font-bold text-gray-500">URL de Destino</label>
                                <input
                                  type="text"
                                  value={block.targetUrl || ''}
                                  onChange={(e) => updateBlock(index, { ...block, targetUrl: e.target.value })}
                                  placeholder="Ex: /ds-160 ou https://..."
                                  className="w-full p-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent-gold focus:outline-none text-primary"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-xs font-bold text-gray-500">Cor de Fundo (Hex)</label>
                                <div className="flex gap-2">
                                  <input
                                    type="color"
                                    value={block.hexColorCode || '#0A3161'}
                                    onChange={(e) => updateBlock(index, { ...block, hexColorCode: e.target.value })}
                                    className="w-10 h-10 border border-gray-200 rounded-lg cursor-pointer"
                                  />
                                  <input
                                    type="text"
                                    value={block.hexColorCode || '#0A3161'}
                                    onChange={(e) => updateBlock(index, { ...block, hexColorCode: e.target.value })}
                                    placeholder="#0A3161"
                                    className="flex-1 p-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent-gold focus:outline-none text-primary"
                                  />
                                </div>
                              </div>
                            </div>
                          )}

                          {block.type === 'recommendation' && (
                            <div className="space-y-4">
                              <label className="block text-xs font-bold text-gray-500">Selecionar Artigos Recomendados (Máximo recomendado: 4)</label>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-60 overflow-y-auto p-3 bg-white border border-gray-200 rounded-xl">
                                {posts
                                  .filter(p => p.id !== editingPostId)
                                  .map(p => {
                                    const isSelected = block.recommendedArticleIds?.includes(p.id) || false;
                                    return (
                                      <label key={p.id} className={`flex items-center gap-3 p-3 border rounded-xl cursor-pointer transition ${isSelected
                                        ? 'border-accent-gold bg-accent-gold/5 font-semibold text-primary'
                                        : 'border-gray-200 hover:bg-slate-50 text-dark-gray'
                                        }`}>
                                        <input
                                          type="checkbox"
                                          checked={isSelected}
                                          onChange={(e) => {
                                            const currentIds = block.recommendedArticleIds || [];
                                            const newIds = e.target.checked
                                              ? [...currentIds, p.id]
                                              : currentIds.filter(id => id !== p.id);
                                            updateBlock(index, { ...block, recommendedArticleIds: newIds });
                                          }}
                                          className="w-4 h-4 rounded text-accent-gold focus:ring-accent-gold cursor-pointer"
                                        />
                                        <span className="text-sm truncate">{p.title}</span>
                                      </label>
                                    );
                                  })}
                              </div>
                              {(!block.recommendedArticleIds || block.recommendedArticleIds.length === 0) && (
                                <p className="text-xs text-red-500 font-semibold italic">Aviso: Nenhum artigo selecionado para recomendação.</p>
                              )}
                            </div>
                          )}

                        </div>
                      ))}
                    </div>
                  )}

                  {/* Block Add Buttons */}
                  <div className="flex flex-wrap gap-2 pt-2 justify-start">
                    <button
                      type="button"
                      onClick={() => addBlock('text')}
                      className="bg-white border border-primary/20 hover:bg-slate-50 text-primary px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                    >
                      + Bloco de Texto
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('image')}
                      className="bg-white border border-primary/20 hover:bg-slate-50 text-primary px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                    >
                      + Bloco de Imagem
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('video')}
                      className="bg-white border border-primary/20 hover:bg-slate-50 text-primary px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                    >
                      + Bloco de Vídeo
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('button')}
                      className="bg-white border border-primary/20 hover:bg-slate-50 text-primary px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                    >
                      + Bloco de Botão
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock('recommendation')}
                      className="bg-white border border-primary/20 hover:bg-slate-50 text-primary px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                    >
                      + Bloco de Recomendados
                    </button>
                  </div>
                </div>

                {/* Bloco de SEO e Otimização */}
                <div className="mt-16 pt-12 border-t border-gray-100 space-y-8 text-left">
                  <div className="flex items-center gap-2 border-b border-gray-100 pb-3 mb-6">
                    <span className="text-xl font-bold text-primary">Painel de Otimização de SEO</span>
                    <span className="bg-primary/5 text-primary text-xs font-bold px-2 py-0.5 rounded">Google & Social</span>
                  </div>

                  {/* Google Snippet Preview */}
                  <div className="bg-slate-50 border border-slate-200/60 rounded-2xl p-6 space-y-4">
                    <div className="flex items-center gap-2 text-xs font-bold text-dark-gray/60 uppercase tracking-wider">
                      <span className="text-emerald-600 font-extrabold">G</span> Exibição na Busca (Google Snippet)
                    </div>

                    <div className="bg-white p-5 rounded-xl border border-gray-200/50 shadow-sm space-y-1">
                      <div className="flex items-center gap-1.5 text-xs text-dark-gray/70">
                        <span className="bg-gray-100 p-0.5 rounded-full w-4 h-4 flex items-center justify-center text-[10px] font-bold">V</span>
                        <span>visarebr.com.br</span>
                        <span className="text-gray-400">›</span>
                        <span>blog</span>
                      </div>
                      <h4 className="text-[#1a0dab] text-xl font-sans hover:underline cursor-pointer leading-tight font-medium break-words">
                        {newPost.metaTitle || newPost.title || 'Título do seu artigo'}
                      </h4>
                      <p className="text-[#4d5156] text-[14px] leading-relaxed break-words font-sans">
                        {newPost.metaDescription || newPost.summary || 'Resumo do artigo para resultados de pesquisa...'}
                      </p>
                    </div>
                  </div>

                  {/* SEO Inputs Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Meta Title */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label className="block text-sm font-bold text-primary">Meta Title (SEO)</label>
                        <span className={`text-xs font-bold ${newPost.metaTitle.length >= 50 && newPost.metaTitle.length <= 60 ? 'text-green-600' : 'text-dark-gray/50'}`}>
                          {newPost.metaTitle.length} carac.
                        </span>
                      </div>
                      <input
                        type="text"
                        placeholder="Meta título para indexação (deixe vazio para usar o Título principal)..."
                        className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent-gold focus:outline-none text-primary"
                        value={newPost.metaTitle}
                        onChange={e => setNewPost({ ...newPost, metaTitle: e.target.value })}
                      />
                    </div>

                    {/* Meta Description */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label className="block text-sm font-bold text-primary">Meta Description (SEO)</label>
                        <span className={`text-xs font-bold ${newPost.metaDescription.length >= 120 && newPost.metaDescription.length <= 160 ? 'text-green-600' : 'text-dark-gray/50'}`}>
                          {newPost.metaDescription.length} carac.
                        </span>
                      </div>
                      <input
                        type="text"
                        placeholder="Descrição SEO (deixe vazio para usar o resumo principal)..."
                        className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent-gold focus:outline-none text-primary"
                        value={newPost.metaDescription}
                        onChange={e => setNewPost({ ...newPost, metaDescription: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Visibilidade no Menu Dropdown */}
                  <div className="pt-4 border-t border-gray-100 flex flex-col gap-3">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        id="showInVisaDropdown"
                        className="w-5 h-5 accent-accent-gold rounded cursor-pointer"
                        checked={newPost.showInVisaDropdown}
                        onChange={e => setNewPost({ ...newPost, showInVisaDropdown: e.target.checked })}
                      />
                      <label htmlFor="showInVisaDropdown" className="text-sm font-bold text-primary cursor-pointer select-none">
                        Mostrar este artigo no menu "Tipos de Vistos Americano" do cabeçalho
                      </label>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        id="showInOthersDropdown"
                        className="w-5 h-5 accent-accent-gold rounded cursor-pointer"
                        checked={newPost.showInOthersDropdown}
                        onChange={e => setNewPost({ ...newPost, showInOthersDropdown: e.target.checked })}
                      />
                      <label htmlFor="showInOthersDropdown" className="text-sm font-bold text-primary cursor-pointer select-none">
                        Mostrar este artigo no menu "Vistos de Outros Países" do cabeçalho
                      </label>
                    </div>
                  </div>

                  {/* Tags section (up to 3 tags) */}
                  <div className="space-y-4 pt-4 border-t border-gray-100">
                    <label className="block text-sm font-bold text-primary">Otimização de Tags (Max: 3)</label>
                    <p className="text-xs text-dark-gray/60 -mt-2">
                      Pressione Enter ou clique em "+" para adicionar tags relevantes. Limite de 3 tags.
                    </p>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        id="tag-input"
                        placeholder="Digite uma tag (ex: vistoamericano) e pressione Enter..."
                        className="flex-1 p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent-gold focus:outline-none text-primary"
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const input = e.currentTarget;
                            const tagValue = input.value.trim().toLowerCase().replace('#', '').replace(/\s+/g, '');
                            if (tagValue) {
                              const currentTagsList = newPost.tags ? newPost.tags.split(',').filter(Boolean) : [];
                              if (currentTagsList.length >= 3) {
                                alert('Você pode cadastrar no máximo 3 tags por artigo.');
                                return;
                              }
                              if (!currentTagsList.includes(tagValue)) {
                                const newTagsList = [...currentTagsList, tagValue];
                                setNewPost({ ...newPost, tags: newTagsList.join(',') });
                              }
                              input.value = '';
                            }
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const input = document.getElementById('tag-input') as HTMLInputElement;
                          const tagValue = input?.value.trim().toLowerCase().replace('#', '').replace(/\s+/g, '');
                          if (tagValue) {
                            const currentTagsList = newPost.tags ? newPost.tags.split(',').filter(Boolean) : [];
                            if (currentTagsList.length >= 3) {
                              alert('Você pode cadastrar no máximo 3 tags por artigo.');
                              return;
                            }
                            if (!currentTagsList.includes(tagValue)) {
                              const newTagsList = [...currentTagsList, tagValue];
                              setNewPost({ ...newPost, tags: newTagsList.join(',') });
                            }
                            input.value = '';
                          }
                        }}
                        className="bg-primary text-secondary px-5 rounded-xl font-bold hover:bg-opacity-95 transition-all text-sm flex items-center justify-center cursor-pointer"
                      >
                        + Adicionar
                      </button>
                    </div>

                    {/* Tag pills list */}
                    <div className="flex flex-wrap gap-2.5 pt-2">
                      {newPost.tags ? (
                        newPost.tags.split(',').filter(Boolean).map((tag, idx) => (
                          <span
                            key={idx}
                            className="px-3 py-1.5 rounded-full flex items-center gap-1.5 text-xs font-bold border bg-light-gray text-dark-gray border-gray-200"
                          >
                            #{tag}
                            <button
                              type="button"
                              onClick={() => {
                                const newTagsList = newPost.tags.split(',').filter(Boolean).filter((_, i) => i !== idx);
                                setNewPost({ ...newPost, tags: newTagsList.join(',') });
                              }}
                              className="text-dark-gray/50 hover:text-red-600 transition cursor-pointer font-bold ml-1 text-sm"
                            >
                              ×
                            </button>
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-dark-gray/40 italic">Nenhuma tag cadastrada para este artigo.</p>
                      )}
                    </div>
                  </div>

                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'evaluations' && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold mb-6 text-primary">Moderação de Depoimentos</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {evals.map(ev => (
              <div key={ev.id} className={`p-6 rounded-2xl border ${ev.isApproved ? 'border-accent-gold bg-accent-red/[0.1]' : 'border-dark-gray bg-light-gray'}`}>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-bold text-primary">{ev.userName}</h3>
                    <div className="flex gap-1 text-accent-gold mt-1">
                      {[...Array(ev.rating)].map((_, i) => <span key={i}>★</span>)}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApproveEval(ev.id, true)}
                      className={`p-2 rounded-lg transition-colors ${ev.isApproved ? 'text-secondary bg-accent-red' : 'text-dark-gray bg-light-gray hover:text-accent-gold hover:bg-light-gray'}`}
                    >
                      <CheckCircle size={20} />
                    </button>
                    <button
                      onClick={() => handleApproveEval(ev.id, false)}
                      className={`p-2 rounded-lg transition-colors ${!ev.isApproved ? 'text-red-500 bg-red-100' : 'text-dark-gray bg-light-gray hover:text-red-500 hover:bg-red-100'}`}
                    >
                      <XCircle size={20} />
                    </button>
                  </div>
                </div>
                <p className="text-dark-gray italic">"{ev.comment}"</p>
                <p className="text-xs text-gray-500 mt-4">{new Date(ev.createdAt).toLocaleDateString('pt-BR')}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="max-w-2xl bg-secondary p-8 rounded-2xl shadow-sm border border-light-gray">
          <h2 className="text-xl font-bold mb-6 text-primary">Informações Gerais e WhatsApp</h2>
          <form onSubmit={handleUpdateSettings} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-primary">Número do WhatsApp (Ex: 5511999999999)</label>
              <input
                className="w-full p-3 border border-dark-gray rounded-lg focus:ring-2 focus:ring-accent-gold text-primary"
                value={settings.whatsappNumber}
                onChange={e => setSettings({ ...settings, whatsappNumber: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-primary">Mensagem Padrão do WhatsApp</label>
              <input
                className="w-full p-3 border border-dark-gray rounded-lg focus:ring-2 focus:ring-accent-gold text-primary"
                value={settings.whatsappDefaultMessage}
                onChange={e => setSettings({ ...settings, whatsappDefaultMessage: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1 text-primary">CNPJ</label>
                <input
                  className="w-full p-3 border border-dark-gray rounded-lg focus:ring-2 focus:ring-accent-gold text-primary"
                  value={settings.cnpj}
                  onChange={e => setSettings({ ...settings, cnpj: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 text-primary">Email da Empresa</label>
                <input
                  className="w-full p-3 border border-dark-gray rounded-lg focus:ring-2 focus:ring-accent-gold text-primary"
                  value={settings.companyEmail}
                  onChange={e => setSettings({ ...settings, companyEmail: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-primary">Endereço</label>
              <input
                className="w-full p-3 border border-dark-gray rounded-lg focus:ring-2 focus:ring-accent-gold text-primary"
                value={settings.address}
                onChange={e => setSettings({ ...settings, address: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-primary">ID do Canal do YouTube (Ex: UCwU9H2tE8gZl3vBfB9L4d8A)</label>
              <input
                className="w-full p-3 border border-dark-gray rounded-lg focus:ring-2 focus:ring-accent-gold text-primary"
                value={settings.youtubeChannelId || ''}
                onChange={e => setSettings({ ...settings, youtubeChannelId: e.target.value })}
                placeholder="Insira o ID do canal (começando com UC)"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-primary">ID do Google Analytics (Ex: G-XXXXXXXXXX)</label>
              <input
                className="w-full p-3 border border-dark-gray rounded-lg focus:ring-2 focus:ring-accent-gold text-primary"
                value={settings.googleAnalyticsId || ''}
                onChange={e => setSettings({ ...settings, googleAnalyticsId: e.target.value })}
                placeholder="Insira o ID do Google Analytics (opcional)"
              />
            </div>

            {/* Custom Videos Configuration */}
            <div className="border-t border-gray-200 pt-6 mt-6 space-y-4">
              <h3 className="text-lg font-bold text-primary flex items-center gap-2">
                <YoutubeIcon className="text-red-500" size={22} /> Vídeos Personalizados da Página Inicial
              </h3>
              <p className="text-xs text-dark-gray/70 leading-relaxed">
                Adicione vídeos que serão exibidos na página inicial (por exemplo, depoimentos, tutoriais ou apresentações). Insira o título do vídeo e a URL do YouTube. O sistema carregará a capa e a reprodução automaticamente.
              </p>
              
              <div className="space-y-3">
                {customVideos.map((video, index) => {
                  const ytRegex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=|shorts\/)|youtu\.be\/)([^"&?\/\\s]{11})/i;
                  const match = video.videoUrl.match(ytRegex);
                  const videoId = match ? match[1] : null;
                  
                  return (
                    <div key={video.id} className="flex flex-col md:flex-row gap-3 items-start md:items-center bg-light-gray p-4 rounded-xl border border-gray-200">
                      {/* Thumbnail Preview */}
                      <div className="w-24 h-14 bg-black rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center border border-gray-300">
                        {videoId ? (
                          <img 
                            src={`https://img.youtube.com/vi/${videoId}/default.jpg`} 
                            alt="Preview" 
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[10px] text-gray-400">Sem vídeo</span>
                        )}
                      </div>
                      
                      {/* Inputs */}
                      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
                        <input
                          type="text"
                          placeholder="Título do Vídeo"
                          className="p-2 border border-dark-gray rounded-md text-sm text-primary w-full"
                          value={video.title}
                          onChange={e => {
                            const updated = [...customVideos];
                            updated[index].title = e.target.value;
                            updateCustomVideosState(updated);
                          }}
                        />
                        <input
                          type="text"
                          placeholder="URL do Vídeo (ex: https://www.youtube.com/watch?v=...)"
                          className="p-2 border border-dark-gray rounded-md text-sm text-primary w-full"
                          value={video.videoUrl}
                          onChange={e => {
                            const updated = [...customVideos];
                            updated[index].videoUrl = e.target.value;
                            updateCustomVideosState(updated);
                          }}
                        />
                      </div>
                      
                      {/* Actions */}
                      <div className="flex gap-2 self-end md:self-auto">
                        <button
                          type="button"
                          onClick={() => {
                            if (index === 0) return;
                            const updated = [...customVideos];
                            const temp = updated[index];
                            updated[index] = updated[index - 1];
                            updated[index - 1] = temp;
                            updateCustomVideosState(updated);
                          }}
                          disabled={index === 0}
                          className={`p-1.5 rounded-lg border border-gray-300 text-gray-500 hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-transparent ${index === 0 ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                          title="Mover para Cima"
                        >
                          <ChevronUp size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (index === customVideos.length - 1) return;
                            const updated = [...customVideos];
                            const temp = updated[index];
                            updated[index] = updated[index + 1];
                            updated[index + 1] = temp;
                            updateCustomVideosState(updated);
                          }}
                          disabled={index === customVideos.length - 1}
                          className={`p-1.5 rounded-lg border border-gray-300 text-gray-500 hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-transparent ${index === customVideos.length - 1 ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                          title="Mover para Baixo"
                        >
                          <ChevronDown size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const updated = customVideos.filter((_, i) => i !== index);
                            updateCustomVideosState(updated);
                          }}
                          className="p-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 hover:border-red-300 cursor-pointer flex items-center justify-center"
                          title="Excluir"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })}
                
                {customVideos.length === 0 && (
                  <div className="text-center py-6 bg-light-gray rounded-xl border border-dashed border-gray-300">
                    <p className="text-sm text-gray-400">Nenhum vídeo personalizado adicionado ainda.</p>
                  </div>
                )}
                
                <button
                  type="button"
                  onClick={() => {
                    const newVideo = {
                      id: Math.random().toString(36).substring(2, 9),
                      title: '',
                      videoUrl: ''
                    };
                    updateCustomVideosState([...customVideos, newVideo]);
                  }}
                  className="w-full border-2 border-dashed border-accent-gold/40 text-accent-gold hover:bg-accent-gold/5 py-2.5 rounded-xl font-medium transition-colors text-sm cursor-pointer flex items-center justify-center gap-2"
                >
                  <Plus size={16} /> Adicionar Vídeo
                </button>
              </div>
            </div>

            <button className="w-full bg-accent-red text-secondary py-3 rounded-lg font-bold hover:bg-opacity-90 transition-colors">
              Salvar Configurações
            </button>
          </form>

          {/* Database Image Optimizer Box */}
          <div className="mt-8 pt-8 border-t border-gray-200 text-left space-y-4">
            <h3 className="text-lg font-bold text-primary flex items-center gap-2">
              <AlertCircle className="text-accent-gold" />
              Otimização de Armazenamento e Banda
            </h3>
            <p className="text-xs text-dark-gray leading-relaxed">
              Esta ferramenta busca no banco de dados todos os registros de artigos do blog, carrossel de slides, serviços avulsos e envios do DS-160 que possuem imagens salvas localmente em altíssima resolução. Ela redimensiona e comprime cada imagem retroativamente na sua máquina e salva as cópias otimizadas de volta, liberando espaço e reduzindo instantaneamente o uso da largura de banda do servidor.
            </p>
            
            {optimizingState.isOptimizing ? (
              <div className="bg-light-gray p-5 rounded-2xl border border-gray-200/50 space-y-3">
                <div className="flex justify-between text-xs font-bold text-primary">
                  <span>Processando: {optimizingState.currentTask}</span>
                  <span>{optimizingState.progress}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                  <div 
                    className="bg-accent-gold h-2.5 rounded-full transition-all duration-300" 
                    style={{ width: `${optimizingState.progress}%` }}
                  ></div>
                </div>
                <p className="text-[10px] text-dark-gray/60 italic">{optimizingState.detail}</p>
              </div>
            ) : optimizingState.resultMessage ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-2xl flex flex-col gap-2">
                <span>{optimizingState.resultMessage}</span>
                <button 
                  onClick={() => setOptimizingState({ isOptimizing: false, currentTask: '', progress: 0, detail: '', resultMessage: '' })}
                  className="text-accent-gold hover:underline text-left mt-1 cursor-pointer"
                >
                  Fechar relatório
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={runDatabaseOptimization}
                className="flex items-center justify-center gap-2 bg-primary text-secondary px-6 py-3.5 rounded-xl font-bold hover:bg-dark-gray transition-colors text-xs uppercase tracking-wider cursor-pointer w-full shadow-md"
              >
                Otimizar Imagens do Banco de Dados
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'ds160' && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold mb-6 text-primary print:hidden">Formulários DS-160 Recebidos</h2>

          {selectedDs160 ? (
            <div className="bg-secondary p-8 rounded-2xl border border-light-gray shadow-sm print:bg-white print:p-0 print:border-none print:shadow-none">
              <button onClick={() => setSelectedDs160(null)} className="mb-6 flex items-center gap-2 text-accent-red font-bold hover:underline print:hidden">
                ← Voltar para a lista
              </button>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8 pb-8 border-b border-light-gray print:hidden">
                <div>
                  <p className="text-sm text-dark-gray">Requerente</p>
                  <p className="font-bold text-primary text-lg">{selectedDs160.applicantName}</p>
                </div>
                <div>
                  <p className="text-sm text-dark-gray">E-mail</p>
                  <p className="font-bold text-primary text-lg break-all">{selectedDs160.email}</p>
                </div>
                <div>
                  <p className="text-sm text-dark-gray">Passaporte (Descriptografado)</p>
                  <p className="font-bold text-primary text-lg">{selectedDs160.passportNumber}</p>
                </div>
                <div>
                  <p className="text-sm text-dark-gray">Data de Envio</p>
                  <p className="font-bold text-primary text-lg">{new Date(selectedDs160.createdAt).toLocaleString('pt-BR')}</p>
                </div>
              </div>
              <div>
                <Ds160Visualizer submission={selectedDs160} />
              </div>
            </div>
          ) : (
            <div className="bg-secondary rounded-2xl border border-light-gray shadow-sm overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-light-gray text-primary text-sm border-b border-gray-200">
                    <th className="p-4 font-bold">Requerente</th>
                    <th className="p-4 font-bold">Email</th>
                    <th className="p-4 font-bold">Passaporte</th>
                    <th className="p-4 font-bold">Data</th>
                    <th className="p-4 font-bold">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {ds160Forms.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-dark-gray">Nenhum formulário recebido ainda.</td>
                    </tr>
                  ) : (
                    ds160Forms.map(form => (
                      <tr key={form.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                        <td className="p-4 font-medium text-primary">{form.applicantName}</td>
                        <td className="p-4 text-dark-gray">{form.email}</td>
                        <td className="p-4 text-dark-gray font-mono text-xs">{form.passportNumber}</td>
                        <td className="p-4 text-dark-gray">{new Date(form.createdAt).toLocaleDateString('pt-BR')}</td>
                        <td className="p-4">
                          <button onClick={() => setSelectedDs160(form)} className="bg-primary text-secondary px-4 py-2 rounded-lg font-medium hover:bg-opacity-90 transition-colors text-sm">
                            Ver Completo
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'pricing' && (
        <div className="space-y-6 text-left">
          {/* Gerenciar Planos e Preços Header */}
          <div
            onClick={() => setPlansSectionOpen(!plansSectionOpen)}
            className="flex justify-between items-center bg-white p-5 rounded-2xl border border-light-gray cursor-pointer hover:bg-slate-50 hover:border-gray-300 transition-all select-none shadow-sm"
          >
            <div className="flex items-center gap-3">
              <DollarSign className="text-accent-gold w-6 h-6" />
              <h2 className="text-xl font-bold text-primary">Gerenciar Planos e Preços</h2>
            </div>
            {plansSectionOpen ? <ChevronUp className="text-dark-gray" /> : <ChevronDown className="text-dark-gray" />}
          </div>

          {plansSectionOpen && (
            <div className="space-y-4 animate-fade-in">
              {selectedPlan ? (
                <div className="bg-secondary p-8 rounded-2xl border border-light-gray shadow-sm">
                  <button onClick={() => setSelectedPlan(null)} className="mb-6 flex items-center gap-2 text-accent-red font-bold hover:underline">
                    ← Voltar para a lista
                  </button>

                  <form onSubmit={handleUpdatePlan} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-medium mb-1 text-primary">Nome do Plano</label>
                        <input
                          className="w-full p-3 border border-dark-gray rounded-lg focus:ring-2 focus:ring-accent-gold text-primary"
                          value={selectedPlan.name}
                          onChange={e => setSelectedPlan({ ...selectedPlan, name: e.target.value })}
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1 text-primary">Tempo de Processamento</label>
                        <input
                          className="w-full p-3 border border-dark-gray rounded-lg focus:ring-2 focus:ring-accent-gold text-primary"
                          value={selectedPlan.processingTime}
                          onChange={e => setSelectedPlan({ ...selectedPlan, processingTime: e.target.value })}
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <h3 className="text-lg font-bold text-primary mb-4 border-b border-light-gray pb-2 flex items-center gap-2"><DollarSign size={20} className="text-accent-gold" /> Preços por Quantidade de Solicitantes</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(count => {
                          const tier = selectedPlan.pricingTiers.find(t => t.applicantCount === count);
                          return (
                            <div key={count} className="bg-light-gray p-4 rounded-xl border border-dark-gray/20">
                              <label className="block text-sm font-bold text-dark-gray mb-2">{count} {count === 1 ? 'Pessoa' : 'Pessoas'}</label>
                              <div className="flex items-center gap-2">
                                <span className="text-primary font-medium">R$</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  className="w-full p-2 border border-dark-gray rounded-md focus:ring-2 focus:ring-accent-gold"
                                  value={tier ? tier.totalPrice : ''}
                                  placeholder="0.00"
                                  onChange={e => handleTierChange(count, e.target.value)}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-xs text-dark-gray mt-2 italic">* Deixe o campo vazio para não exibir o plano para aquela quantidade de solicitantes.</p>
                    </div>

                    <button type="submit" className="bg-accent-red text-secondary px-8 py-3 rounded-xl font-bold hover:bg-opacity-90 transition-colors">
                      Salvar Valores
                    </button>
                  </form>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {plans.map(plan => (
                    <div key={plan.id} className="bg-secondary p-6 rounded-2xl border border-light-gray shadow-sm hover:shadow-md transition-shadow flex flex-col">
                      <h3 className="text-2xl font-bold text-primary mb-2">{plan.name}</h3>
                      <p className="text-dark-gray text-sm mb-6">Processamento: {plan.processingTime}</p>

                      <div className="mb-6 space-y-2 flex-grow">
                        <p className="text-xs font-bold text-dark-gray uppercase tracking-wider">Tiers Cadastrados</p>
                        <div className="flex flex-wrap gap-2">
                          {plan.pricingTiers.map(t => (
                            <span key={t.id} className="bg-light-gray text-primary text-xs px-2 py-1 rounded-md font-medium border border-dark-gray/20">
                              {t.applicantCount}p: R$ {t.totalPrice}
                            </span>
                          ))}
                        </div>
                      </div>

                      <button
                        onClick={() => setSelectedPlan(JSON.parse(JSON.stringify(plan)))}
                        className="w-full bg-primary text-secondary py-2 rounded-lg font-bold hover:bg-opacity-90 transition-colors mt-auto"
                      >
                        Editar Valores
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Gerenciar Serviços Avulsos Section */}
          <div className="mt-8 pt-8 border-t border-light-gray space-y-4">
            <div
              onClick={() => setStandaloneSectionOpen(!standaloneSectionOpen)}
              className="flex justify-between items-center bg-white p-5 rounded-2xl border border-light-gray cursor-pointer hover:bg-slate-50 hover:border-gray-300 transition-all select-none shadow-sm"
            >
              <div className="flex items-center gap-3">
                <Plus className="text-accent-gold w-6 h-6" />
                <h2 className="text-xl font-bold text-primary">Gerenciar Serviços Avulsos</h2>
              </div>
              {standaloneSectionOpen ? <ChevronUp className="text-dark-gray" /> : <ChevronDown className="text-dark-gray" />}
            </div>

            {standaloneSectionOpen && (
              <div className="space-y-6 animate-fade-in">
                <div className="flex justify-end">
                  <button
                    onClick={() => setEditingStandaloneService({ id: '00000000-0000-0000-0000-000000000000', name: '', price: 0, isActive: true, description: '', features: '', iconName: 'Briefcase', order: 0, whatsappCustomMessage: '' })}
                    className="flex items-center gap-2 bg-accent-red text-secondary px-4 py-2 rounded-lg font-bold hover:bg-opacity-90 transition-colors"
                  >
                    <Plus size={20} /> Adicionar Serviço
                  </button>
                </div>

                {editingStandaloneService && (
                  <div className="bg-light-gray p-6 rounded-2xl border border-dark-gray/20">
                    <h3 className="text-lg font-bold text-primary mb-4">
                      {editingStandaloneService.id !== '00000000-0000-0000-0000-000000000000' ? 'Editando Serviço' : 'Novo Serviço Avulso'}
                    </h3>
                    <form onSubmit={handleSaveStandaloneService} className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="text-left">
                          <label className="block text-sm font-medium text-primary mb-1">Nome do Serviço</label>
                          <input
                            type="text"
                            required
                            value={editingStandaloneService.name}
                            onChange={(e) => setEditingStandaloneService({ ...editingStandaloneService, name: e.target.value })}
                            className="w-full p-3 border border-dark-gray rounded-xl focus:ring-2 focus:ring-accent-gold"
                          />
                        </div>
                        <div className="text-left">
                          <label className="block text-sm font-medium text-primary mb-1">Preço (R$)</label>
                          <input
                            type="number"
                            step="0.01"
                            required
                            value={editingStandaloneService.price}
                            onChange={(e) => setEditingStandaloneService({ ...editingStandaloneService, price: parseFloat(e.target.value) || 0 })}
                            className="w-full p-3 border border-dark-gray rounded-xl focus:ring-2 focus:ring-accent-gold"
                          />
                        </div>
                        <div className="text-left">
                          <label className="block text-sm font-medium text-primary mb-1">Ícone</label>
                          {editingStandaloneService.iconName && editingStandaloneService.iconName.startsWith('data:') ? (
                            <div className="flex items-center gap-3 p-1.5 border border-dark-gray rounded-xl bg-white h-[50px]">
                              <img src={editingStandaloneService.iconName} alt="Preview" className="w-10 h-10 object-contain rounded border" />
                              <button
                                type="button"
                                onClick={() => setEditingStandaloneService({ ...editingStandaloneService, iconName: 'Briefcase' })}
                                className="text-xs bg-red-50 text-red-600 px-3 py-1.5 rounded-lg border border-red-200 hover:bg-red-100 font-bold"
                              >
                                Remover Personalizado
                              </button>
                            </div>
                          ) : (
                            <div className="flex gap-2">
                              <select
                                value={editingStandaloneService.iconName || 'Briefcase'}
                                onChange={(e) => setEditingStandaloneService({ ...editingStandaloneService, iconName: e.target.value })}
                                className="flex-1 p-3 border border-dark-gray rounded-xl focus:ring-2 focus:ring-accent-gold bg-white"
                              >
                                <option value="Briefcase">Maleta (Briefcase)</option>
                                <option value="Plane">Avião (Plane)</option>
                                <option value="RefreshCw">Atualização/Renovação (RefreshCw)</option>
                                <option value="GraduationCap">Estudante (GraduationCap)</option>
                                <option value="FileText">Documento/Formulário (FileText)</option>
                                <option value="ShieldCheck">Escudo/Segurança (ShieldCheck)</option>
                                <option value="Calendar">Calendário/Agendamento (Calendar)</option>
                                <option value="HelpCircle">Ajuda/Simulação (HelpCircle)</option>
                              </select>
                              <label className="flex items-center justify-center p-3 border border-dark-gray rounded-xl bg-slate-50 hover:bg-slate-100 cursor-pointer text-sm font-bold text-primary gap-1 select-none">
                                <Upload size={18} />
                                <span>Upload</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      try {
                                        const compressed = await compressImageFile(file, 400, 0.75);
                                        setEditingStandaloneService({ ...editingStandaloneService, iconName: compressed });
                                      } catch (err) {
                                        alert("Erro ao processar ícone.");
                                      }
                                    }
                                  }}
                                  className="hidden"
                                />
                              </label>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="text-left">
                          <label className="block text-sm font-medium text-primary mb-1">Descrição</label>
                          <textarea
                            rows={3}
                            value={editingStandaloneService.description || ''}
                            onChange={(e) => setEditingStandaloneService({ ...editingStandaloneService, description: e.target.value })}
                            placeholder="Breve descrição sobre o serviço..."
                            className="w-full p-3 border border-dark-gray rounded-xl focus:ring-2 focus:ring-accent-gold"
                          />
                        </div>
                        <div className="text-left">
                          <label className="block text-sm font-medium text-primary mb-1">Recursos / Features (separe por ponto e vírgula `;`)</label>
                          <textarea
                            rows={3}
                            value={editingStandaloneService.features || ''}
                            onChange={(e) => setEditingStandaloneService({ ...editingStandaloneService, features: e.target.value })}
                            placeholder="Ex: Preenchimento do DS-160; Agendamento consular; Dicas para entrevista"
                            className="w-full p-3 border border-dark-gray rounded-xl focus:ring-2 focus:ring-accent-gold"
                          />
                        </div>
                      </div>

                      <div className="text-left">
                        <label className="block text-sm font-medium text-primary mb-1">Mensagem Customizada do WhatsApp (Opcional)</label>
                        <textarea
                          rows={2}
                          value={editingStandaloneService.whatsappCustomMessage || ''}
                          onChange={(e) => setEditingStandaloneService({ ...editingStandaloneService, whatsappCustomMessage: e.target.value })}
                          placeholder="Ex: Olá! Gostaria de contratar o serviço avulso de Emissão de Passaporte. (Deixe em branco para usar a mensagem padrão)"
                          className="w-full p-3 border border-dark-gray rounded-xl focus:ring-2 focus:ring-accent-gold"
                        />
                      </div>

                      <div className="flex gap-4 mt-2">
                        <button type="submit" className="bg-primary text-secondary px-6 py-2 rounded-lg font-bold hover:bg-opacity-90">
                          Salvar
                        </button>
                        <button type="button" onClick={() => setEditingStandaloneService(null)} className="text-dark-gray font-bold hover:underline">
                          Cancelar
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                <div className="bg-secondary rounded-2xl border border-light-gray shadow-sm overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-light-gray text-primary text-sm border-b border-gray-200">
                      <tr className="bg-light-gray text-primary text-sm border-b border-gray-200">
                        <th className="p-4 font-bold">Nome do Serviço</th>
                        <th className="p-4 font-bold">Preço</th>
                        <th className="p-4 font-bold text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {standaloneServices.map((service, index) => (
                        <tr key={service.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="p-4 font-medium text-primary">{service.name}</td>
                          <td className="p-4 text-dark-gray">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(service.price)}
                          </td>
                          <td className="p-4 text-right flex gap-1.5 justify-end items-center">
                            <button
                              type="button"
                              onClick={() => handleMoveService(index, 'up')}
                              disabled={index === 0}
                              className="p-1 px-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-30 cursor-pointer text-xs font-bold"
                              title="Mover para cima"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveService(index, 'down')}
                              disabled={index === standaloneServices.length - 1}
                              className="p-1 px-2 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-30 cursor-pointer text-xs font-bold mr-2"
                              title="Mover para baixo"
                            >
                              ↓
                            </button>
                            <button
                              onClick={() => setEditingStandaloneService(JSON.parse(JSON.stringify(service)))}
                              className="p-2 text-dark-gray hover:text-accent-gold hover:bg-light-gray rounded-lg"
                            >
                              <Edit size={18} />
                            </button>
                            <button
                              onClick={() => handleDeleteStandaloneService(service.id)}
                              className="p-2 text-dark-gray hover:text-red-500 hover:bg-red-50 rounded-lg"
                            >
                              <Trash2 size={18} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'faq' && (
        <div className="space-y-6 text-left animate-fade-in">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold text-primary">Gerenciar Dúvidas Frequentes</h2>
            <button
              onClick={() => setEditingFaq({ id: 0, question: '', answer: '', displayOrder: faqs.length + 1, isActive: true, category: 'Geral' })}
              className="flex items-center gap-2 bg-accent-red text-secondary px-4 py-2 rounded-lg font-bold hover:bg-opacity-90 transition-colors"
            >
              <Plus size={20} /> Adicionar Dúvida
            </button>
          </div>

          {editingFaq && (
            <div className="bg-light-gray p-6 rounded-2xl border border-dark-gray/20 mb-6">
              <h3 className="text-lg font-bold text-primary mb-4">
                {editingFaq.id !== 0 ? 'Editando Dúvida' : 'Nova Dúvida'}
              </h3>
              <form onSubmit={handleSaveFaq} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2 text-left">
                    <label className="block text-sm font-medium text-primary mb-1">Pergunta</label>
                    <input
                      type="text"
                      required
                      value={editingFaq.question}
                      onChange={(e) => setEditingFaq({ ...editingFaq, question: e.target.value })}
                      className="w-full p-3 border border-dark-gray rounded-xl focus:ring-2 focus:ring-accent-gold"
                    />
                  </div>
                  <div className="text-left">
                    <label className="block text-sm font-medium text-primary mb-1">Categoria</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Geral, Documentos, Agendamento..."
                      value={editingFaq.category}
                      onChange={(e) => setEditingFaq({ ...editingFaq, category: e.target.value })}
                      className="w-full p-3 border border-dark-gray rounded-xl focus:ring-2 focus:ring-accent-gold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2 text-left">
                    <label className="block text-sm font-medium text-primary mb-1">Resposta</label>
                    <textarea
                      rows={4}
                      required
                      value={editingFaq.answer}
                      onChange={(e) => setEditingFaq({ ...editingFaq, answer: e.target.value })}
                      className="w-full p-3 border border-dark-gray rounded-xl focus:ring-2 focus:ring-accent-gold"
                    />
                  </div>
                  <div className="space-y-4 text-left">
                    <div>
                      <label className="block text-sm font-medium text-primary mb-1">Ordem de Exibição</label>
                      <input
                        type="number"
                        required
                        value={editingFaq.displayOrder}
                        onChange={(e) => setEditingFaq({ ...editingFaq, displayOrder: parseInt(e.target.value) || 0 })}
                        className="w-full p-3 border border-dark-gray rounded-xl focus:ring-2 focus:ring-accent-gold"
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="checkbox"
                        id="faqIsActive"
                        className="w-5 h-5 accent-accent-gold rounded cursor-pointer"
                        checked={editingFaq.isActive}
                        onChange={(e) => setEditingFaq({ ...editingFaq, isActive: e.target.checked })}
                      />
                      <label htmlFor="faqIsActive" className="text-sm font-bold text-primary cursor-pointer select-none">
                        Dúvida Ativa (Visível no Site)
                      </label>
                    </div>
                  </div>
                </div>

                <div className="flex gap-4 mt-2">
                  <button type="submit" className="bg-primary text-secondary px-6 py-2 rounded-lg font-bold hover:bg-opacity-90">
                    Salvar
                  </button>
                  <button type="button" onClick={() => setEditingFaq(null)} className="text-dark-gray font-bold hover:underline">
                    Cancelar
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="bg-secondary rounded-2xl border border-light-gray shadow-sm overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-gray text-primary text-sm border-b border-gray-200">
                <tr className="bg-light-gray text-primary text-sm border-b border-gray-200">
                  <th className="p-4 font-bold">Ordem</th>
                  <th className="p-4 font-bold">Pergunta</th>
                  <th className="p-4 font-bold">Categoria</th>
                  <th className="p-4 font-bold">Status</th>
                  <th className="p-4 font-bold text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {faqs.map(faq => (
                  <tr key={faq.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="p-4 font-medium text-dark-gray">{faq.displayOrder}</td>
                    <td className="p-4 font-medium text-primary max-w-xs truncate" title={faq.question}>{faq.question}</td>
                    <td className="p-4 text-dark-gray">
                      <span className="bg-light-gray text-primary text-xs px-2.5 py-1 rounded-full font-bold border border-gray-200">
                        {faq.category}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${faq.isActive
                          ? 'bg-green-50 text-green-700 border border-green-200'
                          : 'bg-gray-50 text-gray-500 border border-gray-200'
                        }`}>
                        {faq.isActive ? 'Ativa' : 'Inativa'}
                      </span>
                    </td>
                    <td className="p-4 text-right flex gap-2 justify-end">
                      <button
                        onClick={() => setEditingFaq(JSON.parse(JSON.stringify(faq)))}
                        className="p-2 text-dark-gray hover:text-accent-gold hover:bg-light-gray rounded-lg"
                      >
                        <Edit size={18} />
                      </button>
                      <button
                        onClick={() => handleDeleteFaq(faq.id)}
                        className="p-2 text-dark-gray hover:text-red-500 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'metrics' && (
        <div className="max-w-2xl bg-secondary p-8 rounded-2xl shadow-sm border border-light-gray animate-fade-in text-left">
          <h2 className="text-xl font-bold mb-6 text-primary">Métricas da Página Inicial</h2>
          <form onSubmit={handleUpdateSettings} className="space-y-6">
            <div className="p-5 bg-light-gray rounded-2xl border border-gray-200/50 space-y-4">
              <h3 className="font-bold text-sm text-primary border-b border-gray-200 pb-2">Métrica 1</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-1">
                  <label className="block text-xs font-bold text-gray-500 mb-1">Valor (ex: +5000)</label>
                  <input
                    className="w-full p-2.5 bg-white border border-dark-gray/30 rounded-lg text-primary text-sm font-semibold focus:ring-2 focus:ring-accent-gold focus:outline-none"
                    value={settings.metric1Value || ''}
                    onChange={e => setSettings({ ...settings, metric1Value: e.target.value })}
                    required
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-gray-500 mb-1">Descrição (ex: Vistos Aprovados)</label>
                  <input
                    className="w-full p-2.5 bg-white border border-dark-gray/30 rounded-lg text-primary text-sm font-semibold focus:ring-2 focus:ring-accent-gold focus:outline-none"
                    value={settings.metric1Label || ''}
                    onChange={e => setSettings({ ...settings, metric1Label: e.target.value })}
                    required
                  />
                </div>
              </div>
            </div>

            <div className="p-5 bg-light-gray rounded-2xl border border-gray-200/50 space-y-4">
              <h3 className="font-bold text-sm text-primary border-b border-gray-200 pb-2">Métrica 2</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-1">
                  <label className="block text-xs font-bold text-gray-500 mb-1">Valor (ex: 98%)</label>
                  <input
                    className="w-full p-2.5 bg-white border border-dark-gray/30 rounded-lg text-primary text-sm font-semibold focus:ring-2 focus:ring-accent-gold focus:outline-none"
                    value={settings.metric2Value || ''}
                    onChange={e => setSettings({ ...settings, metric2Value: e.target.value })}
                    required
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-gray-500 mb-1">Descrição (ex: Índice de Sucesso)</label>
                  <input
                    className="w-full p-2.5 bg-white border border-dark-gray/30 rounded-lg text-primary text-sm font-semibold focus:ring-2 focus:ring-accent-gold focus:outline-none"
                    value={settings.metric2Label || ''}
                    onChange={e => setSettings({ ...settings, metric2Label: e.target.value })}
                    required
                  />
                </div>
              </div>
            </div>

            <div className="p-5 bg-light-gray rounded-2xl border border-gray-200/50 space-y-4">
              <h3 className="font-bold text-sm text-primary border-b border-gray-200 pb-2">Métrica 3</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-1">
                  <label className="block text-xs font-bold text-gray-500 mb-1">Valor (ex: Suporte 24/7)</label>
                  <input
                    className="w-full p-2.5 bg-white border border-dark-gray/30 rounded-lg text-primary text-sm font-semibold focus:ring-2 focus:ring-accent-gold focus:outline-none"
                    value={settings.metric3Value || ''}
                    onChange={e => setSettings({ ...settings, metric3Value: e.target.value })}
                    required
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-gray-500 mb-1">Descrição (ex: Atendimento Especializado)</label>
                  <input
                    className="w-full p-2.5 bg-white border border-dark-gray/30 rounded-lg text-primary text-sm font-semibold focus:ring-2 focus:ring-accent-gold focus:outline-none"
                    value={settings.metric3Label || ''}
                    onChange={e => setSettings({ ...settings, metric3Label: e.target.value })}
                    required
                  />
                </div>
              </div>
            </div>

            <button className="w-full bg-accent-red text-secondary py-3 rounded-lg font-bold hover:bg-opacity-90 transition-colors cursor-pointer shadow-md">
              Salvar Métricas
            </button>
          </form>
        </div>
      )}

      {activeTab === 'menu-vistos' && (
        <div className="bg-secondary p-8 rounded-2xl shadow-sm border border-light-gray animate-fade-in max-w-4xl text-left">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-primary">Vistos no Menu do Cabeçalho</h2>
            <p className="text-dark-gray text-sm mt-1">
              Selecione quais artigos informativos serão exibidos sob as categorias do menu do cabeçalho.
            </p>
            <p className="text-accent-red text-xs font-semibold mt-2">
              💡 Nota: Caso nenhum artigo esteja selecionado, o site exibirá automaticamente os links padrão do sistema.
            </p>
          </div>

          <div className="flex border-b border-light-gray mb-6">
            <button
              onClick={() => setVistosSubTab('american')}
              className={`pb-2 px-4 font-bold text-sm transition-colors cursor-pointer ${
                vistosSubTab === 'american' ? 'border-b-2 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'
              }`}
            >
              Tipos de Vistos Americano
            </button>
            <button
              onClick={() => setVistosSubTab('others')}
              className={`pb-2 px-4 font-bold text-sm transition-colors cursor-pointer ${
                vistosSubTab === 'others' ? 'border-b-2 border-accent-gold text-accent-gold' : 'text-dark-gray hover:text-primary'
              }`}
            >
              Vistos de Outros Países
            </button>
          </div>

          <div className="space-y-4">
            {posts.length === 0 ? (
              <p className="text-dark-gray py-4 text-center">Nenhum artigo publicado no momento. Publique artigos primeiro na aba "Gerenciar Artigos".</p>
            ) : (
              <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl overflow-hidden bg-white">
                {posts.map((post) => {
                  const isVisible = vistosSubTab === 'american' ? post.showInVisaDropdown : post.showInOthersDropdown;
                  return (
                    <div key={post.id} className="flex items-center justify-between p-4 hover:bg-slate-50 transition-colors">
                      <div className="flex items-center gap-4 flex-1 min-w-0 pr-4">
                        {post.featuredImageUrl ? (
                          <img
                            src={post.featuredImageUrl}
                            alt={post.title}
                            className="w-16 h-12 object-cover rounded-lg border border-gray-100 flex-shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-12 bg-gray-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            <span className="text-[10px] text-dark-gray font-bold">SEM FOTO</span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-primary truncate">{post.title}</h3>
                          <p className="text-xs text-dark-gray truncate mt-0.5">{post.summary || 'Sem resumo disponível'}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${isVisible
                          ? 'bg-green-100 text-green-700 border border-green-200'
                          : 'bg-gray-100 text-gray-600 border border-gray-200'
                          }`}>
                          {isVisible ? 'Visível no Menu' : 'Invisível'}
                        </span>

                        <button
                          onClick={async () => {
                            try {
                              const newStatus = !isVisible;
                              const endpoint = vistosSubTab === 'american' 
                                ? `/blog/${post.id}/toggle-dropdown?show=${newStatus}`
                                : `/blog/${post.id}/toggle-others-dropdown?show=${newStatus}`;
                              
                              await api.put(endpoint);
                              
                              // Update local list state
                              setPosts(prev => prev.map(p => {
                                if (p.id === post.id) {
                                  return vistosSubTab === 'american'
                                    ? { ...p, showInVisaDropdown: newStatus }
                                    : { ...p, showInOthersDropdown: newStatus };
                                }
                                return p;
                              }));
                            } catch (err) {
                              alert('Erro ao alterar visibilidade do artigo no menu.');
                            }
                          }}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 border shadow-sm cursor-pointer select-none ${isVisible
                            ? 'bg-accent-red text-white hover:bg-opacity-95 hover:shadow'
                            : 'bg-white text-primary border-gray-200 hover:bg-gray-50'
                            }`}
                        >
                          {isVisible ? 'Remover' : 'Adicionar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'carousel' && (
        <div className="space-y-8 animate-fade-in text-left">
          <div className="bg-secondary p-8 rounded-2xl shadow-sm border border-light-gray max-w-4xl">
            <h2 className="text-xl font-bold mb-2 text-primary">
              {editingSlideId !== null ? 'Editar Slide' : 'Adicionar Novo Slide'}
            </h2>
            <p className="text-dark-gray text-xs mb-6">
              Faça upload de uma imagem e configure um título, subtítulo e link (opcionais) para o banner rotativo da página inicial.
            </p>

            <form onSubmit={handleSaveSlide} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Image Upload Area */}
                <div className="space-y-2">
                  <label className="block text-sm font-bold text-primary">Imagem do Banner (Recomendado: 1920x600 ou similar)</label>
                  <div className="flex flex-col gap-4">
                    {newSlide.imageUrl ? (
                      <div className="relative group max-w-md">
                        <img
                          src={newSlide.imageUrl}
                          alt="Banner Preview"
                          className="w-full h-40 object-cover rounded-xl border border-gray-200"
                        />
                        <button
                          type="button"
                          onClick={() => setNewSlide(prev => ({ ...prev, imageUrl: '' }))}
                          className="absolute top-2 right-2 bg-red-600 text-white p-2 rounded-full shadow hover:bg-red-700 transition"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded-xl p-8 cursor-pointer hover:bg-gray-50 transition-colors">
                        <Upload size={32} className="text-dark-gray/60 mb-2" />
                        <span className="text-xs font-bold text-primary">Clique para fazer upload de imagem</span>
                        <span className="text-[10px] text-dark-gray/60 mt-1">PNG, JPG, JPEG até 2MB</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleSlideImageUpload}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                {/* Form fields */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-primary mb-1">Título do Slide (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ex: Sua aprovação do Visto começa aqui"
                      className="w-full p-2.5 bg-white border border-dark-gray/30 rounded-lg text-primary text-sm font-semibold focus:ring-2 focus:ring-accent-gold focus:outline-none"
                      value={newSlide.title}
                      onChange={e => setNewSlide(prev => ({ ...prev, title: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-primary mb-1">Subtítulo do Slide (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ex: Assessoria completa para vistos de turismo e negócios"
                      className="w-full p-2.5 bg-white border border-dark-gray/30 rounded-lg text-primary text-sm font-semibold focus:ring-2 focus:ring-accent-gold focus:outline-none"
                      value={newSlide.subtitle}
                      onChange={e => setNewSlide(prev => ({ ...prev, subtitle: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-primary mb-1">Link de Ação URL (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ex: /vistos ou https://wa.me/..."
                      className="w-full p-2.5 bg-white border border-dark-gray/30 rounded-lg text-primary text-sm font-semibold focus:ring-2 focus:ring-accent-gold focus:outline-none"
                      value={newSlide.linkUrl}
                      onChange={e => setNewSlide(prev => ({ ...prev, linkUrl: e.target.value }))}
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <input
                      type="checkbox"
                      id="slideIsActive"
                      className="w-4 h-4 accent-accent-gold cursor-pointer"
                      checked={newSlide.isActive}
                      onChange={e => setNewSlide(prev => ({ ...prev, isActive: e.target.checked }))}
                    />
                    <label htmlFor="slideIsActive" className="text-xs font-bold text-primary cursor-pointer select-none">
                      Slide Ativo (visível no carrossel)
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                {editingSlideId !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewSlide({ imageUrl: '', title: '', subtitle: '', linkUrl: '', isActive: true });
                      setEditingSlideId(null);
                    }}
                    className="px-6 py-2 bg-gray-100 text-primary border border-gray-200 rounded-full font-bold hover:bg-gray-200 transition text-xs cursor-pointer"
                  >
                    Cancelar Edição
                  </button>
                )}
                <button
                  type="submit"
                  className="px-6 py-2 bg-accent-red text-white rounded-full font-bold hover:bg-opacity-95 transition text-xs shadow cursor-pointer"
                >
                  {editingSlideId !== null ? 'Atualizar Slide' : 'Criar Slide'}
                </button>
              </div>
            </form>
          </div>

          {/* Carousel items list */}
          <div className="bg-secondary p-8 rounded-2xl shadow-sm border border-light-gray max-w-4xl">
            <h2 className="text-xl font-bold mb-2 text-primary">Slides Cadastrados</h2>
            <p className="text-dark-gray text-xs mb-6">
              Arraste ou clique nas setas para alterar a ordem de exibição. A ordem do carrossel segue a sequência abaixo.
            </p>

            {carouselItems.length === 0 ? (
              <p className="text-dark-gray text-sm text-center py-6">Nenhum slide cadastrado ainda. Use o formulário acima para adicionar.</p>
            ) : (
              <div className="space-y-4">
                {carouselItems.map((item, index) => (
                  <div key={item.id} className="flex items-center justify-between p-4 bg-white rounded-xl border border-gray-100 shadow-sm hover:shadow transition-shadow">
                    <div className="flex items-center gap-4 flex-1 min-w-0 pr-4">
                      {/* Image Thumbnail */}
                      <img
                        src={item.imageUrl}
                        alt={item.title || 'Slide Thumbnail'}
                        className="w-24 h-16 object-cover rounded-lg border border-gray-100 flex-shrink-0"
                      />

                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-primary truncate">
                          {item.title || <span className="text-dark-gray/50 italic">Sem Título</span>}
                        </h3>
                        <p className="text-xs text-dark-gray truncate mt-0.5">
                          {item.subtitle || <span className="text-dark-gray/50 italic">Sem Subtítulo</span>}
                        </p>
                        {item.linkUrl && (
                          <span className="text-[10px] text-accent-gold font-bold truncate block mt-0.5">
                            Link: {item.linkUrl}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Move Controls */}
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveSlide(index, 'up')}
                          disabled={index === 0}
                          className="p-1 hover:bg-gray-100 rounded text-primary disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer"
                          title="Mover para Cima"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 15l7-7 7 7" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveSlide(index, 'down')}
                          disabled={index === carouselItems.length - 1}
                          className="p-1 hover:bg-gray-100 rounded text-primary disabled:opacity-30 disabled:hover:bg-transparent transition cursor-pointer"
                          title="Mover para Baixo"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      </div>

                      {/* Status Tag */}
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${item.isActive
                        ? 'bg-green-50 text-green-700 border border-green-200'
                        : 'bg-gray-50 text-gray-500 border border-gray-200'
                        }`}>
                        {item.isActive ? 'Ativo' : 'Inativo'}
                      </span>

                      {/* Edit, Toggle & Delete Buttons */}
                      <div className="flex items-center gap-1.5 ml-2">
                        <button
                          type="button"
                          onClick={() => handleToggleSlide(item.id, item.isActive)}
                          className={`p-2 rounded-xl border text-xs font-bold transition shadow-sm cursor-pointer ${item.isActive
                            ? 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                            : 'bg-green-600 text-white hover:bg-opacity-95'
                            }`}
                          title={item.isActive ? 'Desativar Slide' : 'Ativar Slide'}
                        >
                          {item.isActive ? 'Pausar' : 'Ativar'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditSlide(item)}
                          className="p-2 bg-white text-primary border border-gray-200 hover:bg-gray-50 rounded-xl shadow-sm transition cursor-pointer"
                          title="Editar"
                        >
                          <Edit size={14} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteSlide(item.id)}
                          className="p-2 bg-red-50 text-red-600 border border-red-100 hover:bg-red-100 rounded-xl shadow-sm transition cursor-pointer"
                          title="Excluir"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Visual YouTube Video Embed Modal */}
      {isVideoModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-[999] flex items-center justify-center p-4">
          <div className="bg-[#18181b] text-white border border-[#27272a] rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl animate-fade-in p-6 relative">

            {/* Modal Header controls style as in image: small top-left controls */}
            <div className="flex justify-between items-center mb-6">
              <div className="flex gap-1.5 items-center bg-[#27272a]/50 p-1.5 rounded-lg border border-[#3f3f46]/30">
                <button
                  type="button"
                  onClick={() => { setIsVideoModalOpen(false); setVideoEmbedUrl(''); setVideoCaption(''); }}
                  className="w-5 h-5 flex items-center justify-center rounded bg-red-500/80 text-white font-bold hover:bg-red-600 transition text-[9px] cursor-pointer"
                  title="Fechar"
                >
                  ✕
                </button>
                <button
                  type="button"
                  className="w-5 h-5 flex items-center justify-center rounded bg-[#3f3f46]/60 text-gray-300 font-bold hover:bg-[#3f3f46] transition text-[10px] cursor-not-allowed"
                  disabled
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="w-5 h-5 flex items-center justify-center rounded bg-[#3f3f46]/60 text-gray-300 font-bold hover:bg-[#3f3f46] transition text-[10px] cursor-not-allowed"
                  disabled
                >
                  ↓
                </button>
              </div>
              <h3 className="font-bold text-sm tracking-wide text-gray-200 uppercase flex items-center gap-2">
                <span className="text-red-500">▶</span> Bloco de Vídeo YouTube
              </h3>
            </div>

            {/* Modal Form */}
            <div className="space-y-5">
              {/* Input for Link */}
              <div className="space-y-2 text-left">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider">
                  Insira o link do vídeo:
                </label>
                <input
                  type="text"
                  placeholder="https://www.youtube.com/watch?v=et6zYWwycjk"
                  className="w-full p-3 bg-[#27272a] border border-[#3f3f46] focus:border-accent-gold rounded-xl focus:ring-1 focus:ring-accent-gold focus:outline-none text-white text-sm placeholder-gray-500 shadow-inner"
                  value={videoEmbedUrl}
                  onChange={e => setVideoEmbedUrl(e.target.value)}
                />
              </div>

              {/* YouTube Video Player Preview */}
              {videoPreviewId ? (
                <div className="space-y-2 text-left">
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block">Visualização:</span>
                  <div className="relative w-full aspect-video rounded-xl overflow-hidden shadow-2xl border border-[#27272a]">
                    <iframe
                      src={`https://www.youtube.com/embed/${videoPreviewId}?modestbranding=1&rel=0`}
                      title="YouTube video player"
                      className="absolute inset-0 w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    ></iframe>
                  </div>
                </div>
              ) : (
                <div className="border border-dashed border-[#3f3f46] rounded-xl p-8 bg-[#202024] flex flex-col items-center justify-center text-center text-gray-500">
                  <span className="text-4xl mb-2">📺</span>
                  <p className="text-xs font-bold text-gray-300">Sem pré-visualização</p>
                  <p className="text-[11px] text-gray-500 mt-1">Cole um link de vídeo válido do YouTube</p>
                </div>
              )}

              {/* Legend/Caption Input */}
              <div className="space-y-2 text-left">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider">
                  Insira uma legenda para o vídeo:
                </label>
                <input
                  type="text"
                  placeholder="Insira uma legenda para o vídeo"
                  className="w-full p-3 bg-[#27272a] border border-[#3f3f46] focus:border-accent-gold rounded-xl focus:ring-1 focus:ring-accent-gold focus:outline-none text-white text-sm placeholder-gray-500 shadow-inner"
                  value={videoCaption}
                  onChange={e => setVideoCaption(e.target.value)}
                />
              </div>
            </div>

            {/* Modal Footer - exactly matching blue rounded pill buttons from image */}
            <div className="mt-8 flex justify-end gap-3 pt-4 border-t border-[#27272a]">
              <button
                type="button"
                onClick={() => { setIsVideoModalOpen(false); setVideoEmbedUrl(''); setVideoCaption(''); }}
                className="px-6 py-2 bg-[#27272a] text-gray-300 rounded-full font-bold hover:bg-[#3f3f46] hover:text-white transition text-xs cursor-pointer border border-[#3f3f46]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!videoPreviewId) {
                    alert("Por favor, insira um link de vídeo do YouTube válido.");
                    return;
                  }

                  const quill = (window as any).currentQuillInstance;
                  if (!quill) {
                    alert("Erro ao acessar o editor.");
                    return;
                  }

                  const range = quill.getSelection(true);

                  const embedHtml = `
                    <iframe class="ql-video" src="https://www.youtube.com/embed/${videoPreviewId}" allowfullscreen="true"></iframe>
                    ${videoCaption ? `<p class="video-caption text-center text-sm text-dark-gray italic my-2">${videoCaption}</p>` : ''}
                  `;

                  quill.clipboard.dangerouslyPasteHTML(range.index, embedHtml);

                  setIsVideoModalOpen(false);
                  setVideoEmbedUrl('');
                  setVideoCaption('');
                }}
                disabled={!videoPreviewId}
                className="px-6 py-2 bg-blue-600 text-white rounded-full font-bold hover:bg-blue-700 transition text-xs shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
      {activeTab === 'profile-leads' && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-secondary p-6 rounded-2xl border border-light-gray shadow-sm">
            <h2 className="text-2xl font-bold text-primary mb-2">Avaliações de Perfil & Origem (UTM)</h2>
            <p className="text-sm text-dark-gray mb-5">
              Acompanhe cada avaliação preenchida, a etiqueta UTM de entrada, o site de referência e a página onde o visitante clicou para iniciar.
            </p>

            {profileLeads.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {Object.entries(
                  profileLeads.reduce<Record<string, number>>((acc, lead) => {
                    const key = lead.utmSource || 'Direto / Sem UTM';
                    acc[key] = (acc[key] || 0) + 1;
                    return acc;
                  }, {})
                ).map(([source, count]) => (
                  <div key={source} className="bg-light-gray/60 border border-light-gray px-4 py-2 rounded-xl text-xs font-bold text-primary">
                    {source}: <span className="text-accent-gold">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-4">
            {profileLeads.length === 0 ? (
              <div className="bg-secondary p-10 text-center rounded-2xl border border-light-gray text-dark-gray text-sm">
                Nenhuma avaliação de perfil registrada ainda.
              </div>
            ) : (
              profileLeads.map((lead) => (
                <div key={lead.id} className="bg-secondary p-5 rounded-2xl border border-light-gray shadow-sm flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold bg-primary/10 text-primary px-2.5 py-1 rounded-lg">
                        #{lead.protocol}
                      </span>
                      <span className="font-bold text-primary text-base">{lead.applicantName}</span>
                      {lead.whatsapp && (
                        <span className="text-xs text-dark-gray font-semibold">• {lead.whatsapp}</span>
                      )}
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                        {lead.recommendedVisa} ({lead.estimatedApprovalPercent}%)
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-dark-gray/60">
                        {new Date(lead.createdAt).toLocaleString('pt-BR')}
                      </span>
                      <button
                        onClick={async () => {
                          if (!confirm(`Remover registro "${lead.protocol}"?`)) return;
                          try {
                            await deleteAdminProfileEvaluationLead(lead.id);
                            setProfileLeads((prev) => prev.filter((l) => l.id !== lead.id));
                          } catch {
                            alert('Erro ao remover registro.');
                          }
                        }}
                        className="text-red-600 hover:bg-red-50 px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 size={14} /> Excluir
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-gray-100">
                    <div>
                      <span className="font-bold text-primary">UTM Source:</span>{' '}
                      <span className="text-dark-gray">{lead.utmSource || 'Direto'}</span>
                    </div>
                    <div>
                      <span className="font-bold text-primary">UTM Medium:</span>{' '}
                      <span className="text-dark-gray">{lead.utmMedium || '—'}</span>
                    </div>
                    <div>
                      <span className="font-bold text-primary">UTM Campaign:</span>{' '}
                      <span className="text-dark-gray">{lead.utmCampaign || '—'}</span>
                    </div>
                    <div className="truncate">
                      <span className="font-bold text-primary">Referrer:</span>{' '}
                      <span className="text-dark-gray">{lead.referrer || 'Direto'}</span>
                    </div>
                    <div className="truncate">
                      <span className="font-bold text-primary">1ª Página:</span>{' '}
                      <span className="text-dark-gray">{lead.landingPage || '—'}</span>
                    </div>
                    <div className="truncate">
                      <span className="font-bold text-primary">Página do Clique:</span>{' '}
                      <span className="text-dark-gray">{lead.originPage || '—'}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'redirects' && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-secondary p-6 rounded-2xl border border-light-gray shadow-sm">
            <h2 className="text-2xl font-bold text-primary mb-2">Redirecionamentos 301</h2>
            <p className="text-sm text-dark-gray mb-6">
              Cadastre redirecionamentos permanentes (HTTP 301) de endereços antigos para novos slugs de artigos. Endereços redirecionados saem automaticamente do sitemap e da listagem pública.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newRedirectOld.trim() || !newRedirectNew.trim()) return;
                try {
                  await createRedirect(newRedirectOld, newRedirectNew);
                  setNewRedirectOld('');
                  setNewRedirectNew('');
                  const res = await getRedirects();
                  setRedirectsList(Array.isArray(res?.data) ? res.data : []);
                } catch (err: any) {
                  alert(err?.response?.data || 'Erro ao cadastrar redirecionamento.');
                }
              }}
              className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
            >
              <div>
                <label className="block text-xs font-bold text-primary uppercase mb-1">Endereço antigo (slug ou URL)</label>
                <input
                  type="text"
                  required
                  placeholder="ex: /artigos/slug-antigo"
                  value={newRedirectOld}
                  onChange={(e) => setNewRedirectOld(e.target.value)}
                  className="w-full px-4 py-2.5 border border-light-gray rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-gold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-primary uppercase mb-1">Novo endereço (slug ou URL)</label>
                <input
                  type="text"
                  required
                  placeholder="ex: /artigos/slug-novo"
                  value={newRedirectNew}
                  onChange={(e) => setNewRedirectNew(e.target.value)}
                  className="w-full px-4 py-2.5 border border-light-gray rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-gold"
                />
              </div>
              <button
                type="submit"
                className="bg-primary text-secondary px-6 py-2.5 rounded-xl font-bold hover:bg-opacity-95 transition cursor-pointer flex items-center justify-center gap-2 text-sm"
              >
                <Plus size={18} /> Cadastrar 301
              </button>
            </form>
          </div>

          <div className="bg-secondary rounded-2xl border border-light-gray shadow-sm overflow-hidden">
            {redirectsList.length === 0 ? (
              <div className="p-8 text-center text-dark-gray text-sm">Nenhum redirecionamento cadastrado.</div>
            ) : (
              <div className="divide-y divide-light-gray">
                {redirectsList.map((item) => (
                  <div key={item.oldSlug} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-sm space-y-1">
                      <div className="font-mono text-xs text-red-700 bg-red-50 px-2 py-0.5 rounded inline-block">
                        /artigos/{item.oldSlug}
                      </div>
                      <div className="text-dark-gray/60 text-xs flex items-center gap-1">
                        <ExternalLink size={12} /> redireciona (301) para:
                      </div>
                      <div className="font-mono text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded inline-block">
                        /artigos/{item.newSlug}
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        if (!confirm(`Remover o redirecionamento de "${item.oldSlug}"?`)) return;
                        try {
                          await deleteRedirect(item.oldSlug);
                          setRedirectsList(prev => prev.filter(r => r.oldSlug !== item.oldSlug));
                        } catch {
                          alert('Erro ao remover redirecionamento.');
                        }
                      }}
                      className="text-red-600 hover:bg-red-50 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
                    >
                      <Trash2 size={15} /> Remover
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
