# Axion — Complete Website Design & Architecture Specification (`design.md`)

This document describes every aspect of the **Axion** frontend web application: visual design tokens, typography, borders/radii/shadows, layout geometry, every navigation screen, every interactive component, client-side data models, persistence, and the built-in full-source download mechanism.

---

## 1. Overview & Tech Stack

- **Application Name**: Axion
- **Tagline / Domain**: Learning, Jobs & Community Dashboard Platform for Software, Cloud, and Product Engineers
- **Architecture**: Frontend-only single-page application (no backend server)
- **Framework**: React 19 (`react`, `react-dom`) with TypeScript (`typescript`)
- **Build Tool**: Vite 8 (`vite`, `@vitejs/plugin-react`)
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`, `@import "tailwindcss";` in `src/index.css`)
- **Icons**: `lucide-react` (18px outline icons in sidebar, 13–18px functional icons in controls)
- **Client-Side Archive Export**: `jszip` + custom Vite virtual module (`virtual:project-files` in `vite.config.ts`)
- **Persistence**: Browser `localStorage` under key `axion_dashboard_state_v1`

---

## 2. Visual Design System

### 2.1 Theme Philosophy
- Light-mode only; no dark mode, no gradients.
- Flat, airy, professional workspace with white surface cards resting on a pale lavender-grey canvas (`#F6F5FA`).
- **Violet** is the sole brand/accent color family across actions, headings, active states, charts, and progress indicators.
- Green (`#DCFCE7` / `#166534`) is reserved strictly for verification and availability status badges (`Available`, `Verified`).

### 2.2 Color Palette

| Token / Purpose | Hex / Value | CSS Variable (`src/index.css`) | Usage |
| :--- | :--- | :--- | :--- |
| **Primary Violet** | `#6D28D9` | `--color-violet-primary` | Primary buttons, active filter pills, text links (`Like`, `Comment`, `Share`), billing bar chart bars, progress bar fill, notification dot, verified checkmark badge, switch active track |
| **Deep Violet** | `#4C1D95` | `--color-violet-deep` | Page titles, section/card headings, stat numbers, e-Passport background, active sidebar text, wordmark, button text on white/soft lavender |
| **Accent Violet** | `#5B21B6` | `--color-violet-accent` | Decorative cut-off circle and soft geometric background shapes inside the e-Passport card; hover state for primary buttons |
| **Lavender** | `#C4B5FD` | `--color-lavender` | Circular user/peer avatars, Profile header cover banner, e-Passport `VERIFIED` badge background |
| **Light Lavender** | `#DDD6FE` | `--color-lavender-light` | Course cover placeholders (shade 0), Welcome banner 1px border, subtle cover circles, hover background for soft pills |
| **Soft Lavender** | `#EDE9FE` | `--color-lavender-soft` | Active sidebar item background, inactive filter pills, skill chips, post tag pills, community creator pills, welcome banner background, progress bar track |
| **Page Background** | `#F6F5FA` | `--color-page-bg` | Root `<html>`/`<body>` canvas, certificate tiles background, nested reply/file explorer surface |
| **Surface White** | `#FFFFFF` | `--color-surface` | Sidebar, cards, inputs, search bars, secondary buttons, assistant chat bubbles, modals |
| **Hairline Border** | `#E7E6EB` | `--color-border-hairline` | 1px solid border on sidebar right edge, all white cards, inputs, dividers, certificate tiles |
| **Body Text** | `#1F2937` | `--color-ink-body` | Primary body copy, post author names, list descriptions, input values |
| **Menu Text** | `#4B5563` | `--color-ink-menu` | Inactive sidebar menu labels, subtitle prose, secondary labels |
| **Muted Text** | `#6B7280` | `--color-ink-muted` | Timestamps, role subtitles, counts, chart month labels, location meta |
| **Placeholder Text** | `#757575` | `--color-ink-placeholder` | Search and form input placeholder text |
| **Success Badge BG** | `#DCFCE7` | `--color-success-bg` | Background for `Open to work` and `Verified` badges |
| **Success Badge Text** | `#166534` | `--color-success-text` | Text for `Open to work` and `Verified` badges |

### 2.3 Typography
Loaded via Google Fonts in `index.html`:
- **Headings & Display**: `Poppins` (`500`, `600`)
- **Body & Controls**: `Inter` (`400`, `500`, `600`)

