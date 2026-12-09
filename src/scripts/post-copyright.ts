/*
 * 文章版权卡片交互：打赏 / 订阅 / 分享（对齐 anheyu 后端 PostCopyright）。
 * 配置由服务端 SSR 注入到 [data-post-copyright] 的 data 属性，脚本只做显隐与请求。
 * SPA 切页重绑，before-swap 清理定时器和事件。
 */
import { apiUrl } from '../lib/auth';
import { qrToDataUrl } from './qrcode';

interface RewardCfg {
  enable: boolean;
  buttonText: string;
  title: string;
  wechatEnable: boolean;
  wechatLabel: string;
  wechatQr: string;
  alipayEnable: boolean;
  alipayLabel: string;
  alipayQr: string;
  listButtonText: string;
  listButtonDesc: string;
}
interface SubscribeCfg {
  enable: boolean;
  buttonText: string;
  dialogTitle: string;
  dialogDesc: string;
}
interface CopyrightCfg {
  showReward: boolean;
  showSubscribe: boolean;
  showShare: boolean;
}

function readDataset(root: HTMLElement) {
  const d = root.dataset;
  const reward: RewardCfg = {
    enable: d.rewardEnable === '1',
    buttonText: d.rewardButtonText || '打赏作者',
    title: d.rewardTitle || '感谢你赐予我前进的力量',
    wechatEnable: d.wechatEnable !== '0',
    wechatLabel: d.wechatLabel || '微信',
    wechatQr: d.wechatQr || '',
    alipayEnable: d.alipayEnable !== '0',
    alipayLabel: d.alipayLabel || '支付宝',
    alipayQr: d.alipayQr || '',
    listButtonText: d.rewardListText || '打赏者名单',
    listButtonDesc: d.rewardListDesc || '因为你们的支持让我意识到写文章的价值',
  };
  const subscribe: SubscribeCfg = {
    enable: d.subscribeEnable === '1',
    buttonText: d.subscribeButtonText || '订阅',
    dialogTitle: d.subscribeDialogTitle || '订阅博客更新',
    dialogDesc: d.subscribeDialogDesc || '输入您的邮箱，获取最新文章推送',
  };
  const copyright: CopyrightCfg = {
    showReward: d.showReward === '1',
    showSubscribe: d.showSubscribe === '1',
    showShare: d.showShare === '1',
  };
  return { reward, subscribe, copyright };
}

