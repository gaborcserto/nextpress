// Product showcase dataset for the NextPress demo site. The seeder (seed.mjs) writes these records through the
// Admin API, so every value here must satisfy the same contracts the editor enforces. Media is referenced by
// key; the seeder resolves keys to uploaded asset IDs. Dates marked "relative" are computed when the seed runs.
// Posts are credited to the seeding administrator. Demo authors, when added, belong in a separate configuration so
// that profile fields can change without touching this dataset.

// Site description written in place of the installation placeholder.
export const siteDescription =
  "NextPress is a content management system built with Next.js, featuring a dedicated admin interface and two public website templates: Minimal and Magazine.";

// Categories are assigned to posts through the Admin API, as tags are. Each name below is created once, and the
// post assignments follow in postCategories.
export const categories = [
  "Template Guides",
  "Editing",
  "Media",
  "Site Building",
];

// Category names for each story. A story has one category here, and the scheduled stories have one too.
export const postCategories = {
  "meet-the-minimal-template": ["Template Guides"],
  "meet-the-magazine-template": ["Template Guides"],
  "one-cms-two-looks": ["Template Guides"],
  "designed-for-different-screens": ["Template Guides"],
  "a-modern-editing-experience": ["Editing"],
  "from-draft-to-publication": ["Editing"],
  "working-with-content-revisions": ["Editing"],
  "managing-your-media": ["Media"],
  "creating-image-galleries": ["Media"],
  "adding-video-and-social-content": ["Media"],
  "document-library-pdfs": ["Media"],
  "introducing-nextpress": ["Site Building"],
  "your-content-your-homepage": ["Site Building"],
  "making-content-discoverable": ["Site Building"],
  "behind-the-architecture": ["Site Building"],
};

export const tags = [
  "NextPress",
  "CMS",
  "Next.js",
  "TypeScript",
  "Publishing",
  "Responsive Design",
  "Accessibility",
  "Photography",
  "Templates",
  "SEO",
  "RSS",
  "Video",
];

// ---------- Rich-content helpers (mirror the RichBlock contract in @nextpress/shared) ----------

function runs(content) {
  const list = Array.isArray(content) ? content : [content];

  return list.map((run) => (typeof run === "string" ? { text: run } : run));
}

const p = (...content) => ({ type: "paragraph", children: runs(content) });

const h2 = (text) => ({ type: "heading", level: 2, children: [{ text }] });

const quote = (text) => ({ type: "blockquote", children: [{ text }] });

const code = (text) => ({ type: "code-block", children: [{ text }] });

const ul = (items) => ({
  type: "bulleted-list",
  children: items.map((item) => ({
    type: "list-item",
    children: runs(item),
  })),
});

const ol = (items) => ({
  type: "numbered-list",
  children: items.map((item) => ({
    type: "list-item",
    children: runs(item),
  })),
});

const image = (mediaKey, alt) => ({
  type: "image",
  mediaKey,
  alt,
  children: [{ text: "" }],
});

const embed = (provider, kind, url, contentId) => ({
  type: "embed",
  provider,
  kind,
  url,
  contentId,
  children: [{ text: "" }],
});

// ---------- Media inventory ----------
// Supplementary assets are stored in scripts/showcase/assets and recorded in assets/SOURCES.md.
// Product screenshots are added later from the capture workflow (see capture.mjs).

export const supplementaryMedia = [
  {
    key: "photo-lighthouse-landscape",
    file: "assets/photos/lighthouse-landscape.jpg",
    folder: ["NextPress", "Photography"],
    filename: "lighthouse-landscape.jpg",
    title: "Bass Rock lighthouse",
    alt: "A white lighthouse on a rocky island under a pale sky",
    caption: "Photo by Inspired Bard, CC0 (Wikimedia Commons)",
  },
  {
    key: "photo-lighthouse-breakwater",
    file: "assets/photos/lighthouse-breakwater.jpg",
    folder: ["NextPress", "Photography"],
    filename: "lighthouse-breakwater.jpg",
    title: "Breakwater lighthouse",
    alt: "A lighthouse at the end of a long stone breakwater beside calm water",
    caption: "Photo by TenSob, CC BY 4.0 (Wikimedia Commons)",
  },
  {
    key: "photo-harbour-low-tide",
    file: "assets/photos/harbour-low-tide.jpg",
    folder: ["NextPress", "Photography"],
    filename: "harbour-low-tide.jpg",
    title: "Harbour at low tide",
    alt: "A harbour with boats resting on wet sand at low tide",
    caption: "Photo by WelshDave, CC BY-SA 4.0 (Wikimedia Commons)",
  },
  {
    key: "photo-bay-portrait",
    file: "assets/photos/bay-portrait.jpg",
    folder: ["NextPress", "Photography"],
    filename: "bay-portrait.jpg",
    title: "Caer Bwdy Bay, portrait",
    alt: "A portrait-format view across a bay with rocks in the foreground",
    caption: "Photo by Gordon Hatton, CC BY-SA 2.0 (Wikimedia Commons)",
  },
  {
    key: "photo-cyclist-square",
    file: "assets/photos/cyclist-square.jpg",
    folder: ["NextPress", "Photography"],
    filename: "cyclist-square.jpg",
    title: "Cyclist in Dublin",
    alt: "A black and white street photograph of a cyclist riding past a building",
    caption: "Photo by Giuseppe Milo, CC BY 3.0 (Wikimedia Commons)",
  },
  {
    key: "photo-cyclist-avenue",
    file: "assets/photos/cyclist-avenue.jpg",
    folder: ["NextPress", "Photography"],
    filename: "cyclist-avenue.jpg",
    title: "Cyclist on an avenue",
    alt: "A cyclist crossing a wide city avenue in the afternoon",
    caption: "Photo by Benlisquare, CC BY-SA 4.0 (Wikimedia Commons)",
  },
  {
    key: "photo-pebbles-square",
    file: "assets/photos/pebbles-square.jpg",
    folder: ["NextPress", "Photography"],
    filename: "pebbles-square.jpg",
    title: "Pebble stone texture",
    alt: "A square tile of speckled pebble stone with a fine surface texture",
    caption: "Texture by Sisters.seamless, CC0 (Wikimedia Commons)",
  },
  {
    key: "doc-media-guide",
    file: "assets/documents/nextpress-media-guide.pdf",
    folder: ["NextPress", "Documents"],
    filename: "nextpress-media-guide.pdf",
    title: "Media guide sample",
    alt: "",
    caption:
      "Sample document created for this demo. No third-party rights apply.",
    kind: "document",
  },
];

