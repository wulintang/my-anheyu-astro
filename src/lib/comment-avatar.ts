/**
 * 评论头像统一解析。
 *
 * 评论列表（AnheyuComments）与评论弹幕（dock）共用同一降级链，
 * 避免两处头像来源不一致导致弹幕头像裂开。
 * 降级顺序：用户自定义头像 → 博主头像(后台 USER_AVATAR) → 匿名 → QQ → Gravatar。
 */
export interface CommentAvatarConfig {
  gravatarUrl: string;
  gravatarDefault: string;
  adminAvatarUrl: string;
}

export function commentAvatarUrl(c: any, cfg: CommentAvatarConfig, size = 140): string {
  const base = String(cfg.gravatarUrl || '').replace(/\/$/, '');
  if (c.avatar_url) return c.avatar_url;
  if (c.is_admin_comment && cfg.adminAvatarUrl) return cfg.adminAvatarUrl;
  if (c.is_anonymous) return base ? `${base}/avatar/anonymous?s=${size}&d=mp&f=y` : '';
  if (c.qq_number) return `https://thirdqq.qlogo.cn/g?b=sdk&nk=${c.qq_number}&s=${size}`;
  if (c.email_md5 && base) {
    return `${base}/avatar/${c.email_md5}?s=${size}&d=${encodeURIComponent(cfg.gravatarDefault || '')}`;
  }
  return '';
}