export function mountPostCopyright(root: HTMLElement): () => void {
  const { reward, subscribe, copyright } = readDataset(root);
  const timers: number[] = [];
  const cleanups: Array<() => void> = [];
  const q = <T extends Element>(sel: string) => root.querySelector<T>(sel);

  const rewardBtn = q<HTMLButtonElement>('[data-reward-btn]');
  const rewardPanel = q<HTMLElement>('[data-reward-panel]');
  const rewardMask = q<HTMLElement>('[data-reward-mask]');
  const subscribeBtn = q<HTMLButtonElement>('[data-sub-btn]');
  const subscribeDialog = q<HTMLElement>('[data-sub-dialog]');
  const subscribeMask = q<HTMLElement>('[data-sub-mask]');
  const shareBtn = q<HTMLButtonElement>('[data-share-btn]');
  const shareDialog = q<HTMLElement>('[data-share-dialog]');
  const shareMask = q<HTMLElement>('[data-share-mask]');

  const on = <T extends EventTarget>(el: T | null, type: string, fn: (e: Event) => void) => {
    if (!el) return;
    el.addEventListener(type, fn);
    cleanups.push(() => el.removeEventListener(type, fn));
  };

  // 打开/关闭必须成对处理面板与遮罩，否则关闭后遮罩残留导致页面无法操作。
  const closeReward = () => {
    if (rewardPanel) rewardPanel.hidden = true;
    if (rewardMask) rewardMask.hidden = true;
  };
  const closeSubscribe = () => {
    if (subscribeDialog) subscribeDialog.hidden = true;
    if (subscribeMask) subscribeMask.hidden = true;
  };
  const closeShare = () => {
    if (shareDialog) shareDialog.hidden = true;
    if (shareMask) shareMask.hidden = true;
  };

  /* ---------------- 打赏 ---------------- */
  if (copyright.showReward && reward.enable) {
    on(rewardBtn, 'click', (e) => {
      e.preventDefault();
      const open = rewardPanel ? rewardPanel.hidden : false;
      if (rewardPanel) rewardPanel.hidden = !open;
      if (rewardMask) rewardMask.hidden = !open;
    });
    on(rewardMask, 'click', closeReward);
    on(rewardPanel, 'click', (e) => { if (e.target === rewardPanel) closeReward(); });
    const rewardClose = q<HTMLButtonElement>('[data-reward-close]');
    if (rewardClose) on(rewardClose, 'click', closeReward);
  }

  /* ---------------- 订阅 ---------------- */
  let countdown = 0;
  const emailInput = q<HTMLInputElement>('[data-sub-email]');
  const codeInput = q<HTMLInputElement>('[data-sub-code]');
  const codeBtn = q<HTMLButtonElement>('[data-sub-send-code]');
  const submitBtn = q<HTMLButtonElement>('[data-sub-submit]');
  const subTip = q<HTMLElement>('[data-sub-tip]');

  const setTip = (text: string, ok = false) => {
    if (!subTip) return;
    subTip.textContent = text;
    subTip.dataset.ok = ok ? '1' : '0';
  };
  const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

  /**
   * 调 Captcha 组件的 verify() 拿人机验证参数；组件可能尚未 boot，等 captcha:ready。
   * 返回 null 表示用户取消或验证失败，调用方应中止请求。
   */
  const getCaptchaParams = async (): Promise<Record<string, string> | null> => {
    const capRoot = q<HTMLElement>('[data-captcha]');
    if (!capRoot) return {};
    const verifyFn = (capRoot as any).verify;
    if (typeof verifyFn === 'function') return await verifyFn();
    return await new Promise<Record<string, string> | null>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        capRoot.removeEventListener('captcha:ready', finish);
        window.clearTimeout(timer);
        const fn = (capRoot as any).verify;
        resolve(typeof fn === 'function' ? fn() : {});
      };
      const timer = window.setTimeout(finish, 3000);
      capRoot.addEventListener('captcha:ready', finish);
    });
  };

  const tickCountdown = () => {
    if (!codeBtn) return;
    if (countdown > 0) {
      codeBtn.disabled = true;
      codeBtn.textContent = `${countdown}s`;
      countdown -= 1;
      const t = window.setTimeout(tickCountdown, 1000);
      timers.push(t);
    } else {
      codeBtn.disabled = false;
      codeBtn.textContent = '发送验证码';
    }
  };

  on(subscribeBtn, 'click', (e) => {
    e.preventDefault();
    if (subscribe.enable) {
      if (emailInput) emailInput.value = '';
      if (codeInput) codeInput.value = '';
      countdown = 0;
      setTip('');
      if (codeBtn) { codeBtn.disabled = false; codeBtn.textContent = '发送验证码'; }
      if (subscribeDialog) subscribeDialog.hidden = false;
      if (subscribeMask) subscribeMask.hidden = false;
    } else {
      window.open('/rss.xml', '_blank');
    }
  });
  on(subscribeMask, 'click', closeSubscribe);
  // 点弹窗外的空白（layer 自身）关闭，等价于后端 overlay onClick
  on(subscribeDialog, 'click', (e) => { if (e.target === subscribeDialog) closeSubscribe(); });
  q('[data-sub-close]') && on(q('[data-sub-close]'), 'click', closeSubscribe);

  on(codeBtn, 'click', async () => {
    const email = emailInput?.value.trim() || '';
    if (!email) { setTip('请输入邮箱地址'); return; }
    if (!validEmail(email)) { setTip('请输入有效的邮箱地址'); return; }
    if (countdown > 0) return;
    if (codeBtn) codeBtn.disabled = true;
    try {
      const captcha = await getCaptchaParams();
      if (captcha === null) { setTip('请完成人机验证'); return; }
      const res = await fetch(apiUrl('/public/subscribe/code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, ...captcha }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.code === 200) {
        setTip('验证码已发送，请查收邮件', true);
        countdown = 60;
        tickCountdown();
      } else {
        setTip(json.message || '发送验证码失败，请稍后重试');
      }
    } catch {
      setTip('发送验证码失败，请稍后重试');
    } finally {
      if (countdown === 0 && codeBtn) codeBtn.disabled = false;
    }
  });

  on(submitBtn, 'click', async () => {
    const email = emailInput?.value.trim() || '';
    const code = codeInput?.value.trim() || '';
    if (!email) { setTip('请输入邮箱地址'); return; }
    if (!validEmail(email)) { setTip('请输入有效的邮箱地址'); return; }
    if (!code) { setTip('请输入验证码'); return; }
    if (submitBtn) submitBtn.disabled = true;
    try {
      const captcha = await getCaptchaParams();
      if (captcha === null) { setTip('请完成人机验证'); return; }
      const res = await fetch(apiUrl('/public/subscribe'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code, ...captcha }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.code === 200) {
        setTip('订阅成功！您将在新文章发布时收到邮件通知', true);
        closeSubscribe();
      } else {
        setTip(json.message || '订阅失败，请稍后重试');
      }
    } catch {
      setTip('订阅失败，请稍后重试');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  /* ---------------- 分享（canvas 海报）---------------- */
  const posterImg = q<HTMLImageElement>('[data-poster-img]');
  const posterLoading = q<HTMLElement>('[data-poster-loading]');
  const copyInput = q<HTMLInputElement>('[data-share-url]');
  const copyBtn = q<HTMLButtonElement>('[data-copy-link]');
  const downloadBtn = q<HTMLButtonElement>('[data-download-poster]');
  const shareWeibo = q<HTMLButtonElement>('[data-share-weibo]');
  const shareQQ = q<HTMLButtonElement>('[data-share-qq]');
  const shareQzone = q<HTMLButtonElement>('[data-share-qzone]');
  let posterDataUrl = '';
  let posterBusy = false;

  const articleTitle = root.dataset.shareTitle || document.title;
  const articleDesc = root.dataset.shareDesc || '';
  const articleUrl = window.location.href;
  const siteName = root.dataset.siteName || '';
  const siteSubtitle = root.dataset.siteSubtitle || '';
  const authorAvatar = root.dataset.authorAvatar || '';
  const coverImage = root.dataset.coverImage || '';

  const openShareDialog = async () => {
    if (shareDialog) shareDialog.hidden = false;
    if (shareMask) shareMask.hidden = false;
    if (copyInput) copyInput.value = articleUrl;
    if (posterBusy) return;
    posterBusy = true;
    if (shareBtn) shareBtn.disabled = true;
    if (posterLoading) posterLoading.hidden = false;
    if (posterImg) posterImg.hidden = true;
    try {
      posterDataUrl = await drawPoster({
        title: articleTitle,
        description: articleDesc,
        author: root.dataset.author || siteName,
        authorAvatar,
        siteName,
        siteSubtitle,
        articleUrl,
        coverImage,
      });
      if (posterImg) { posterImg.src = posterDataUrl; posterImg.hidden = false; }
      if (downloadBtn) downloadBtn.disabled = false;
    } catch (e) {
      console.error('生成海报失败', e);
      if (posterLoading) posterLoading.textContent = '海报生成失败，请稍后重试';
    } finally {
      posterBusy = false;
      if (shareBtn) shareBtn.disabled = false;
      if (posterLoading) posterLoading.hidden = true;
    }
  };

  on(shareBtn, 'click', (e) => { e.preventDefault(); void openShareDialog(); });
  on(shareMask, 'click', closeShare);
  on(shareDialog, 'click', (e) => { if (e.target === shareDialog) closeShare(); });
  q('[data-share-close]') && on(q('[data-share-close]'), 'click', closeShare);

  on(copyBtn, 'click', async () => {
    try {
      await navigator.clipboard.writeText(articleUrl);
      if (copyBtn) copyBtn.textContent = '已复制';
      const t = window.setTimeout(() => { if (copyBtn) copyBtn.textContent = '复制链接'; }, 1800);
      timers.push(t);
    } catch {
      if (copyInput) { copyInput.select(); document.execCommand('copy'); }
    }
  });

  const openShareUrl = (url: string) => window.open(url, '_blank', 'width=600,height=400');
  on(shareWeibo, 'click', () => openShareUrl(
    `https://service.weibo.com/share/share.php?url=${encodeURIComponent(articleUrl)}&title=${encodeURIComponent(articleTitle)}`
  ));
  on(shareQQ, 'click', () => openShareUrl(
    `https://connect.qq.com/widget/shareqq/index.html?url=${encodeURIComponent(articleUrl)}&title=${encodeURIComponent(articleTitle)}&summary=${encodeURIComponent(articleDesc)}`
  ));
  on(shareQzone, 'click', () => openShareUrl(
    `https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?url=${encodeURIComponent(articleUrl)}&title=${encodeURIComponent(articleTitle)}&summary=${encodeURIComponent(articleDesc)}`
  ));
  on(downloadBtn, 'click', () => {
    if (!posterDataUrl) return;
    const link = document.createElement('a');
    link.download = `${articleTitle || '文章'}_分享海报.png`;
    link.href = posterDataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  // 键盘 Esc 关闭所有弹层
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    closeReward();
    closeSubscribe();
    closeShare();
  };
  document.addEventListener('keydown', onKey);
  cleanups.push(() => document.removeEventListener('keydown', onKey));

  return () => {
    timers.forEach((t) => window.clearTimeout(t));
    cleanups.forEach((fn) => fn());
  };
}

/* ---------------- canvas 海报绘制（对齐后端 poster-generator）---------------- */
interface PosterConfig {
  title: string;
  description: string;
  author: string;
  authorAvatar: string;
  siteName: string;
  siteSubtitle: string;
  articleUrl: string;
  coverImage: string;
}

function isInlineImage(src: string): boolean {
  return src.startsWith('data:') || src.startsWith('blob:');
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Image load failed: ${url}`));
    img.src = url;
  });
}

/**
 * 与官方 poster-generator 一致：canvas 图片统一 fetch 成 Blob 再交给 img。
 * 跨域 / 会 302 到图床的地址优先走后端 /api/proxy/download 代理，避免图床未开放 CORS 污染 canvas；
 * 代理不可用时再按原地址直取。data URL（二维码）直接加载。
 */
function imageFetchCandidates(src: string): string[] {
  const trimmed = src.trim();
  if (!trimmed || isInlineImage(trimmed)) return [];
  let resolved: URL;
  try { resolved = new URL(trimmed, window.location.href); }
  catch { return [trimmed]; }
  if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return [trimmed];
  const list: string[] = [];
  const isCrossOrigin = resolved.origin !== window.location.origin;
  const isRedirecting = ['/api/f/', '/api/pro/f/', '/f/', '/needcache/', '/api/pro/images/']
    .some((p) => resolved.pathname.startsWith(p));
  if (resolved.pathname !== '/api/proxy/download' && (isCrossOrigin || isRedirecting)) {
    list.push(`/api/proxy/download?url=${encodeURIComponent(resolved.href)}`);
  }
  if (!isCrossOrigin) list.push(trimmed);
  else list.push(resolved.href);
  return list;
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const trimmed = src.trim();
  if (isInlineImage(trimmed)) return loadImageElement(trimmed);
  let lastError: unknown;
  for (const candidate of imageFetchCandidates(trimmed)) {
    try {
      const res = await fetch(candidate, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Image fetch failed: ${res.status}`);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      try { return await loadImageElement(blobUrl); }
      finally { URL.revokeObjectURL(blobUrl); }
    } catch (error) { lastError = error; }
  }
  throw lastError instanceof Error ? lastError : new Error(`Image load failed: ${trimmed}`);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines?: number): number {
  const chars = text.split('');
  let line = '';
  let cy = y;
  let count = 1;
  for (let i = 0; i < chars.length; i++) {
    const test = line + chars[i];
    if (ctx.measureText(test).width > maxWidth && i > 0) {
      ctx.fillText(line, x, cy);
      line = chars[i];
      count++;
      if (maxLines && count >= maxLines) {
        let last = line;
        while (ctx.measureText(last + '...').width > maxWidth && last.length > 0) last = last.slice(0, -1);
        ctx.fillText(last + '...', x, cy + lineHeight);
        return cy + lineHeight;
      }
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const t = text.trim();
  if (!t || maxWidth <= 0) return '';
  if (ctx.measureText(t).width <= maxWidth) return t;
  const ell = '...';
  let end = t.length;
  while (end > 0 && ctx.measureText(t.slice(0, end) + ell).width > maxWidth) end--;
  return end > 0 ? t.slice(0, end) + ell : '';
}

async function drawPoster(cfg: PosterConfig): Promise<string> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas context');
  const width = 750;
  const height = 1000;
  canvas.width = width;
  canvas.height = height;
  const primary = '#3b82f6';
  const textColor = '#1f2937';
  const secondary = '#6b7280';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // 封面区
  const coverHeight = 420;
  let coverY = 0;
  const fallbackCover = () => {
    const g = ctx.createLinearGradient(0, 0, width, coverHeight);
    g.addColorStop(0, primary);
    g.addColorStop(1, '#60a5fa');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, coverHeight);
    coverY = coverHeight;
  };
  // 封面与头像并行加载，避免两段慢链路串行叠加
  const coverSrc = cfg.coverImage.trim();
  const coverPromise = coverSrc ? loadImage(coverSrc).catch(() => null) : Promise.resolve(null);
  const avatarPromise = cfg.authorAvatar ? loadImage(cfg.authorAvatar).catch(() => null) : Promise.resolve(null);
  const cover = await coverPromise;
  if (cover) {
    const ar = cover.width / cover.height;
    const tar = width / coverHeight;
    let sx = 0, sy = 0, sw = cover.width, sh = cover.height;
    if (ar > tar) { sw = cover.height * tar; sx = (cover.width - sw) / 2; }
    else { sh = cover.width / tar; sy = (cover.height - sh) / 2; }
    ctx.drawImage(cover, sx, sy, sw, sh, 0, 0, width, coverHeight);
    coverY = coverHeight;
  } else {
    fallbackCover();
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, coverY, width, height - coverY);

  // 标题
  ctx.fillStyle = textColor;
  ctx.font = "bold 48px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const padding = 40;
  let titleY = coverY + 40;
  const maxW = width - padding * 2;
  titleY = wrapText(ctx, cfg.title, padding, titleY, maxW, 58) + 20;

  // 简介
  let descY = titleY;
  const lineY = height - 200;
  if (cfg.description) {
    descY += 50;
    ctx.fillStyle = secondary;
    ctx.font = "26px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    const lh = 38;
    const maxLines = Math.max(1, Math.floor((lineY - descY - 50) / lh));
    descY = wrapText(ctx, cfg.description, padding, descY, maxW, lh, maxLines) + 16;
  }

  // 分隔线
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padding, lineY);
  ctx.lineTo(width - padding, lineY);
  ctx.stroke();

  // 底部：头像 + 站点信息 + 二维码
  const qrSize = 120;
  const avatarSize = 50;
  const gap = 14;
  const sectionGap = 40;
  const sectionMaxW = width - padding * 2;
  ctx.font = "bold 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const siteName = cfg.siteName || cfg.author;
  const nameW = ctx.measureText(siteName).width;
  ctx.font = "18px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const subText = cfg.siteSubtitle.trim();
  const subW = subText ? ctx.measureText(subText).width : 0;
  const leftMaxW = Math.max(0, sectionMaxW - avatarSize - gap - sectionGap - qrSize);
  const leftW = Math.min(Math.max(nameW, subW), leftMaxW);
  const sectionW = avatarSize + gap + leftW + sectionGap + qrSize;
  const startX = Math.max(padding, (width - sectionW) / 2);
  const qrY = lineY + 20;
  const avatarX = startX;
  const baseAvatarY = qrY + (qrSize - avatarSize) / 2;
  const avatarY = baseAvatarY + 13;
  const qrX = startX + avatarSize + gap + leftW + sectionGap;

  // 头像（圆形）
  const avatar = await avatarPromise;
  if (avatar) {
    const cx = avatarX + avatarSize / 2;
    const cy = avatarY + avatarSize / 2;
    const r = avatarSize / 2;
    const iw = avatar.width, ih = avatar.height;
    const side = Math.min(iw, ih);
    const sx = (iw - side) / 2, sy = (ih - side) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatar, sx, sy, side, side, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 站点名 / 副标题
  const textX = avatarX + avatarSize + gap;
  const centerY = baseAvatarY + avatarSize / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = textColor;
  ctx.font = "bold 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.fillText(truncateText(ctx, siteName, leftW), textX, centerY - 6);
  if (subText) {
    ctx.fillStyle = secondary;
    ctx.font = "18px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(truncateText(ctx, subText, leftW), textX, centerY + 28);
  }

  // 二维码
  try {
    const qr = qrToDataUrl(cfg.articleUrl, qrSize);
    const qrImg = await loadImage(qr);
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  } catch (e) {
    console.error('二维码绘制失败', e);
    throw new Error('生成二维码失败');
  }
  ctx.fillStyle = secondary;
  ctx.font = "18px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  ctx.textAlign = 'center';
  ctx.fillText('扫码查看文章', qrX + qrSize / 2, qrY + qrSize + 12);

  return canvas.toDataURL('image/png', 1.0);
}
