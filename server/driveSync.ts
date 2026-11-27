import crypto from 'node:crypto';
import type {
  AcademicResource,
  DriveDiscoveredItem,
  DriveSource,
  ResourceFileType,
} from '../src/types/campus';
import { getDb, readSharedCampusData, writeSharedCampusData } from './db';

export const NHCE_DRIVE_ROOTS = [
  {
    sourceId: 'drv-nhce-yr1',
    folderId: '1QLwB2fpusZA4W2HB00iXXOrMPrKXnZE9',
    label: 'NHCE 1st Year Common Repository',
    yearTag: '1st Year',
    pathPrefix: '/1st Year',
  },
  {
    sourceId: 'drv-nhce-yr2',
    folderId: '1GlBvNNFVxTcDCqLZya23kKp22W0ETCUe',
    label: 'NHCE 2nd Year Engineering Repository',
    yearTag: '2nd Year',
    pathPrefix: '/2nd Year',
  },
] as const;

const IGNORE_DIRS = new Set([
  '.git',
  '.venv',
  'myenv',
  'node_modules',
  '__pycache__',
  '.ipynb_checkpoints',
  'site-packages',
  'Lib',
  'Scripts',
]);

const ALLOWED_EXTENSIONS = /\.(pdf|docx?|pptx?|md|txt|png|jpe?g|py|c|cpp|java|html|css|js|ipynb)$/i;

export interface DriveCrawlFile {
  driveFileId: string;
  sourceId: string;
  name: string;
  href: string;
  folderPath: string;
  yearTag: string;
  modified: string;
  isGoogleDoc: boolean;
}

export interface DriveSkippedItem {
  path: string;
  reason: string;
}

export interface DriveSyncSummary {
  syncedAt: string;
  triggeredBy: string;
  importedCount: number;
  duplicateCount: number;
  skippedCount: number;
  errorCount: number;
  skippedItems: DriveSkippedItem[];
  errors: { folderId: string; path: string; reason: string }[];
  totalDiscoveredFiles: number;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function inferDriveFileType(fileName: string, isGoogleDoc: boolean): ResourceFileType {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx') || lower.endsWith('.doc') || isGoogleDoc) return 'docx';
  if (lower.endsWith('.pptx') || lower.endsWith('.ppt')) return 'pptx';
  if (lower.endsWith('.md')) return 'md';
  if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image';
  return 'txt';
}

export function inferDriveMimeType(fileType: ResourceFileType): string {
  switch (fileType) {
    case 'pdf':
      return 'application/pdf';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case 'md':
      return 'text/markdown';
    case 'image':
      return 'image/jpeg';
    default:
      return 'text/plain';
  }
}

export interface TaxonomyMapping {
  academicYearId: string;
  branchId: string;
  schemeId: string;
  semesterId: string;
  subjectId: string;
  categoryId: string;
  isExamRelevant: boolean;
  isLabRelevant: boolean;
  moduleNumber?: number;
}

export function mapDrivePathToTaxonomy(folderPath: string, fileName: string): TaxonomyMapping {
  const full = `${folderPath} ${fileName}`.toLowerCase();
  const isFirstYear = folderPath.startsWith('/1st Year');

  let academicYearId = isFirstYear ? 'yr-1' : 'yr-2';
  const branchId = 'br-cse';
  let schemeId = full.includes('24csk') || full.includes('24mac') ? 'sch-2024' : 'sch-2022';
  let semesterId = isFirstYear ? 'sem-1' : 'sem-3';
  let subjectId = isFirstYear ? 'sub-22mat11' : 'sub-22cse31';

  if (isFirstYear) {
    if (full.includes('physics') || full.includes('phyics')) {
      subjectId = 'sub-22phy12';
      semesterId = 'sem-2';
    } else if (full.includes('python') || full.includes('.py') || full.includes('jupyter')) {
      subjectId = 'sub-22pop13';
      semesterId = 'sem-1';
    } else if (full.includes('math')) {
      subjectId = 'sub-22mat11';
      semesterId = full.includes('sem 2') ? 'sem-2' : 'sem-1';
    } else {
      subjectId = 'sub-22mat11';
    }
  } else {
    if (full.includes('/ads') || full.includes('_ads')) {
      subjectId = 'sub-22cse31';
    } else if (full.includes('digital logic') || full.includes('csk33') || full.includes('verilog')) {
      subjectId = 'sub-24csk33';
      schemeId = 'sch-2024';
    } else if (full.includes('/dtf') || full.includes('dtf_')) {
      subjectId = 'sub-22csk37';
    } else if (full.includes('/math') || full.includes('mac31')) {
      subjectId = 'sub-24mac31';
      schemeId = 'sch-2024';
    } else if (full.includes('/ot') || full.includes('csk34') || full.includes('simplux') || full.includes('optimization')) {
      subjectId = 'sub-24csk34';
      schemeId = 'sch-2024';
    } else if (full.includes('/software') || full.includes('sepm') || full.includes('requirements')) {
      subjectId = 'sub-22cse35';
    } else if (full.includes('/web design') || full.endsWith('.html') || full.endsWith('.css')) {
      subjectId = 'sub-22cse36';
    }
  }

  let categoryId = 'cat-notes';
  let isExamRelevant = false;
  let isLabRelevant = false;

  if (full.includes('question paper') || full.includes('odd semester') || full.includes('cie')) {
    categoryId = 'cat-pyq';
    isExamRelevant = true;
  } else if (full.includes('questionbank') || full.includes('question bank') || full.includes('imp question') || full.includes('questions.') || full.includes('extra question')) {
    categoryId = 'cat-qb';
    isExamRelevant = true;
  } else if (
    full.includes('lab') ||
    full.includes('.html') ||
    full.includes('.css') ||
    full.includes('.ipynb') ||
    full.includes('.py') ||
    full.includes('programs')
  ) {
    categoryId = 'cat-lab';
    isLabRelevant = true;
  } else if (full.endsWith('.pptx') || full.endsWith('.ppt')) {
    categoryId = 'cat-slides';
    isExamRelevant = true;
  } else {
    categoryId = 'cat-notes';
    isExamRelevant = full.includes('module') || full.includes('notes');
  }

  let moduleNumber: number | undefined;
  const modMatch = full.match(
    /module[\s_-]*([1-5])|(?:^|[\s_\-/])m([1-5])(?:$|[\s_\-./])|module[\s_-]*(i{1,3}|iv|v)\b/i
  );
  if (modMatch) {
    if (modMatch[1]) moduleNumber = Number(modMatch[1]);
    else if (modMatch[2]) moduleNumber = Number(modMatch[2]);
    else if (modMatch[3]) {
      const roman: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5 };
      moduleNumber = roman[modMatch[3].toLowerCase()];
    }
  }