// ---------- Taxonomy assignments ----------
// Each post names its tags by name. The seeder stops if a name does not resolve to a tag.

// Posts (published). `earlier` is an earlier draft saved before the final text, so the revision history shows
// a realistic work sequence rather than one save.
export const posts = [
  {
    slug: "introducing-nextpress",
    title: "Introducing NextPress",
    excerpt:
      "What NextPress is, what it covers today, and which parts are still deferred.",
    tags: ["NextPress", "CMS"],
    publishedAt: "2026-02-10T09:00:00Z",
    cover: "photo-lighthouse-landscape",
    blocks: [
      p(
        "NextPress is a self-hosted content management system for blogs and general-purpose websites. Editors write posts and pages in an admin application. A separate public website reads the published content through an API, and both applications share one set of content contracts. A post that passes validation in the editor is the same post the public site renders.",
      ),
      p(
        "This site was built the same way. Every article, page and image here was created through the same API the Admin uses. The homepage composition, the menus and the gallery are ordinary records, and you can open any of them and see how they are put together.",
      ),
      h2("What the current build covers"),
      p(
        "The editorial basics are in place: posts and pages with tags, cover images, revisions and explicit publishing. The media library handles folders, image variants and PDF documents. Menus have header, footer and sidebar placements. Search engine settings include an XML sitemap, robots.txt and an RSS 2.0 feed. The interface is available in English and Hungarian, and the published content is in whichever language its author writes.",
      ),
      p(
        "Some things are not here yet. Public author archives, uploaded site logos and several gallery blocks on one page are deferred. Private draft recovery and autosave run only in development and test builds, so a production editor saves explicitly.",
      ),
    ],
    earlier: {
      excerpt: "A short tour of the CMS and its public templates.",
    },
  },
  {
    slug: "meet-the-minimal-template",
    title: "Meet the Minimal Template",
    excerpt:
      "The reading-first template: a sans-serif interface around serif article text.",
    tags: ["Templates", "Responsive Design"],
    publishedAt: "2026-03-03T09:00:00Z",
    cover: "photo-harbour-low-tide",
    blocks: [
      p(
        "Minimal is the default template. The interface uses a sans-serif face, and article text is set in a serif face with generous line spacing. The article is the main object on the page, and the surrounding chrome stays quiet.",
      ),
      h2("Settings you can change"),
      p("Minimal has its own settings in Admin under Settings, Appearance:"),
      ul([
        "Accent colour, chosen from a curated set of four: burnt orange, teal, plum and forest. Each palette is AA-tested.",
        "Colour mode: light, dark or follow the system preference.",
        "Sidebar visibility.",
      ]),
      p(
        "Restore template defaults resets only the template you are editing. Switching to Magazine leaves these values in place, so you can move back without losing them.",
      ),
      h2("The homepage"),
      p(
        "Minimal shows the optional carousel when it is enabled for Minimal in the Homepage editor. Featured stories appear as one highlighted story, since Minimal ignores the Magazine featured layouts. Category sections and the headlines ticker are not shown here, because they are Magazine sections.",
      ),
      quote(
        "Minimal treats the article as the page. Everything else is there to help a reader find the next one.",
      ),
    ],
  },
  {
    slug: "meet-the-magazine-template",
    title: "Meet the Magazine Template",
    excerpt:
      "An editorial template with a centred masthead, serif headlines and a newspaper-style home page.",
    tags: ["Templates"],
    publishedAt: "2026-03-17T09:00:00Z",
    cover: "photo-lighthouse-breakwater",
    blocks: [
      p(
        "Magazine is built for a home page that looks like a front page. The masthead is centred and stays on a single row. Headlines use a serif face at larger sizes, and stories are grouped by their position on the page rather than by a single list.",
      ),
      h2("What is different from Minimal"),
      ul([
        "Featured layout, set in the Homepage editor: lead, balanced or briefs.",
        "Category sections, with up to four stories for each of up to six categories. Each story can carry categories, and a category section lists its newest stories.",
        "A headlines ticker of stories you choose, placed on the home page.",
        "Accent colours from a different set: steel blue, crimson, green and gold.",
      ]),
      p("Magazine article cards do not show tags."),
      h2("Keeping two templates in step"),
      p(
        "Each template has its own settings, so a change to Magazine never alters Minimal. The carousel can be shown on each template separately, set in the Homepage editor, so you can show it on Magazine only.",
      ),
    ],
  },
  {
    slug: "one-cms-two-looks",
    title: "One CMS, Two Different Looks",
    excerpt:
      "The same stories and pages rendered by both templates, and where the two differ.",
    tags: ["Templates", "CMS"],
    editorialLabel: "ANALYSIS",
    publishedAt: "2026-04-07T09:00:00Z",
    cover: "photo-bay-portrait",
    blocks: [
      p(
        "Both templates read the same content. A post has one title, one excerpt, one body and one cover, and the public site decides how to present them. Switching the active template does not change any stored content, so a story written for Minimal can appear in Magazine without an edit.",
      ),
      p(
        "The differences are in presentation and in which homepage sections exist. Some of those differences are easy to miss, so it is worth checking both before you publish a homepage change.",
      ),
      h2("Where the two templates diverge"),
      ul([
        "Home page sections: carousel, featured stories and base content appear in both. Category sections and the ticker are Magazine only.",
        "Featured stories: Minimal shows one highlighted story. Magazine uses the lead, balanced or briefs layout.",
        "Article cards: Magazine cards hide tags.",
        "Sidebar: visibility is a per-template setting, so each template keeps its own choice.",
      ]),
      h2("What the editor shows"),
      p(
        "The Homepage editor displays only the sections that the template in use renders. A section that the other template uses stays hidden, and its selection, order and limits are kept. Reordering the visible sections never moves a hidden one, so switching templates does not reshuffle your work.",
      ),
      p(
        "That rule is the reason both templates can share one homepage without either one losing configuration. The cost is that a section you configured for Magazine will not appear in the editor while Minimal is active, which is easy to forget.",
      ),
    ],
  },
  {
    slug: "your-content-your-homepage",
    title: "Your Content, Your Homepage",
    excerpt:
      "How the Homepage editor composes the base content, the optional sections and their order.",
    tags: ["Templates", "Publishing"],
    publishedAt: "2026-04-28T09:00:00Z",
    cover: "photo-cyclist-square",
    earlier: {
      excerpt: "How to set up the homepage in Site, Homepage.",
    },
    blocks: [
      p(
        "The homepage is a system page. Installation creates it, and it cannot be unpublished, moved to draft or converted into another page type. You edit it under Site, Homepage, where its content is a set of sections rather than free text.",
      ),
      h2("Choose the base content"),
      p(
        "Every homepage has one base content list at the bottom. It can show the latest published stories, from 1 to 24 of them, or the body of one published standard page. When the latest list is used, the option to skip stories already shown in another section keeps the page from repeating a story. If too few unique stories remain, the list is shorter.",
      ),
      h2("Switch on the sections you need"),
      p(
        "Four optional sections sit above the base content. All of them are off by default.",
      ),
      ol([
        "Carousel: automatic mode shows the latest published stories, and manual mode lets you pick and order stories and standard or gallery pages.",
        "Featured stories: automatic or manual choice of up to five stories. Magazine uses the lead, balanced or briefs layout.",
        "Category sections: up to six categories, with up to four stories each. Magazine only.",
        "Headlines ticker: up to twelve stories. Magazine only.",
      ]),
      p(
        "Each section is a card with a drag handle, a title, a summary of its settings and a switch. Dragging a card or using the arrow keys on a focused handle changes the order. Switching a section off keeps its selection, so you can bring it back without rebuilding it.",
      ),
      h2("Preview before you publish"),
      p(
        "Live Preview draws the unsaved composition with the covers of its selected stories. It uses the active template, so check it in both templates if the site serves both. Unpublished stories never appear in a preview.",
      ),
      p(
        "If you select a standard page as the base content, that page keeps its own address and redirects to the homepage while it is selected. Choosing a different base, or unpublishing the page, restores its normal address.",
      ),
    ],
  },
  {
    slug: "a-modern-editing-experience",
    title: "A Modern Editing Experience",
    excerpt:
      "The post and page editor: structured blocks, explicit saves and Live Preview.",
    tags: ["CMS", "TypeScript"],
    publishedAt: "2026-05-12T09:00:00Z",
    cover: "photo-cyclist-avenue",
    blocks: [
      p(
        "The post and page editor writes a structured document, not HTML. Each block is a paragraph, a heading, a list, a quotation, a code block, an image or an embed. The editor stores that structure, and the public renderer turns it into markup, so the body of a page can never contain script or inline HTML from an author.",
      ),
      h2("Text and formatting"),
      p(
        "Inline marks are bold, italic, underline, strikethrough and code. Links accept a site-relative path such as /posts, or an HTTPS address. Other schemes are refused.",
      ),
      h2("What a block looks like when stored"),
      p("A paragraph with one bold word is stored like this:"),
      code(
        '{"type":"paragraph","children":[{"text":"Save explicitly, "},{"text":"every time","bold":true}]}',
      ),
      p(
        "Because the structure is explicit, a change to the editor and a change to the renderer can be checked against the same schema.",
      ),
      h2("Saving and previewing"),
      p(
        "Saves are explicit. A save that changes the content adds one revision; a save with no changes adds none, and cancelling an edit adds none either. Live Preview shows the chosen template with the author and taxonomy names that the published article shows. It opens without saving, so you can see the page before you commit to it.",
      ),
      p(
        "Automatic draft recovery is not enabled in production, so a browser crash can lose text that was not saved. Save early when you are writing a long article.",
      ),
    ],
  },
  {
    slug: "managing-your-media",
    title: "Managing Your Media",
    excerpt:
      "Uploads, limits, folders and the details panel, as they work in the media library.",
    tags: ["Photography", "Publishing"],
    publishedAt: "2026-06-02T09:00:00Z",
    cover: "photo-pebbles-square",
    blocks: [
      p(
        "The media library holds every image and document that content uses. Files are stored once. A post or page refers to a file by its record, so replacing a cover does not copy the file, and removing a reference from a page does not delete the file itself.",
      ),
      h2("What you can upload"),
      ul([
        "Still JPEG, PNG, WebP and AVIF images, and static or animated GIFs.",
        "PDF documents, through the Document Library. Uploads are checked with qpdf. Encrypted files, forms, embedded files and external file references are rejected.",
        "An upload is limited to 2 MiB before processing. The stored file can be up to 8 MiB, with no side longer than 8,192 pixels and no more than 16 million decoded pixels.",
        "An animated GIF can have up to 100 frames and a cycle of up to 60 seconds.",
      ]),
      p(
        "The API checks each file, so the limits above apply to every client, not only the Admin.",
      ),
      h2("Folders and browsing"),
      p(
        "Folders nest, and each one can be renamed or moved. A folder can be deleted only when it is empty. The library supports search within the current folder, filtering by file type, sorting, pagination, grid and list views, and drag-and-drop uploads. The media picker in the editor reuses the same browser, so a folder you open there is the same folder you see in the library.",
      ),
      h2("Metadata"),
      p(
        "Each asset has an editorial title, alternative text, a caption and a description. Alternative text is the one that matters to screen reader users, so write it to describe what the image shows for the reader, not what the file is called.",
      ),
      p(
        "The details panel lists up to 100 current posts and pages that use the asset. Older drafts and revisions still block deletion, even when they are not in that list.",
      ),
      h2("Variants"),
      p(
        "Eligible images get WebP variants at 160, 320, 640, 1,280 and 1,920 pixels. Public pages request the variant that fits the layout, and the variants are served through authorized endpoints that check the current publication state.",
      ),
    ],
  },
  {
    slug: "creating-image-galleries",
    title: "Creating Image Galleries",
    excerpt: "Gallery pages, the masonry layout and the shared lightbox.",
    tags: ["Photography", "Templates"],
    publishedAt: "2026-06-23T09:00:00Z",
    cover: "photo-lighthouse-landscape",
    blocks: [
      p(
        "A gallery page is a normal page with a gallery type. It has a title, formatted text and one gallery block. The gallery holds an ordered list of media references, up to 48 of them, and each reference can be removed or moved without touching the file.",
      ),
      h2("Building the list"),
      p(
        "Add images from the media library or the picker. The order you set is the order visitors see. A gallery uses each image's own proportions, so portrait and landscape frames sit together in columns rather than being cropped to one shape.",
      ),
      p(
        "Removing an image from a gallery only removes that reference. The file stays in the library, and any other page that uses it keeps working.",
      ),
      h2("The lightbox"),
      p(
        "Selecting an image opens the shared lightbox. It moves between images with the keyboard and by swiping on touch screens. The public gallery is useful without JavaScript, because each thumbnail is a link to the image.",
      ),
      quote(
        "The lightbox is the same component the Admin uses to preview images, so a reviewer sees what a visitor sees.",
      ),
      h2("Limits"),
      ul([
        "One gallery block per page. Several galleries on one page are not supported yet.",
        "Animated GIFs play in galleries and on covers. Inside rich text they show their first frame.",
        "Captions come from each media item's caption field, so set them in the library rather than per gallery.",
      ]),
    ],
  },
  {
    slug: "from-draft-to-publication",
    title: "From Draft to Publication",
    excerpt:
      "How a post moves between draft, published and scheduled, and what the lists do with each state.",
    tags: ["Publishing", "CMS"],
    publishedAt: "2026-07-14T09:00:00Z",
    cover: "photo-lighthouse-breakwater",
    earlier: {
      excerpt: "How a post moves from a draft to a published story.",
    },
    blocks: [
      p(
        "Every post starts as a draft. A draft is never public. It does not appear in a public list, a feed or the sitemap until it is published. Publishing is an explicit action: the status changes, and the publication time is set to the moment you publish.",
      ),
      h2("Scheduled posts"),
      p(
        "A published post can carry a publication time in the future. The Admin lists it under Scheduled, and the public site does not show it before that time. There is no publishing calendar yet, so the Dashboard's Up next card links to the Scheduled filter of the Posts and Pages lists.",
      ),
      p(
        "Scheduling does not run a background job that flips a status. A scheduled post is already published in the database, and the public read path decides whether its time has arrived.",
      ),
      h2("Working on lists"),
      p(
        "The Posts and Pages lists support three bulk actions: Publish, Move to draft and, for posts, Add tag. Each selected item is checked on its own, so one stale item does not block the rest. The result lists every item as updated, unchanged or failed, with the reason.",
      ),
      h2("Duplicating a post"),
      p(
        "Duplicate creates a new draft with a slug ending in -copy. It copies the title, excerpt, content, tags, cover and gallery references. It does not copy revisions, publication dates, menu placement or the original author, and it never copies the media files themselves.",
      ),
      h2("Editorial labels"),
      p(
        "A story can carry one editorial label: Exclusive, Opinion, Analysis or Live. The label appears on cards and on the article, and it is kept apart from categories and tags. A label does not mean the story is live coverage.",
      ),
    ],
  },
  {
    slug: "working-with-content-revisions",
    title: "Working with Content Revisions",
    excerpt:
      "What a revision records, what it leaves out, and how to restore an older version.",
    tags: ["Publishing", "CMS"],
    publishedAt: "2026-08-04T09:00:00Z",
    cover: "photo-harbour-low-tide",
    earlier: {
      excerpt:
        "Revisions are recorded on every change, and you can restore an older one.",
    },
    blocks: [
      p(
        "Revisions are recorded automatically. Every successful save that changes a post or page adds one revision, in the same transaction as the change itself. If the save fails, nothing is recorded, so the history never describes a state that was not stored.",
      ),
      h2("What a revision keeps"),
      ul([
        "Title, slug, excerpt and content.",
        "Layout, editorial label and the serialized page document.",
        "For the Homepage, the full composition: section switches, selections, order and featured layout.",
        "The author, the time, and whether the version was a draft or published.",
      ]),
      h2("What a revision leaves out"),
      p(
        "Covers, gallery references and menu placement are not part of the history. Changing one of them does not create a revision, so a cover change on its own will not appear in the list. Tags and categories are recorded: restoring a revision restores the tags and categories it recorded. This is worth knowing before you rely on the history to recover an old cover.",
      ),
      h2("Restoring an older version"),
      p("To return a post to an earlier version:"),
      ol([
        "Open the post and choose Revisions. The list shows each version with its author, time and status.",
        "Open a version to preview it. The preview uses the saved content, not the current draft.",
        "Choose Restore as draft. The restore adds a new revision on top of the history, so the version you replaced is still there.",
        "Publish the restored draft if it should go live, or unpublish a version that should not be public.",
      ]),
      p(
        "A restore never deletes history. That keeps the record honest, at the cost of a longer list after a few attempts.",
      ),
      h2("Draft recovery"),
      p(
        "Private autosave and draft recovery exist for development and test. They are disabled in production, so an unsaved edit is lost if the browser closes. Revisions only record what was saved.",
      ),
    ],
  },
  {
    slug: "designed-for-different-screens",
    title: "Designed for Different Screens",
    excerpt:
      "How both templates behave from 320 pixels to 1440 pixels, and what is checked automatically.",
    tags: ["Responsive Design", "Accessibility"],
    publishedAt: "2026-08-25T09:00:00Z",
    cover: "photo-bay-portrait",
    blocks: [
      p(
        "Both templates are designed for phones first, then widened for tablets and desktops. Navigation opens from a menu button on narrow screens, and the search panel opens below the sticky header at every size.",
      ),
      h2("What is checked"),
      p(
        "The public layout suite measures each template for horizontal overflow at 320, 360, 390, 768, 1024, 1280 and 1440 pixels. Text enlarged to 200 percent is checked for reflow at 320, 390 and 768 pixels. These checks belong to the responsive E2E group, so a change that widens a card beyond its column fails the suite.",
      ),
      h2("Embeds and images"),
      p(
        "Responsive images request the variant that matches their display size. Embeds keep the width of their column. Landscape video is 16:9, short-form video is a capped 9:16 frame, and audio players use fixed heights. A player that cannot fit its provider's minimum width is replaced by a link.",
      ),
      h2("Motion and colour"),
      p("The public rendering supports reduced motion and forced-colors mode."),
      h2("What is not claimed"),
      p(
        "The target is WCAG 2.2 AA, but that is a goal, not a certification. Automated checks cover part of it. Manual review with screen readers, and a full side-by-side review of every public page, are still open work.",
      ),
    ],
  },
  {
    slug: "adding-video-and-social-content",
    title: "Adding Video and Social Content",
    excerpt:
      "The Embed action, the supported providers and the consent step before a player loads.",
    tags: ["Video", "Publishing"],
    publishedAt: "2026-09-15T09:00:00Z",
    cover: "photo-cyclist-square",
    blocks: [
      p(
        "The body editor has one Embed action. You paste a public link, and the editor stores the provider, the content type, the canonical address and the provider's identifier. No HTML, iframe or script code is entered, and the public site builds the frame address from a fixed template.",
      ),
      h2("Providers that play inline"),
      ul([
        "YouTube videos and Shorts.",
        "Vimeo videos.",
        "Spotify tracks, albums, playlists and episodes.",
        "SoundCloud tracks and sets.",
        "Bluesky posts that use a DID address. A link that uses a handle is shown as a link.",
        "TikTok videos.",
      ]),
      p(
        "For these providers the reader sees a Load button first. The provider's player loads only after the reader chooses it, so a page does not contact a third party until someone asks for the video.",
      ),
      h2("A video embed"),
      p(
        "This is the Big Buck Bunny short film from the Blender Foundation. It is released under the Creative Commons Attribution 3.0 licence.",
      ),
      embed(
        "youtube",
        "video",
        "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        "aqz-KE-bpKQ",
      ),
      h2("Links instead of players"),
      p(
        "LinkedIn, Facebook, Instagram, X and Threads posts appear as a link to the original. Their official embeds need a provider script or an access token, which the public site does not load. The content security policy allows frames only from the provider origins in the registry, so a provider that is not listed cannot be framed by accident.",
      ),
      p(
        "Live provider behaviour, such as consent prompts and rate limits, is not covered by the automated tests. Check a new provider in a browser before you rely on it.",
      ),
    ],
  },
  {
    slug: "making-content-discoverable",
    title: "Making Content Discoverable",
    excerpt:
      "The sitemap, robots.txt and RSS feed, and the settings that control them.",
    tags: ["SEO", "RSS"],
    publishedAt: "2026-10-06T09:00:00Z",
    cover: "photo-lighthouse-landscape",
    blocks: [
      p(
        "Three public files describe the site to search engines and feed readers: /sitemap.xml, /robots.txt and /rss.xml. Each is generated from published content, and none of them lists a draft, an unpublished working copy, a scheduled post or a search result.",
      ),
      h2("Sitemap and robots"),
      p(
        "The sitemap lists the canonical public URLs, with a last-modified date where the publication record has one. It is a single file, not a sitemap index. The robots file names the sitemap while indexing is allowed. It never blocks a public page, so when indexing is withdrawn the noindex signal remains visible to crawlers.",
      ),
      h2("RSS"),
      p(
        "The feed is RSS 2.0 and lists the newest published posts. You choose how many items it carries, from 1 to 100, with a default of 20. Each item can carry a summary or the full published content, and full content is sanitized before it is written. Item identifiers come from the post's record ID rather than its URL, so a slug change does not make readers see the post as new.",
      ),
      p(
        "Public pages advertise the feed through autodiscovery while it is enabled. The footer of both templates can show a feed icon when the footer option is on.",
      ),
      h2("Settings"),
      ul([
        "Settings, SEO & Discovery controls search indexing and the feed.",
        "The deployment variable NEXTPRESS_SEARCH_INDEXING overrides the editable setting. When it restricts indexing, the setting cannot re-enable it.",
        "Category and tag feeds, and a sitemap index, are not implemented.",
      ]),
    ],
  },
  {
    slug: "behind-the-architecture",
    title: "Behind the Architecture",
    excerpt: "The applications, shared contracts and data flow behind the CMS.",
    tags: ["Next.js", "TypeScript"],
    publishedAt: "2026-11-10T09:00:00Z",
    cover: "photo-pebbles-square",
    earlier: {
      excerpt:
        "A short map of the applications and packages in the repository.",
    },
    blocks: [
      p(
        "NextPress is an npm workspace monorepo managed with Turborepo. The public website, the Admin, the API and the shared packages are separate workspaces. Each one has a clear owner for its part of the behaviour.",
      ),
      h2("Applications"),
      ul([
        "apps/web is the public Next.js site. It renders the two templates from data the API has already validated.",
        "apps/api is the only authority for content and sessions. It uses Better Auth for sign-in, Route Handlers for each endpoint, Zod for validation, and services and repositories for the rest.",
        "apps/admin is the authenticated editing interface. It calls the API through same-origin forwarding, so the browser never talks to the API directly.",
      ]),
      h2("Packages"),
      p(
        "packages/db holds the Prisma schema, the migrations and the generated client. packages/shared holds the content contracts, the rich-text schema and the embed registry that Admin, the API and the public site all read. packages/media-ui holds the image overlay that both Admin and the public site use. The rule is simple: code goes in the workspace that owns it, and only a contract used by more than one workspace moves into the shared package.",
      ),
      h2("Writes and their checks"),
      p(
        "A write request passes through the API boundary, where Zod checks its shape and the role check decides whether the caller may make it. The service then reads the current version, rejects a stale save, and writes the record and its revision in one transaction. Writes copy only allowlisted fields, so a request body cannot set a column the route did not choose.",
      ),
      p(
        "A new contributor usually starts the stack with these commands from the repository root:",
      ),
      code(
        "npm run db:up\nnpm run dev:web   # public site on port 49100\nnpm run dev:admin # admin on port 49101, API on 49102",
      ),
      p(
        "Those commands and their ports are the same ones the development guide uses, so the first run and the documentation agree.",
      ),
      h2("What is not here"),
      p(
        "There is no multisite support, no plugin system, and no page builder. The database is PostgreSQL and the media store is a directory on disk configured by the deployment. Multi-instance deployment is outside the current scope.",
      ),
    ],
  },
];

