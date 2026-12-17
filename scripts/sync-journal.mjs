// Copies notes from the Obsidian vault into this site.
//
//   npm run sync-journal                     (vault at ~/obsidian-vault)
//   VAULT=/path/to/vault npm run sync-journal
//
// Only the vault folders listed in KINDS are ever read. For each one that
// exists, content/<kind> and public/<kind>/images are wiped and rebuilt from
// its .md files (a folder missing from the vault leaves the site's copy alone).
// Obsidian's own syntax is turned into plain Markdown on the way: ![[photo.png]]
// embeds become image links (and the image is copied), and [[Note]] links
// become plain text. File names are made URL-safe ("testing 1.md" -> testing-1).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VAULT = path.resolve(process.env.VAULT ?? path.join(os.homedir(), "obsidian-vault"));

// vault folder -> site "kind"
//  - Journal/ and Log/: a note is published only if its frontmatter says `status: public`.
//  - Braindump/: every note is published unless its frontmatter says `status: draft`.
//    Frontmatter is optional there: a missing title is taken from the note's first
//    "# heading" or its file name, and a missing date is when the file was created.
const KINDS = [
    { vaultFolder: "Journal", kind: "journal", publishByDefault: false },
    { vaultFolder: "Log", kind: "log", publishByDefault: false },
    { vaultFolder: "Braindump", kind: "braindump", publishByDefault: true },
];

const IMAGE_TYPES = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".avif"]);