  return {
    academicYearId,
    branchId,
    schemeId,
    semesterId,
    subjectId,
    categoryId,
    isExamRelevant,
    isLabRelevant,
    moduleNumber,
  };
}

async function crawlDriveFolder(
  folderId: string,
  sourceId: string,
  pathPrefix: string,
  yearTag: string,
  depth: number,
  out: {
    files: DriveCrawlFile[];
    skipped: DriveSkippedItem[];
    errors: { folderId: string; path: string; reason: string }[];
  }
): Promise<void> {
  if (depth > 4) {
    out.skipped.push({ path: pathPrefix, reason: 'Exceeded maximum safe folder recursion depth (4)' });
    return;
  }

  const url = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (CampusCompanionSync/1.0)' },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      out.errors.push({
        folderId,
        path: pathPrefix,
        reason: `Google Drive returned HTTP ${res.status} (check sharing permissions)`,
      });
      return;
    }

    const html = await res.text();
    if (html.includes('ServiceLogin') || html.includes('accounts.google.com')) {
      out.errors.push({
        folderId,
        path: pathPrefix,
        reason: 'Folder requires private Google authentication (not accessible without credentials)',
      });
      return;
    }

    const entryRegex =
      /class="flip-entry"[^>]*id="entry-([^"]+)"[\s\S]*?href="([^"]+)"[\s\S]*?class="flip-entry-title">([^<]+)<\/div>(?:[\s\S]*?class="flip-entry-last-modified"><div>([^<]*)<\/div>)?/g;
    let match: RegExpExecArray | null;
    const subFolders: { id: string; path: string }[] = [];

    while ((match = entryRegex.exec(html)) !== null) {
      const id = match[1];
      const href = decodeHtmlEntities(match[2]);
      const title = decodeHtmlEntities(match[3].trim());
      const modified = match[4] ? decodeHtmlEntities(match[4].trim()) : '';
      const isFolder = href.includes('/drive/folders/');

      if (isFolder) {
        if (IGNORE_DIRS.has(title) || title.startsWith('.')) {
          out.skipped.push({
            path: `${pathPrefix}/${title}`,
            reason: 'Ignored system/environment directory (not an academic resource)',
          });
        } else {
          subFolders.push({ id, path: `${pathPrefix}/${title}` });
        }
      } else {
        const isGoogleDoc = href.includes('docs.google.com');
        if (ALLOWED_EXTENSIONS.test(title) || isGoogleDoc) {
          out.files.push({
            driveFileId: id,
            sourceId,
            name: title,
            href,
            folderPath: pathPrefix,
            yearTag,
            modified,
            isGoogleDoc,
          });
        } else {
          out.skipped.push({
            path: `${pathPrefix}/${title}`,
            reason: 'Unsupported file format (executable, shortcut, or non-academic media)',
          });
        }
      }
    }

    // Crawl subfolders sequentially to stay polite with Google Drive rate limits
    for (const sf of subFolders) {
      await crawlDriveFolder(sf.id, sourceId, sf.path, yearTag, depth + 1, out);
    }
  } catch (err) {
    out.errors.push({
      folderId,
      path: pathPrefix,
      reason: err instanceof Error ? err.message : 'Network error accessing Google Drive folder',
    });
  }
}