// Demo post for interactive editing. It is a published post whose content is safe to change.
export const demoPost = {
  slug: "demo-post",
  title: "Demo Post",
  excerpt:
    "A published post to try the editor on. Change anything you like; the revision history records the changes.",
  tags: ["NextPress", "CMS"],
  publishedAt: "2026-11-24T09:00:00Z",
  cover: "photo-cyclist-avenue",
  blocks: [
    p(
      "This post exists so you can try the editor without starting from an empty page. Open it in the Admin, change the text, and save.",
    ),
    h2("Things to try"),
    ul([
      "Change the title, then save. The revision list gains one entry.",
      "Use the bold and italic marks on a word, then preview the post in Live Preview.",
      "Add an image from the media library and set its alternative text.",
    ]),
    quote("Saving without a change adds nothing to the history."),
  ],
};

// Scheduled posts. Their publication time is computed when the seed runs, so the dates stay in the future.
export const scheduledPosts = [
  {
    slug: "document-library-pdfs",
    title: "Working with PDFs in the Document Library",
    excerpt:
      "Which PDFs the library accepts, why some are rejected, and how downloads behave.",
    tags: ["Publishing", "NextPress"],
    relativeDays: 14,
    cover: "photo-harbour-low-tide",
    blocks: [
      p(
        "The Document Library keeps PDFs as media assets with their own metadata, authorized downloads and reference-aware deletion. A PDF is accepted only after it passes a structural check with qpdf.",
      ),
      h2("What is rejected"),
      p(
        "Encrypted files are rejected, because a server cannot check what an encrypted file contains. Forms, actions, embedded files and external file references are also rejected. Ordinary links inside a document are allowed.",
      ),
      h2("Downloads"),
      p(
        "A PDF downloads as an attachment, so the browser saves it rather than opening it in a built-in viewer. The check is not malware scanning or full sanitization, and the documentation says so plainly.",
      ),
    ],
  },
  {
    slug: "open-work-after-the-current-build",
    title: "What Is Still Open",
    excerpt:
      "The remaining work before the first stable release, as the roadmap records it.",
    tags: ["NextPress"],
    relativeDays: 35,
    cover: "photo-lighthouse-breakwater",
    blocks: [
      p(
        "The roadmap lists the work that still has to be finished. Some of it is product work and some is verification, and the two are tracked separately because verification can fail after a feature looks complete.",
      ),
      h2("Product work"),
      ul([
        "Editor media tools, including image replacement in more places.",
        "Profile, Settings, Users and OAuth flows, with complete form validation.",
        "Public website acceptance: the Magazine featured layouts still need a visual review.",
      ]),
      h2("Verification"),
      p(
        "Accessibility review with manual screen reader, reduced-motion and forced-colors checks. Documentation and release rehearsal, including a fresh installation and a supported upgrade.",
      ),
    ],
  },
];