// ![alt](images/photo.png) or ![alt](images/photo.png "title")
const IMAGE_LINK = /!\[([^\]]*)\]\(\s*images\/([^)\s]+)(\s+"[^"]*")?\s*\)/g;
// Obsidian's embed: ![[photo.png]], ![[photo.png|alt text]], ![[photo.png|300]]
const OBSIDIAN_EMBED = /!\[\[([^\]|#]+?)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g;
// Obsidian's link to another note: [[Note]], [[Note|shown text]], [[Note#heading]]
const WIKILINK = /\[\[([^\]|#]+?)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g;
// A date as it is written in frontmatter
const dateString = (date) => date.toISOString().slice(0, 10);
const localDateString = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

let warnings = 0;
function warn(message) {
    warnings += 1;
    console.warn(`  warning: ${message}`);
}

function isInside(parent, child) {
    const relative = path.relative(parent, child);
    return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

// Every .md file in a folder, including subfolders (but not images/ or hidden folders).
function findMarkdownFiles(dir) {
    const files = [];
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        if (item.name.startsWith(".")) continue;
        const itemPath = path.join(dir, item.name);
        if (item.isDirectory()) {
            if (item.name !== "images") files.push(...findMarkdownFiles(itemPath));
        } else if (item.isFile() && item.name.endsWith(".md")) {
            files.push(itemPath);
        }
    }
    return files.sort();
}

// "testing 1.md" -> "testing-1": the file name as it appears in the page's address.
function slugify(name) {
    const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    return slug || "untitled";
}

// Every file in the vault by name, so an Obsidian embed like ![[photo.png]] can be
// found wherever Obsidian put it. Built once, on first use.
let vaultFiles = null;
function findInVault(name) {
    if (!vaultFiles) {
        vaultFiles = new Map();
        const walk = (dir) => {
            for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
                if (item.name.startsWith(".")) continue;
                const itemPath = path.join(dir, item.name);
                if (item.isDirectory()) walk(itemPath);
                else if (!vaultFiles.has(item.name)) vaultFiles.set(item.name, itemPath);
            }
        };
        walk(VAULT);
    }
    return vaultFiles.get(name) ?? null;
}

// The first "# heading" in a note, and the note without it.
function takeHeading(content) {
    const match = content.match(/^\s*# +(.+?)\s*$/m);
    if (!match) return { heading: null, rest: content };
    return { heading: match[1], rest: content.replace(match[0], "").replace(/^\s+/, "") };
}

function syncKind({ vaultFolder, kind, publishByDefault }) {
    const sourceDir = path.join(VAULT, vaultFolder);
    const contentDir = path.join(ROOT, "content", kind);
    const imagesDir = path.join(ROOT, "public", kind, "images");

    console.log(`${vaultFolder}/ -> content/${kind}`);

    if (!fs.existsSync(sourceDir)) {
        warn(`${vaultFolder}/ is not in the vault, so content/${kind} was left as it is`);
        return;
    }

    fs.rmSync(contentDir, { recursive: true, force: true });
    fs.rmSync(imagesDir, { recursive: true, force: true });
    fs.mkdirSync(contentDir, { recursive: true });

    let copied = 0;
    let skipped = 0;
    const seen = new Map(); // file name -> vault path, to catch duplicates in subfolders

    for (const file of findMarkdownFiles(sourceDir)) {
        const name = slugify(path.basename(file, ".md")) + ".md";
        const shownPath = path.relative(VAULT, file);
        const raw = fs.readFileSync(file, "utf8");

        let parsed;
        try {
            parsed = matter(raw);
        } catch (error) {
            warn(`${shownPath}: could not read frontmatter (${error.message}), skipped`);
            continue;
        }
        const status = parsed.data.status ?? (publishByDefault ? "public" : undefined);
        if (status !== "public") {
            skipped += 1;
            continue;
        }
        if (seen.has(name)) {
            warn(`${shownPath}: same file name as ${seen.get(name)}, skipped`);
            continue;
        }
        seen.set(name, shownPath);

        // Copies an image into public/<kind>/images and returns its address on the site.
        const publishImage = (sourceImage, fileName) => {
            const targetImage = path.join(imagesDir, fileName);
            fs.mkdirSync(path.dirname(targetImage), { recursive: true });
            fs.copyFileSync(sourceImage, targetImage);
            return encodeURI(`/${kind}/images/${fileName}`);
        };

        let text = raw;
        // Obsidian embeds: copy the image (found wherever it is in the vault) and
        // write a normal image link. An embed of another note becomes its name.
        text = text.replace(OBSIDIAN_EMBED, (match, target, extra = "") => {
            const fileName = path.basename(target.trim());
            if (!IMAGE_TYPES.has(path.extname(fileName).toLowerCase())) return target.trim();
            const sourceImage = findInVault(fileName);
            if (!sourceImage) {
                warn(`${shownPath}: missing image ${fileName}`);
                return "";
            }
            const alt = /^\d+(x\d+)?$/.test(extra.trim()) ? "" : extra.trim(); // "|300" is a size, not alt text
            return `![${alt}](${publishImage(sourceImage, fileName)})`;
        });
        // Links to other notes have nowhere to go on the site: keep the words.
        text = text.replace(WIKILINK, (match, target, shown) => (shown ?? target).trim());

        // Copy referenced images and point the links at /<kind>/images/...
        text = text.replace(IMAGE_LINK, (match, alt, imagePath, title = "") => {
            let decoded = imagePath;
            try {
                decoded = decodeURIComponent(imagePath);
            } catch {
                // keep the path as written
            }
            const sourceImage = path.resolve(path.dirname(file), "images", decoded);
            if (!isInside(sourceDir, sourceImage)) {
                warn(`${shownPath}: image "${imagePath}" points outside ${vaultFolder}/, left unchanged`);
                return match;
            }
            if (!fs.existsSync(sourceImage) || !fs.statSync(sourceImage).isFile()) {
                warn(`${shownPath}: missing image images/${decoded}`);
                return `![${alt}](/${kind}/images/${imagePath}${title})`;
            }
            return `![${alt}](${publishImage(sourceImage, decoded)}${title})`;
        });

        let output = text;
        if (publishByDefault) {
            // Fill in whatever frontmatter the note did not have, and write it all out.
            const { data, content } = matter(text);
            const { heading, rest } = takeHeading(content);
            const stat = fs.statSync(file);
            const created = stat.birthtime.getTime() > 0 ? stat.birthtime : stat.mtime;
            const frontmatter = {
                ...data,
                title: data.title ?? heading ?? path.basename(file, ".md"),
                date: data.date instanceof Date ? dateString(data.date) : (data.date ?? localDateString(created)),
                status: "public",
            };
            output = matter.stringify(heading && !data.title ? rest : content, frontmatter);
        }

        fs.writeFileSync(path.join(contentDir, name), output);
        copied += 1;
    }

    console.log(`  ${copied} public post(s) copied, ${skipped} non-public skipped`);
}

if (!fs.existsSync(VAULT)) {
    console.error(`Vault not found at ${VAULT}. Set the VAULT env var to your Obsidian vault path.`);
    console.error("Nothing was changed.");
    process.exit(1);
}

console.log(`Vault: ${VAULT}`);
KINDS.forEach(syncKind);
console.log(warnings ? `Done with ${warnings} warning(s).` : "Done.");