Type Scale:
- **Page title (`h1`)**: `26px`, `Poppins`, weight `600`, color `#4C1D95`
- **Banner greeting & Profile / Passport name**: `22px`, `Poppins`, weight `500`
- **Stat numbers (`Billing`, `Passport`)**: `26px` (Billing) / `18px` (Passport), `Poppins`, weight `600`, `tabular-nums`
- **Card headings**: `15px`, `Poppins`, weight `600`, color `#4C1D95`
- **Body prose**: `14px`, `Inter`, line-height `1.45`, color `#1F2937`
- **Post author name**: `14px`, `Inter`, weight `600`, color `#1F2937`
- **Meta text**: `12px`, `Inter`, color `#6B7280`
- **Buttons and pills**: `12px–14px`, `Inter`, weight `600`
- **Case rule**: Sentence case everywhere except small uppercase micro-labels (`VERIFIED`, `PASSPORT HOLDER`, `ID`) on the e-Passport card.

### 2.4 Borders, Radii, and Shadows
- **Border**: `1px solid #E7E6EB` on every white card, input, certificate tile, and sidebar right edge.
- **Card Radius**: `16px` (`rounded-[16px]`)
- **Passport Card Radius**: `16px`, **no border**, stronger violet-tinted shadow (`0 12px 28px rgba(76, 29, 149, 0.22)`)
- **Certificate Tile Radius**: `14px`
- **Inputs & Search Radius**: `12px`
- **User Box Radius**: `12px`
- **Buttons, Active Menu Item & Passport Score Boxes Radius**: `10px`
- **Pills, Tags, Badges & Floating Action Button**: `999px` (`rounded-full`)
- **Avatars**: Circle (`rounded-full`)
- **Standard Card Shadow**: `0 2px 6px rgba(30, 20, 70, 0.05)` (`--shadow-card`)
- **Floating Action Button Shadow**: `0 8px 20px rgba(109, 40, 217, 0.28)` (`--shadow-fab`)

### 2.5 Scrollbar & Layout Stability (`src/index.css`)
- **Zero Horizontal Shift**: `html` uses `scrollbar-gutter: stable` so toggling between shorter screens (`Axion AI`, `Community`) and scrollable screens (`My Profile`, `Home`) never shifts centered content to the left.
- **Unified Narrow Violet Scrollbar**: Applies consistently across both the page viewport and nested scrollable containers (such as the `272px` comments drawer) via `*::-webkit-scrollbar` (`6px` width/height), hidden `*::-webkit-scrollbar-button` arrows, light purple `#EDE9FE` rounded track (`border-radius: 9999px`), `#C4B5FD` rounded thumb, and `#6D28D9` hover thumb.

---

## 3. Global Layout Shell & Navigation

### 3.1 Desktop & Responsive Behavior
- **Sidebar (`src/components/Sidebar.tsx`)**:
  - Fixed left panel `232px` wide when expanded (`lg:w-[232px]`) and collapses smoothly to a `76px` icon-only rail (`lg:w-[76px]`) when closed on desktop (`lg:fixed lg:inset-y-0 lg:left-0`), white `#FFFFFF` background, `1px solid #E7E6EB` right border.
  - On viewports `< 1024px` (`lg`), opens as a slide-over drawer triggered by the top-left menu button.
  - **Top Brand Mark (`src/components/BrandLogo.tsx`) & Border-Mounted Collapse Toggle**:
    - Empty rounded square placeholder box (`30px × 30px`, `9px` radius, `1.75px solid #C4B5FD`, `#EDE9FE/60` fill) paired with the `Axion` wordmark in `Poppins` `22px` `600` (no toggle button beside the logo/name).
    - A `28px × 28px` circular collapse/expand button (`ChevronLeft` / `ChevronRight`, white `#FFFFFF`, `1px solid #E7E6EB`) sits directly over the vertical right border line of the sidebar (`top-6 -right-[14px]`). Clicking it collapses the sidebar to the left (`76px` icon-only rail) so users can still navigate by clicking any icon, and clicking it again re-opens the full `232px` sidebar.
  - **Menu Items** (`40px` height, `10px` border radius, `18px` outline Lucide icon + `14px` label when expanded, centered icon with tooltip when collapsed):
    1. `Home` (`home`) — default active view
    2. `Search` (`search`)
    3. `Community` (`community`, `MessagesSquare` icon)
    4. `Courses` (`courses`)
    5. `Jobs` (`jobs`)
    6. `Supporters` (`supporters`, `Users` people icon)
    7. `Billing` (`billing`)
    8. `Settings` (`settings`, `Settings` gear icon)
  - *(Note: `My Profile` is intentionally omitted from the navigation list and accessed directly via the bottom profile item.)*
  - **Active State**: `#EDE9FE` background, `#4C1D95` `600` text and icon.
  - **Sidebar Footer**:
    - **Download Files Button**: Matches the navigation item style (`40px` high, `10px` radius, no outer border box; highlights with `#EDE9FE` when `DownloadFilesModal` is open). Shows `Download` icon + `Download files` + file count when expanded, and centered `Download` icon when collapsed.
    - **Clickable Profile Item**:
      - When **expanded**: pale `#F6F5FA` card (`1px solid #E7E6EB`, `12px` radius; `#EDE9FE` / `#C4B5FD` when active) with `36px` circular `ML` avatar + carved status circle, `Maya Lin`, and primary role subtitle.
      - When **collapsed**: renders ONLY the centered `32px` circular `ML` avatar + carved status circle inside a borderless `44px` `10px`-radius button (matching the other sidebar icons, with no outer box), gaining the `#EDE9FE` active highlight div when `My Profile` is selected. Clicking it navigates to `My Profile`.