// Drafts: real work in progress, not placeholders. They are never public.
export const drafts = [
  {
    slug: "notes-on-hungarian-interface",
    title: "Notes on the Hungarian Interface",
    excerpt:
      "Where the Hungarian catalogue reads awkwardly, and what needs a native review.",
    tags: ["NextPress"],
    cover: null,
    blocks: [
      p(
        "The Admin and the public site both have Hungarian strings. Content stays in the language its author writes, so the interface translation does not translate a story.",
      ),
      h2("Open questions"),
      ul([
        "Long labels in the Dashboard and the editor toolbar need a width check.",
        "Plural forms for story counts follow the locale rule, but the wording of the empty states has not been read by a native speaker yet.",
      ]),
    ],
  },
  {
    slug: "gallery-captions-review",
    title: "Gallery Captions Review",
    excerpt:
      "Whether captions belong on the media item, the gallery or the image block.",
    tags: ["Photography"],
    cover: "photo-cyclist-square",
    blocks: [
      p(
        "Right now the caption comes from the media item. An image in rich text does not carry its own caption, so a caption that differs between two articles needs two media items.",
      ),
      p("Things to decide before writing the public text:"),
      ol([
        "Whether a second caption per gallery entry is worth the extra field.",
        "How a caption reads for screen reader users when the lightbox is open.",
      ]),
    ],
  },
  {
    slug: "accessibility-review-notes",
    title: "Accessibility Review Notes",
    excerpt:
      "Checks that are done, checks still to run, and what the automated tools cannot tell us.",
    tags: ["Accessibility"],
    cover: null,
    blocks: [
      p(
        "Automated results are useful, but they do not establish conformance. This draft lists what has been checked by tooling and what still needs a person.",
      ),
      h2("Still to check by hand"),
      ul([
        "Screen reader announcements in the lightbox and the search panel.",
        "Reduced-motion behaviour of the carousel on both templates.",
        "Forced-colors rendering of the header and the Admin dialogs.",
      ]),
    ],
  },
];

