import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {
  createExpressApp,
  escapeHtml,
  resolvePublicBaseUrl,
} from './server/createApp.ts';
import {startSiteUpdateScheduler} from './server/routes/siteUpdates.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = createExpressApp();

  if (!IS_PROD) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        etag: true,
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (/\/assets\/[^/]+\.(js|css|woff2?|ttf|eot)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(png|jpe?g|webp|svg|ico|gif)$/i.test(normalized)) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=604800, stale-while-revalidate=2592000'
            );
          }
        },
      })
    );
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) {
        res.status(404).send('Build output not found.');
        return;
      }
      const rawHtml = fs.readFileSync(indexPath, 'utf8');
      const baseUrl = resolvePublicBaseUrl(req);
      const reqPath = req.path || '/';
      const firstSeg = reqPath.replace(/^\/+/, '').split('/')[0]?.toLowerCase() || '';

      const metaMap: Record<string, {title: string; description: string; noIndex?: boolean}> = {
        communities: {
          title: 'Communities — Join Tech & Builder Groups | Kevord',
          description:
            'Explore public and invite-only developer, security, design, and systems communities on Kevord.',
        },
        courses: {
          title: 'Courses — Learn From Verified Instructors | Kevord',
          description:
            'Browse hands-on frontend, cloud, security, and systems engineering courses led by verified instructors on Kevord.',
        },
        opportunities: {
          title: 'Opportunities — Remote Jobs & Projects | Kevord',
          description:
            'Find verified remote jobs, fixed-price projects, and hourly roles matching your skills on Kevord.',
        },
        jobs: {
          title: 'Opportunities — Remote Jobs & Projects | Kevord',
          description:
            'Find verified remote jobs, fixed-price projects, and hourly roles matching your skills on Kevord.',
        },
        supporters: {
          title: 'Supporters — Verified Talent & Owners Network | Kevord',
          description:
            'Connect with verified professionals, instructors, and community members across the Kevord network.',
        },
        'e-passport': {
          title: 'E-Passport — Silver & Golden Verification | Kevord',
          description:
            'Apply for a verified Silver or Golden E-Passport to unlock hiring, opportunities, and trusted badges on Kevord.',
        },
        profile: {
          title: 'Member Profile | Kevord',
          description:
            'View verified skills, experience, certificates, and E-Passport status on Kevord.',
        },
        search: {
          title: 'Search Kevord | Kevord',
          description:
            'Search posts, communities, courses, opportunities, and verified members across Kevord.',
        },
        requests: {
          title: 'E-Passport Requests | Kevord',
          description: 'Owner management view for E-Passport verification requests.',
          noIndex: true,
        },
        updates: {
          title: 'Website Updates & Releases | Kevord',
          description:
            'Owner management view for immutable release history and scheduling.',
          noIndex: true,
        },
        settings: {
          title: 'Account Settings | Kevord',
          description:
            'Manage your Kevord account privacy, notifications, and security settings.',
          noIndex: true,
        },
        official: {
          title: 'KEVORD Official — Updates, News & Support | Kevord',
          description:
            'Official platform updates, announcements, events, community guidelines, and direct support from Kevord.',
        },
        marketplace: {
          title: 'Marketplace — Jobs, Freelance & Services | Kevord',
          description:
            'Discover verified jobs, freelance projects, and professional services on Kevord Marketplace.',
        },
        collaboration: {
          title: 'Collaboration — Projects & Team Workspaces | Kevord',
          description:
            'Explore active collaborations, manage projects, coordinate tasks, and review team invitations on Kevord.',
        },
        events: {
          title: 'Events — Live Sessions & Meetups | Kevord',
          description:
            'Join official workshops, community sessions, and builder meetups across Kevord.',
        },
        'skill-exchange': {
          title: 'Skill Exchange — Peer Mentorship & Swaps | Kevord',
          description:
            'Trade expertise with verified professionals across design, engineering, cloud, and product disciplines.',
        },
        organizations: {
          title: 'Organizations — Teams, Labs & Companies | Kevord',
          description:
            'Discover verified teams, open-source labs, and organizations building on Kevord.',
        },
        credentials: {
          title: 'Credentials & Achievements | Kevord',
          description:
            'Manage verified certificates, skill checks, badges, challenges, and recognition milestones.',
        },
        saved: {
          title: 'Saved Items | Kevord',
          description: 'Your saved opportunities, services, events, projects, and organizations.',
          noIndex: true,
        },
      };

      const selected = metaMap[firstSeg];
      if (!selected) {
        res.type('html').send(rawHtml);
        return;
      }

      const canonicalUrl = `${baseUrl}${reqPath}`;
      const injected = rawHtml
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(selected.title)}</title>`)
        .replace(
          /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="description" content="${escapeHtml(selected.description)}" />`
        )
        .replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:title" content="${escapeHtml(selected.title)}" />`
        )
        .replace(
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:description" content="${escapeHtml(selected.description)}" />`
        )
        .replace(
          /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="robots" content="${selected.noIndex ? 'noindex, nofollow' : 'index, follow'}" />`
        )
        .replace(
          /<\/head>/i,
          `  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />\n  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />\n</head>`
        );

      res.type('html').send(injected);
    });
  }

  startSiteUpdateScheduler();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Axion server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Axion server:', err);
  process.exit(1);
});