### 3.2 Main Content Area & Top Bar (`src/components/TopBar.tsx`)
- Main area offset dynamically on the left (`lg:pl-[232px]` expanded, `lg:pl-[76px]` collapsed) and on the right (`lg:pr-[290px] xl:pr-[300px]`) on **`Home`** where the fixed white right sidebar is mounted, with smooth `200ms` transitions. Inner container `max-w-[1200px]` with `p-5 sm:p-8` padding.
- **Top Bar Visibility**:
  - Rendered inside `<main>` (always outside the fixed white right sidebar) on **`Home`**, **`Search`**, **`Community`**, **`Courses`**, **`Jobs`**, and **`Supporters`**.
  - **Removed** on **`My Profile`**, **`Settings`**, and **`Billing`** (only a `< lg` mobile hamburger button is shown on smaller viewports).
- **Top Bar Controls** (page titles, top-right export button, and top-right profile avatar are omitted):
  - Mobile drawer button (`40px × 40px`, visible on `< lg`).
  - **Search Bar**: Full-width (`flex-1`) `40px`-high input (`rounded-[12px]`, placeholder `"Search people, courses, jobs"`) across `Home`, `Search`, `Community`, `Courses`, `Jobs`, and `Supporters`. Typing switches to and filters the `Search` view live.
  - **Filter Button (right side of search bar)**: `40px`-high button (`SlidersHorizontal` icon + `"Filter"` or active `"Filter: <Scope>"` label) opening a popover menu (`All`, `Courses`, `Jobs`, `Posts`, `Communities`, `Supporters`) synced directly with `SearchView`.
  - **Notification Bell**: `40px × 40px` circular button right next to the Filter button with small `#6D28D9` unread dot; clicking opens a popover listing notifications with `Mark all read` and click-to-navigate actions.

### 3.3 Fixed White Right Sidebar (`src/components/RightSidebar.tsx`)
- Mounted exclusively on **`Home`** as a fixed full-height white panel (`lg:fixed lg:inset-y-0 lg:right-0 lg:w-[290px] xl:w-[300px]`, `bg-white`, `1px solid #E7E6EB` left border) matching the left sidebar aesthetic (removed from `My Profile`).
- Renders the full-height calm **Axion e-Passport** card (`lg:h-full`) with the flexible `INTRODUCTION` block filling cleanly down to the `"Verification link"` button.

---

## 4. Screens & Components Breakdown