// Standard pages. `homepage` pages are not created here; the installed Homepage is configured instead.
export const pages = [
  {
    slug: "about-nextpress",
    title: "About NextPress",
    excerpt:
      "Why NextPress exists, who it is for and where the project is developed.",
    layout: "STANDARD",
    footer: true,
    blocks: [
      p(
        "NextPress is a content management system for a blog or a general-purpose website. It is meant for a small team that wants a clear editing workflow, a public site it can reason about, and a codebase that a developer can read in an afternoon.",
      ),
      h2("Scope"),
      p(
        "The project concentrates on articles, pages, galleries, media and a homepage. It does not try to be a storefront, a plugin platform or a visual page builder, and those are outside the first version by decision.",
      ),
      h2("Where the code lives"),
      p(
        "The source is in a public repository on GitHub. The development guide and the roadmap live there too, and the documentation describes the behaviour the code has today.",
      ),
      ul(["Repository: https://github.com/gaborcserto/nextpress"]),
    ],
  },
  {
    slug: "features",
    title: "Features",
    excerpt:
      "The editorial, media, public and administrative capabilities the current build provides.",
    layout: "STANDARD",
    header: true,
    blocks: [
      h2("Editorial"),
      ul([
        "Posts and pages with tags, cover images, page hierarchy and explicit saves.",
        "Revision history for every saved change, with preview, restore as draft and publish or unpublish of a version.",
        "Bulk publish, move to draft and add tag, and duplication of posts and standard pages.",
        "Editorial labels: Exclusive, Opinion, Analysis and Live.",
      ]),
      h2("Media"),
      ul([
        "A media library with virtual folders, search, filtering, sorting, batch upload and metadata editing.",
        "Image variants at five widths for eligible images, delivered through authorized endpoints.",
        "Gallery pages with up to 48 ordered images, and a shared lightbox.",
        "A Document Library for PDFs with structural checks.",
      ]),
      h2("Public website"),
      ul([
        "Two templates, Minimal and Magazine, each with its own settings.",
        "A homepage editor with a carousel, featured stories, category sections and a ticker.",
        "Menus for header, footer and sidebar placements, nested up to five levels.",
        "Embeds for YouTube, Vimeo, Spotify, SoundCloud, Bluesky and TikTok, loaded on request.",
      ]),
      h2("Discovery and administration"),
      ul([
        "XML sitemap, robots.txt and an RSS 2.0 feed, with autodiscovery.",
        "Users with the Admin, Editor, Author and Subscriber roles, and English and Hungarian interfaces.",
      ]),
    ],
  },
  {
    slug: "templates",
    title: "Templates",
    excerpt:
      "A side-by-side look at Minimal and Magazine, and when each one fits.",
    layout: "STANDARD",
    header: true,
    blocks: [
      p(
        "NextPress ships two public templates. Both render the same content and the same homepage configuration. They differ in how they present it.",
      ),
      h2("Minimal"),
      p(
        "Minimal is the default. It suits a blog or a site where the writing is the main attraction. It has a sans-serif interface, serif article text, an optional sidebar and a quiet homepage.",
      ),
      h2("Magazine"),
      p(
        "Magazine suits a site that publishes several stories at once and wants them presented like a front page. It has a centred masthead, serif headlines, featured layouts, category sections and a ticker.",
      ),
      h2("Choosing between them"),
      ul([
        "Pick Minimal for long reading and a light homepage.",
        "Pick Magazine when the home page should show several stories and categories at once.",
        "Settings are kept per template, so you can try the other one without losing either configuration.",
      ]),
    ],
  },
  {
    slug: "getting-started",
    title: "Getting Started",
    excerpt: "Install the development stack, sign in and publish a first post.",
    layout: "STANDARD",
    header: true,
    blocks: [
      p(
        "This page follows the development guide. It assumes Node.js 24 and Docker, and it runs the stack on your own machine.",
      ),
      h2("1. Start the database and the apps"),
      ol([
        "Copy the environment template and fill in the database and session secret values.",
        "Start PostgreSQL with npm run db:up, then install dependencies with npm install.",
        "Run npm run dev:web for the public site, npm run dev:admin for the Admin, and check the ports listed in the development guide.",
      ]),
      h2("2. Create the administrator"),
      p(
        "The installation creates the administrator from the ADMIN_EMAIL and ADMIN_PASSWORD values. Sign in at the Admin, then open Profile to confirm the account.",
      ),
      h2("3. Publish a first post"),
      ol([
        "Open the Posts list and create a new post.",
        "Write a title and a short excerpt, then add paragraphs in the body.",
        "Add tags so that related stories can be found together.",
        "Save, then publish. The post appears on the site and in the feed.",
      ]),
      h2("Optional demo content"),
      p(
        "The showcase content on this site can be loaded into a local database with npm run showcase:seed. The seed refuses production and never overwrites a record an editor has changed.",
      ),
    ],
  },
  {
    slug: "media-gallery",
    title: "Media Gallery",
    excerpt: "A gallery page showing the photographs used across the showcase.",
    layout: "GALLERY",
    header: true,
    galleryKeys: [
      "photo-lighthouse-landscape",
      "photo-lighthouse-breakwater",
      "photo-harbour-low-tide",
      "photo-bay-portrait",
      "photo-cyclist-square",
      "photo-cyclist-avenue",
      "photo-pebbles-square",
    ],
    blocks: [
      p(
        "These photographs come from the Wikimedia Commons under open licences. Each one carries its own attribution in the caption. Select an image to open it in the lightbox, then move between them with the arrow keys.",
      ),
      p(
        "The gallery uses each image's own proportions, so the portrait frame sits among the landscape ones.",
      ),
    ],
  },
  {
    slug: "video-and-social",
    title: "Video & Social",
    excerpt: "Examples of the embedded content that the public site supports.",
    layout: "STANDARD",
    header: false,
    blocks: [
      p(
        "The embeds below show two providers that play inline. Each one loads only when you choose Load, and the provider sees nothing before then.",
      ),
      h2("Video"),
      embed(
        "youtube",
        "video",
        "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        "aqz-KE-bpKQ",
      ),
      p(
        "Big Buck Bunny, from the Blender Foundation, released under Creative Commons Attribution 3.0.",
      ),
      embed("vimeo", "video", "https://vimeo.com/76979871", "76979871"),
      p("The New Vimeo Player, a short promotional film published by Vimeo."),
      h2("Links to social posts"),
      p(
        "Posts on LinkedIn, Facebook, Instagram, X and Threads are shown as a link to the original. Those providers require their own scripts or access tokens for an embed, so the site links out instead.",
      ),
    ],
  },
  {
    slug: "changelog",
    title: "Changelog",
    excerpt:
      "Major completed work, taken from the project's changelog and roadmap.",
    layout: "STANDARD",
    footer: true,
    blocks: [
      p(
        "This list follows the project's changelog. It records the major completed work and leaves out the individual commits, which remain in the repository history. No release version or date is assigned here.",
      ),
      h2("Completed"),
      ul([
        "Video and social embeds, with a registry of allowed providers and a click-to-load player.",
        "SEO and discovery: XML sitemap, RSS 2.0 feed, robots.txt, autodiscovery and the Admin settings for them.",
        "Admin interface redesign across the shell, dashboard, editors, media library, menus, taxonomy, users and settings.",
        "Homepage composition, with a dedicated editor, a base content choice and a section order.",
        "The Minimal and Magazine templates, replacing the earlier Classic and Modern presets.",
        "Revision history for every saved change, with restore as a new revision.",
      ]),
      h2("Still open"),
      p(
        "The remaining work for the first stable release is in the roadmap, with its acceptance criteria. This page will change when those items are completed.",
      ),
    ],
  },
  {
    slug: "demo-page",
    title: "Demo Page",
    excerpt:
      "A sample page with each kind of block the editor supports, for trying edits.",
    layout: "STANDARD",
    header: false,
    blocks: [
      p(
        "This page contains one example of each block type the editor supports. Change any part of it, save, and look at the result in Live Preview.",
      ),
      h2("Text and emphasis"),
      p(
        "Bold, italic, underline, strikethrough and code marks can be combined. For example, ",
        { text: "a bold italic word", bold: true, italic: true },
        " or ",
        { text: "inline code", code: true },
        " inside a sentence.",
      ),
      p(
        "A link to the public posts archive: ",
        { text: "the posts archive", href: "/posts" },
        ". Links to other sites must use HTTPS.",
      ),
      h2("Lists"),
      ul(["An unordered item", "A second item, written to be edited"]),
      ol(["First, check the draft", "Then, save or publish"]),
      h2("Quotation and code"),
      quote(
        "A quotation is stored as its own block, so it keeps its own spacing and style.",
      ),
      code(
        "const title = 'Demo Page';\nconsole.log(title); // stored as a code block",
      ),
      h2("Image"),
      image(
        "photo-harbour-low-tide",
        "A harbour with boats resting on wet sand at low tide",
      ),
    ],
  },
];