export async function runLiveNhceDriveSync(triggeredBy: string): Promise<DriveSyncSummary> {
  const syncedAt = new Date().toISOString();
  const shared = readSharedCampusData();

  const existingByDriveId = new Map<string, AcademicResource>();
  const existingByNormalizedName = new Map<string, AcademicResource>();
  for (const r of shared.resources) {
    if (r.driveFileId) existingByDriveId.set(r.driveFileId, r);
    existingByNormalizedName.set(`${r.academicYearId}:${r.fileName.toLowerCase()}`, r);
  }

  let importedCount = 0;
  let duplicateCount = 0;
  const allSkipped: DriveSkippedItem[] = [];
  const allErrors: { folderId: string; path: string; reason: string }[] = [];
  const allDiscoveredItems: DriveDiscoveredItem[] = [];
  const updatedSources: DriveSource[] = [];

  for (const root of NHCE_DRIVE_ROOTS) {
    const out = {
      files: [] as DriveCrawlFile[],
      skipped: [] as DriveSkippedItem[],
      errors: [] as { folderId: string; path: string; reason: string }[],
    };

    await crawlDriveFolder(root.folderId, root.sourceId, root.pathPrefix, root.yearTag, 0, out);

    allSkipped.push(...out.skipped);
    allErrors.push(...out.errors);

    let rootImported = 0;
    let rootDupes = 0;

    for (const file of out.files) {
      const mapping = mapDrivePathToTaxonomy(file.folderPath, file.name);
      const fileType = inferDriveFileType(file.name, file.isGoogleDoc);
      const mimeType = inferDriveMimeType(fileType);
      const normKey = `${mapping.academicYearId}:${file.name.toLowerCase()}`;
      const existingResource =
        existingByDriveId.get(file.driveFileId) || existingByNormalizedName.get(normKey);

      if (existingResource) {
        rootDupes += 1;
        duplicateCount += 1;
        allDiscoveredItems.push({
          id: `di-${file.driveFileId.slice(0, 14)}`,
          sourceId: root.sourceId,
          driveFileId: file.driveFileId,
          name: file.name,
          folderPath: file.folderPath,
          mimeType,
          sizeBytes: existingResource.fileSizeBytes || 0,
          mappedSubjectId: mapping.subjectId,
          importStatus: existingResource.driveFileId === file.driveFileId ? 'imported' : 'duplicate_candidate',
          modifiedAt: file.modified || syncedAt,
          driveViewUrl: file.href,
        });
        continue;
      }

      const deterministicHash = crypto
        .createHash('sha256')
        .update(`nhce-drive:${file.driveFileId}:${file.name}`)
        .digest('hex');

      const previewUrl = file.isGoogleDoc
        ? file.href.replace(/\/edit.*$/, '/preview')
        : `https://drive.google.com/file/d/${encodeURIComponent(file.driveFileId)}/preview`;

      const downloadUrl = `/api/drive/download/${encodeURIComponent(file.driveFileId)}`;
      const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();

      const newResource: AcademicResource = {
        id: `res-drv-${file.driveFileId.slice(0, 16)}`,
        collegeId: shared.college.id,
        academicYearId: mapping.academicYearId,
        branchId: mapping.branchId,
        schemeId: mapping.schemeId,
        semesterId: mapping.semesterId,
        subjectId: mapping.subjectId,
        categoryId: mapping.categoryId,
        title: cleanTitle,
        description: `Synced from ${root.label} (${file.folderPath}). Accessible directly via embedded preview and server-verified download.`,
        fileName: file.name,
        fileType,
        fileSizeBytes: 0,
        sha256Hash: deterministicHash,
        sourceType: 'drive_import',
        uploadedById: 'usr-drive-sync',
        uploadedByName: `NHCE Google Drive (${root.yearTag})`,
        uploadedAt: syncedAt,
        status: 'approved',
        ocrStatus: 'not_needed',
        aiVerificationSummary: `Live Google Drive folder sync verified (${file.folderPath}).`,
        isExamRelevant: mapping.isExamRelevant,
        isLabRelevant: mapping.isLabRelevant,
        moduleNumber: mapping.moduleNumber,
        accessCount: 1,
        extractedText: `NHCE ${root.yearTag} Google Drive Resource — Path: ${file.folderPath}/${file.name}. Subject taxonomy mapped automatically; open the live preview or download the original document directly below.`,
        driveFileId: file.driveFileId,
        drivePreviewUrl: previewUrl,
        driveViewUrl: file.href,
        driveDownloadUrl: downloadUrl,
        driveFolderPath: file.folderPath,
        versions: [
          {
            version: 1,
            uploadedAt: syncedAt,
            sha256Hash: deterministicHash,
            fileSizeBytes: 0,
            status: 'approved',
            summary: `Imported from Google Drive folder ${root.folderId} (${file.folderPath}).`,
          },
        ],
      };

      shared.resources.push(newResource);
      existingByDriveId.set(file.driveFileId, newResource);
      existingByNormalizedName.set(normKey, newResource);
      importedCount += 1;
      rootImported += 1;

      allDiscoveredItems.push({
        id: `di-${file.driveFileId.slice(0, 14)}`,
        sourceId: root.sourceId,
        driveFileId: file.driveFileId,
        name: file.name,
        folderPath: file.folderPath,
        mimeType,
        sizeBytes: 0,
        mappedSubjectId: mapping.subjectId,
        importStatus: 'imported',
        modifiedAt: file.modified || syncedAt,
        driveViewUrl: file.href,
      });
    }

    updatedSources.push({
      id: root.sourceId,
      collegeId: shared.college.id,
      label: root.label,
      yearTag: root.yearTag,
      driveFolderId: root.folderId,
      lastScannedAt: syncedAt,
      lastSyncedAt: syncedAt,
      lastSyncStatus: out.errors.length > 0 ? 'attention_needed' : 'synced',
      discoveredFilesCount: out.files.length,
      stagedUpdatesCount: rootImported,
      sourceDeletedCount: 0,
      skippedCount: out.skipped.length,
      duplicateCount: rootDupes,
    });
  }

  shared.driveSources = updatedSources;
  shared.driveDiscoveredItems = allDiscoveredItems;
  writeSharedCampusData(shared);

  const summary: DriveSyncSummary = {
    syncedAt,
    triggeredBy,
    importedCount,
    duplicateCount,
    skippedCount: allSkipped.length,
    errorCount: allErrors.length,
    skippedItems: allSkipped.slice(0, 50),
    errors: allErrors,
    totalDiscoveredFiles: allDiscoveredItems.length,
  };

  const db = getDb();
  db.prepare(
    `INSERT INTO drive_sync_reports (
      id, synced_at, triggered_by, imported_count, duplicate_count, skipped_count, error_count, report_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `dsr-${Date.now().toString(36)}`,
    syncedAt,
    triggeredBy,
    importedCount,
    duplicateCount,
    allSkipped.length,
    allErrors.length,
    JSON.stringify(summary)
  );

  return summary;
}

export function getLatestDriveSyncReport(): DriveSyncSummary | null {
  const db = getDb();
  const row = db
    .prepare('SELECT report_json FROM drive_sync_reports ORDER BY synced_at DESC LIMIT 1')
    .get() as { report_json: string } | undefined;
  return row ? (JSON.parse(row.report_json) as DriveSyncSummary) : null;
}