### 4.1 Home (`src/components/HomeView.tsx` & `src/components/PostCard.tsx`)
- **Layout**: Flexible main feed column paired with the fixed white `RightSidebar` on desktop (`lg+`), and a stacked `PassportCard` below the feed on `< lg`. Leads directly into feed filter pills (`Latest`, `Top this week`, `Following`) with no welcome summary banner.
- **Feed Filter Pills**: `Latest`, `Top this week`, `Following`. Active pill `#6D28D9` with white text; inactive `#EDE9FE` with `#6D28D9` text.
- **Post Cards (`src/components/PostCard.tsx`)**: White card (`18px` padding, `16px` radius, `1px solid #E7E6EB`).
  - Header: `40px` circular `#C4B5FD` avatar with initials, clickable `14px/600` author name (opens that user's full Profile dossier; comment and reply author names are also clickable), `12px` muted role + date, and `#EDE9FE` category tag pill (`Guide`, `Tip`, `Question`, `Achievement`, `News`).
  - Body: `14px` text at `1.45` line-height, plus optional uploaded image or video media attachment (`NewPostModal` provides a `<select>` category dropdown and image/video file upload).
  - `1px solid #E7E6EB` divider.
  - Footer: Interactive **Like** (`Heart` with `#EDE9FE` active light-purple background and solid red `#EF4444` heart when liked, or transparent default with `#EDE9FE` hover and `#6D28D9` stroke when unliked) and **Comment** (`MessageCircle`) buttons on the left with compact formatted counts (`2K`, `4.7K`, `3M`, `7.8M`, `3B`, `3.2B` via `src/utils/formatCount.ts`) displayed **directly beside each symbol** (Share button removed).
  - **Flat ID-Tagged Comments & Scoped Show Replies Pop-up Window**: Clicking `MessageCircle` opens the comments section showing **6 comments** at a time (`max-h-[300px] overflow-y-auto`) with a plain `"Show more"` button underneath to reveal **6 more comments** per click. Every comment displays the author's Axion ID (`AX-31048`) and a left-aligned footer with `16px` **Like** (`Heart` + compact count beside it, `#EDE9FE` active bg + red heart when liked) and **Reply** (`CornerDownRight` + compact reply count beside it) buttons. Clicking Reply pre-fills `@<USER_ID> ` in the composer and submits quietly without auto-opening a popup. The `"Show replies (N)"` button (formatted in `K`/`M`/`B`) is displayed **only** to the comment owner or anyone directly replied to (`@AX-...`) inside that comment; clicking it opens a **Pop-up Modal Window** showing the parent comment context, all `@ID`-tagged replies, and an inline reply composer.
  - Displays 10 posts initially with a `"Show more"` pagination button (`+10` per click).
- **Fixed White Right Sidebar (`Home` widget)**:
  - **Calm Full-Height Axion e-Passport (`src/components/PassportCard.tsx`)**: Styled as a soft pale-lavender/white official digital passport (`#F8F7FC` body with `1px solid #DDD6FE` border, soft card shadow, `lg:h-full`). Features a custom uploaded banner or clean muted `#EDE9FE` guilloché security wave banner, a seam row where the circular profile avatar (uploaded photo or initials `ML`, with the Discord-style carved status circle beside it: green for Online/Default, blue for Available, golden for Hiring, and grey `#9CA3AF` when Offline while preserving the underlying badge) and the `VERIFIED` / `UNVERIFIED` badge sit half-overlapping the banner boundary, structured fields ordered cleanly as **PASSPORT HOLDER** -> **PASSPORT NO.** (dark `#1F2937` matching Passport Holder) -> **ISSUED IN** -> **INTRODUCTION** (flexibly filling remaining height), and a `#6D28D9` `"Verification link"` button at the bottom.
- **Floating Action Button**: Fixed bottom-right `#6D28D9` circular **`+`** icon button (`48px × 48px`, `rounded-full`) offset clear of the fixed white right sidebar (`lg:right-[314px] xl:right-[324px]`), opening `NewPostModal`.

### 4.2 My Profile (`src/components/ProfileView.tsx`) & Edit Profile (`src/components/Modals.tsx`)
- **Full-Width e-Passport Layout (`w-full`, no right sidebar)**: Spans the full `max-w-[1200px]` content width matching Settings, Billing, Supporters, Community, Jobs, Courses, and Search. Framed in the calm `#F8F7FC` / `#DDD6FE` passport aesthetic with a top banner (uploaded image or guilloché security wave) containing icon-only **`Verification link`** (`Link2`) and **`Edit profile`** (`Pencil`) buttons (or **`Add supporter`** / **`Remove`** plus a **`Back`** button when viewing another user's profile), a seam row with the half-overlapping `80px` circular avatar (uploaded photo or initials) + Discord-style carved status circle beside the icon (green = Online/`Default`, blue = `Available`, golden = `Hiring`, grey `#9CA3AF` = `Offline` while keeping the underlying badge) and **`VERIFIED`/`UNVERIFIED`** pill (no `Available` pill button), and bordered white passport biodata cells (**`PASSPORT HOLDER`**, **`PASSPORT NO.`** in `#1F2937`, **`ISSUED IN`**, **`SUPPORTERS` `500+ supporters`**, and **`SPECIALTY`**).
- **Vertical Dossier Flow**:
  1. **Introduction**: Professional bio summary.
  2. **Experience** *(under Introduction, clean text heading without icon)*: Card-row entries with company initials badge, role title, company name, and calendar period badge. Gains a vertical scrollbar (`max-h-[246px] overflow-y-auto`) when there are more than **3** items.
  3. **Certificates** *(under Experience, clean text heading without icon)*: Header displays total certificate count at top right; card-row entries with issuer initials badge matching Experience, certificate title, and right-aligned issuer + date badge (`Axion Oct 2026`), without `"Verified"` text. Gains a vertical scrollbar (`max-h-[246px] overflow-y-auto`) when there are more than **3** items.
  4. **Projects** *(under Certificates, clean text heading without icon)*: Header displays total project count at top right; 3-column grid of engineering project cards featuring title, year, summary, and technology stack pills. Gains a vertical scrollbar (`max-h-[380px] overflow-y-auto`) when there are more than **6** items.
  5. **Skills** *(under Projects, clean text heading without icon)*: Header displays total skill count at top right; `#EDE9FE` skill chips show skill names only with no numeric scores.
- **Edit Profile Modal**: Features left-side navigation (`Basic`, `Skills`, `Experience`, `Certificates`, `Projects`). `Basic` edits Profile photo, Banner, Name, Headline, Location, Introduction, Badge (`Default`, `Available`, `Hiring` in that order — `Default` maps to green when online, `Available` to blue, `Hiring` to golden), and Presence (`Online` / `Offline`). The remaining tabs add, edit, or remove Skills, Experience, Certificates, and Projects.

### 4.3 Search (`src/components/SearchView.tsx`)
- Uses the global full-width search bar and Filter button in `TopBar` (no duplicate search input inside the page).
- Displays scope filter pills (`All`, `Posts`, `Courses`, `Jobs`, `Communities`, `Supporters`) synced with the Top Bar filter popover.
- **Person Post Search & 10-by-10 Pagination**: Typing a person's name sorts their posts chronologically and shows their **10 most recent posts** first (`showing 10 of 24`) using `<PostCard />` (purple-themed like buttons turning red when liked, `likes | comments` counters, `272px` scrollable threaded comments). Clicking the **"Show more"** button at the bottom loads **10 more posts** from that person each time until all posts are displayed.
- Also displays matching courses, jobs, communities, and supporters with inline `Enroll Now`, `Apply`, `Add`/`Remove`, and clickable user profile links, plus an empty state with a `Clear search` reset button.

### 4.4 Community (`src/components/CommunityView.tsx`)
- Leads directly into the two-column grid of editorial community cards (`Frontend Guild`, `Systems & Cloud`) with no introductory subtitle banner.
- Each card contains a `64px` circular `#C4B5FD` initials avatar, group name in `#4C1D95` `Poppins`, member/activity metadata, `"Created by Axion"` pill, group description, clickable `"Recent discussions"` items (opening `DiscussionModal`), and `"Membership is managed by the Axion team."` footnote.

### 4.5 Courses (`src/components/CoursesView.tsx`)
- Leads directly into category filter pills (`All`, `Frontend`, `Cloud`, `Security`, `Systems`) with no introductory subtitle banner.
- 3-column grid (`md:grid-cols-2 xl:grid-cols-3`) of 6 courses.
- Each card has an `86px` `12px`-radius cover block alternating `#DDD6FE`, `#C4B5FD`, and `#EDE9FE`, title, muted instructor line, 2 soft lavender pills (difficulty level and live seats left), bold `#4C1D95` price on the left, and `"Enroll Now"` / `"Enrolled"` toggle button on the right.

### 4.6 Jobs (`src/components/JobsView.tsx`)
- Filter pills row (`All`, `Remote`, `Fixed price`, `Hourly`, `Matches my skills`) on the left, paired with a **`+`** button on the far right when the user's badge is set to **`Hiring`** (opening `AddJobModal` to post new jobs).
- Full-width job row cards with title, muted company/country/time line, skill/type pills on the left, and bold `#4C1D95` rate above **`Show details`** (opening `JobDetailsModal` with full role overview, responsibilities, requirements, compensation, and skills) and **`Apply`** / **`Applied`** buttons on the right.
- **Application Eligibility**: Users with **`Default`** or **`Available`** badges can apply **only when their e-Passport is verified** (at least one verified certificate); unverified users and **`Hiring`** users see disabled Apply controls with clear inline/tooltip guidance.

### 4.7 Supporters (`src/components/SupportersView.tsx`)
- Right-aligned filter pills (`All`, `Supporters`, `My supporters`) with no local filter input (supporters search is handled via the Top Bar `Supporters` filter).
- On **`All`**, displays up to **9** cards in the **`Recommended`** section and up to **9** cards in the **`Supporters`** section, with each section's count pill (`20`, `12`, etc.) positioned directly beside its heading text. Clicking **`Show more`** beneath either section switches to the **`Supporters`** or **`My supporters`** tab respectively and expands by **9 more** (`18`, `+9` per subsequent click).
- **Supporter Card Design**: Features a clean `#EDE9FE` guilloché mini-header, a half-overlapping `56px` circular avatar with Discord-style carved status circle, a white-framed **`Add`** / **`Remove`** action button sitting half on the banner edge, full-width clickable name & role text, single-line location + mutual supporter count (`Austin, TX · 11 mutual`), and hairline-bordered `#F6F5FA` skill tags. Clicking any user's name opens their full e-Passport Profile (`ProfileView`).

### 4.8 Billing (`src/components/BillingView.tsx`)
- **Top Stat Row**: 3 equal cards (`Total earnings` `$2,480`, `Available balance` `$1,140`, `Pending` `$320`) in `26px` `Poppins` `#4C1D95` `tabular-nums`.
- **Actions**: `"Deposit"` primary button and `"Withdraw"` secondary button opening `BillingActionModal`.
- **Middle Row**:
  - `Earnings, last 6 months`: White card with 6 solid `#6D28D9` bars (`8px` top-left/top-right radius, square bottom, tallest `128px`, no gridlines or axes, hover tooltip, muted month labels `Jul`–`Dec`).
  - `Withdraw to` (`300px` column): Selectable payout method list (`Bank account (US Checking ••4821)`, `Wise Business`).
- **Recent activity**: White card with `1px solid #E7E6EB` row dividers, description left, muted date, bold right-aligned tabular amount (`+$450`, `-$300`).

### 4.9 Settings (`src/components/SettingsView.tsx`)
- Full-width layout (`w-full`) matching the main content container.
- Account overview card showing holder name and Passport ID.
- Profile badge & presence card with **`Default`** (1st), **`Available`** (middle), and **`Hiring`** (3rd) badge selector plus **`Online` / `Offline`** toggle (offline turns the status circle grey while retaining the user's badge).
- Preferences & privacy card with interactive violet toggle switches (`Weekly community digest`, `Live session reminders`, `Skill-matched role alerts`, `Public e-Passport verification`, `Recruiter visibility`).
- Website source files export card with `"Download all files"` button.
- Reset workspace data card restoring default `localStorage` seed state.

---

## 5. Full Website Source Download Architecture

To allow downloading **each and every file of the website** purely from the frontend:

1. **Build-Time File Collector (`vite.config.ts`)**:
   - The `projectFilesVirtualPlugin` Vite plugin walks the project directory (excluding `node_modules`, `dist`, `.git`, `.aistudio`, and `public/assets`) and collects every `.ts`, `.tsx`, `.css`, `.html`, `.json`, `.md`, `.js`, `.jsx`, `.example`, and `.gitignore` file into a sorted list `{ path, content, size }[]`.
   - Exposed to the client bundle as `import { projectFiles } from 'virtual:project-files'` (typed in `src/vite-env.d.ts`).
2. **Download Modal (`src/components/DownloadFilesModal.tsx`)**:
   - Accessible from the Sidebar (`Download files` button) and Settings (`Download all files` button).
   - **Download All Files (.zip)**: Uses `JSZip` to bundle all collected project files preserving their exact folder hierarchy into `axion-website-files.zip` and triggers browser download.
   - **Individual File Download & Preview**: Lets the user search/filter files, inspect full source code in a preview pane, and download any individual file directly.

---

## 6. Project File Inventory

| File Path | Responsibility |
| :--- | :--- |
| `index.html` | Document entry point, SEO/OG metadata, Google Fonts (`Poppins` & `Inter`) |
| `metadata.json` | Application metadata (`Axion`) |
| `package.json` | NPM scripts and dependencies (`react`, `lucide-react`, `jszip`, `tailwindcss`, `vite`, `typescript`) |
| `tsconfig.json` | TypeScript compiler options |
| `vite.config.ts` | Vite configuration + `projectFilesVirtualPlugin` (`virtual:project-files`) |
| `design.md` | Complete living specification of the website |
| `src/main.tsx` | React root mount |
| `src/index.css` | Tailwind CSS v4 import, `@theme` design tokens, `scrollbar-gutter: stable`, unified `6px` arrowless `#EDE9FE`-track violet scrollbar, focus outlines |
| `src/vite-env.d.ts` | Vite and `virtual:project-files` TypeScript ambient declarations |
| `src/types.ts` | All domain TypeScript interfaces and union types (`NavTab`, `SearchScope`, etc.) |
| `src/utils/formatCount.ts` | Compact count formatter converting counts into `K`, `M`, and `B` notation (`2K`, `4.7K`, `3M`, `7.8M`, `3B`, `3.2B`) |
| `src/utils/profileBadge.ts` | Profile status circle metadata (`None`/green online, `Available`/blue, `Hiring`/golden) |
| `src/utils/userDirectory.ts` | Builds complete e-Passport `UserProfile` dossiers when clicking any user's name |
| `src/data/mockData.ts` | Original Axion seed data for profile, posts, communities, courses, jobs, billing, AI, settings |
| `src/App.tsx` | Root application state, left & right sidebar offsets, conditional TopBar visibility, `searchScope` sync, modals, `localStorage` persistence |
| `src/components/BrandLogo.tsx` | Empty rounded square logo placeholder box & `Axion` wordmark |
| `src/components/PassportCard.tsx` | Calm pale-lavender/white Axion e-Passport with clean guilloché banner, avatar + status circle, Verified/Unverified pill, and Passport Holder/No./Issued In/Intro fields |
| `src/components/Sidebar.tsx` | Collapsible (`232px` <-> `76px` icon-only) left sidebar navigation, mobile drawer, download trigger, clickable profile box with status circle |
| `src/components/RightSidebar.tsx` | Fixed white right sidebar (`290px`/`300px`) mounted on Home with snug e-Passport |
| `src/components/TopBar.tsx` | Full-width search bar, right-side Filter button with scope popover, notification bell popover |
| `src/components/HomeView.tsx` | Feed filters, `PostCard` feed, mobile ePassport fallback, offset `+ New post` FAB |
| `src/components/PostCard.tsx` | Shared post card (Like & Comment only) with beside-symbol `K`/`M`/`B` counts, active `#EDE9FE` Like bg, scoped `Show replies` popup modal |
| `src/components/ProfileView.tsx` | Passport-styled full-width Profile document featuring status circle beside avatar, icon-only `Verification link` & `Edit profile` actions, `500+ supporters`, `About`, `Skills`, redesigned `Experience` cards, `Certificates`, and `Projects` |
| `src/components/SearchView.tsx` | Global search results synced with Top Bar query and filter scope, 10-post pagination |
| `src/components/CommunityView.tsx` | Two-column community directory with discussion previews |
| `src/components/CoursesView.tsx` | Category filters and 3-column course grid with enrollment toggles |
| `src/components/JobsView.tsx` | Job filters and full-width job listings with proposal modal |
| `src/components/SupportersView.tsx` | Recommended supporters & added supporters directory with search, filter tabs, and Add/Remove toggles |
| `src/components/BillingView.tsx` | Financial stat cards, Deposit/Withdraw modals, 6-month bar chart, activity ledger |
| `src/components/SettingsView.tsx` | Notification/privacy switches, source download trigger, and workspace reset |
| `src/components/DownloadFilesModal.tsx` | Full project source explorer, single-file downloader, and ZIP archive generator |
| `src/components/Modals.tsx` | New Post, Edit Profile, Billing Action, Job Apply, Passport Verify, and Discussion modals |