// Navigation. The header and footer menus are created by installation; the seeder adds these items to them.
export const menus = {
  header: [
    // Installation already links the Homepage at "/", so this entry only matches that item and adds nothing.
    { label: "Home", kind: "internal", value: "/" },
    { label: "Features", kind: "content", target: "features" },
    { label: "Templates", kind: "content", target: "templates" },
    { label: "Posts", kind: "internal", value: "/posts" },
    { label: "Gallery", kind: "content", target: "media-gallery" },
    { label: "Getting Started", kind: "content", target: "getting-started" },
  ],
  footer: [
    { label: "About", kind: "content", target: "about-nextpress" },
    { label: "Changelog", kind: "content", target: "changelog" },
    {
      label: "GitHub",
      kind: "external",
      value: "https://github.com/gaborcserto/nextpress",
    },
  ],
};

// Homepage: the sections use the post and category slugs below. The seeder resolves them to IDs.
export const homepage = {
  base: { mode: "latest", latestLimit: 6, excludeDisplayed: true },
  order: ["carousel", "featured", "categories", "ticker"],
  carousel: {
    enabled: true,
    minimal: true,
    magazine: true,
    mode: "automatic",
    slides: 3,
  },
  featured: { enabled: true, mode: "automatic", layout: "balanced" },
  categories: { enabled: true, categoryNames: categories },
  ticker: {
    enabled: true,
    postSlugs: [
      "introducing-nextpress",
      "managing-your-media",
      "making-content-discoverable",
    ],
  },
};

