// ── 全局站点配置 ──
// fork 后只需改这个文件，整个站点自动更新

export const site = {
  // 网站名称（导航栏 logo、页脚、页面标题后缀、SEO）
  name: 'sky\'s life blog',

  // 默认页面标题（未指定 title 时的后备值）
  defaultTitle: 'sky\'s life blog',

  // SEO 站点描述（meta description）
  description: '写一些科研之外的东西',

  // ── SEO：分享与链接 ──
  url: 'https://ruijieking.github.io/',            // 站点域名（必须带 https://，SEO/canonical/sitemap 依赖它）
  ogImage: '/og.png',                           // 社交分享预览图（public/og.png，建议 1200×630）
  ogSiteName: 'sky\'s life blog',                      // 分享卡片上显示的站点名

  // 作者信息
  author: {
    name: 'sky',
    location: 'Los Angeles, CA',
  },

  // 关于页面的介绍文字
  about: '科研以外的生活',

  // 导航栏（href + 显示文字，数组顺序即显示顺序）
  nav: [
    { href: '/talk', label: '简单小句子' },
    { href: '/blog', label: '文章' },
    { href: '/archive', label: '归档' },
    { href: '/photo', label: '照片' },
    { href: '/about', label: '关于我' },
  ],
};