// Product screenshots replace some supplementary covers after the first seed (see seed.mjs --screenshots). Only
// public-site captures are used. Admin captures wait for the user and profile redesign, which changes the Admin header,
// so they are not attached to content until they are recaptured. A cover is replaced only while it still holds its
// seeded photograph, so an editor's own choice is never overwritten.
export const productCovers = {
  "introducing-nextpress": "minimal-homepage-desktop",
  "meet-the-minimal-template": "minimal-article-desktop",
  "meet-the-magazine-template": "magazine-homepage-desktop",
  "one-cms-two-looks": "magazine-article-desktop",
  "your-content-your-homepage": "minimal-homepage-tablet",
  "creating-image-galleries": "minimal-gallery-desktop",
  "designed-for-different-screens": "magazine-homepage-tablet",
  "adding-video-and-social-content": "minimal-embed-desktop",
};

// Inline screenshots are inserted after the first paragraph of the article, once. The alt text describes the image.
// The Admin screens illustrate the articles that describe the Admin, so each one shows the screen the text explains.
export const productInlines = {
  "meet-the-minimal-template": {
    shot: "minimal-homepage-mobile",
    alt: "The Minimal homepage at phone width, with the heading and the latest posts in one column.",
  },
  "meet-the-magazine-template": {
    shot: "magazine-homepage-mobile",
    alt: "The Magazine homepage at phone width, with the masthead and the featured story stacked in one column.",
  },
  "adding-video-and-social-content": {
    shot: "magazine-embed-desktop",
    alt: "The Video and Social page in the Magazine template, with each player waiting for the reader to choose Load.",
  },
  "a-modern-editing-experience": {
    shot: "admin-post-editor",
    alt: "The post editor in the Admin, with the title, URL and summary above the structured content field and the publication controls beside them.",
  },
  "from-draft-to-publication": {
    shot: "admin-posts",
    alt: "The Posts list in the Admin, with each story's status, publication date and author, and the Create Post action.",
  },
  "working-with-content-revisions": {
    shot: "admin-revision-history",
    alt: "The working revisions of a post in the Admin, with the working copy and each saved revision, its time and its author.",
  },
  "managing-your-media": {
    shot: "admin-media-library",
    alt: "The Media Library in the Admin, showing the Photography folder with each photograph's title and file name.",
  },
  "your-content-your-homepage": {
    shot: "admin-homepage-editor",
    alt: "The Homepage editor in the Admin, with the base content source, the number of stories and the list of homepage sections.",
  },
  "making-content-discoverable": {
    shot: "admin-seo-discovery",
    alt: "The SEO and Discovery settings in the Admin, with the indexing switch, the sitemap and robots.txt addresses and the feed options.",
  },
};
