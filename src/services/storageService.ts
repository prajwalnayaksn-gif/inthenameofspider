export type MediaCategory = 'avatars' | 'documents' | 'posters' | 'posts';

export const ALLOWED_MEDIA_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'video/mp4',
]);

export const MAX_STORAGE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ZeroStorageConsistencyCheck {
  field: string;
  status: 'MATCH' | 'PARTIAL' | 'MISMATCH' | 'MISSING';
  note: string;
}

export interface ZeroStorageVerificationReport {
  status: 'READY_FOR_ADMIN_CHECK' | 'FLAGGED_FOR_ADMIN_REVIEW';
  applicantRole: 'athlete' | 'scout';
  extractedDetails: {
    fileName: string;
    mimeType: string;
    byteSizeDiscarded: number;
    holderNameExtracted: string;
    dobExtracted: string;
    organisationRef?: string;
    identityDocRef?: string;
  };
  consistencyChecks: ZeroStorageConsistencyCheck[];
  suspiciousFlags: string[];
  zeroStorageConfirmed: true;
  rawFileBytesStored: 0;
  requiresAdminApproval: true;
  autoApproveAllowed: false;
  submittedAt: string;
}

export interface StorageUploadResult {
  url: string | null;
  storagePath: string;
  storageMode: 'zero_storage_discarded' | 'compressed_fallback' | 'reference_only';
  bucketConfigured: false;
  warning?: string;
}

export function validateUploadFile(file: File, allowPdf = true): void {
  if (!ALLOWED_MEDIA_MIMES.has(file.type)) {
    throw new Error('Unsupported file type. Allowed formats: JPG, PNG, WebP, MP4, or PDF.');
  }
  if (!allowPdf && file.type === 'application/pdf') {
    throw new Error('Please upload a JPG, PNG, or WebP image for this slot.');
  }
  if (file.size > MAX_STORAGE_FILE_BYTES) {
    throw new Error('File exceeds the 5 MB maximum upload size.');
  }
}

export async function buildCompressedAvatarPreview(
  file: File,
  maxBytes = 90000
): Promise<string | undefined> {
  if (!file.type.startsWith('image/') || typeof document === 'undefined') {
    return undefined;
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image preview decode failed'));
      el.src = objectUrl;
    });
    const maxDim = 480;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, width, height);
    for (const q of [0.76, 0.6, 0.45, 0.34]) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= maxBytes) {
        return dataUrl;
      }
    }
    return undefined;
  } catch {
    return undefined;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Extracts printable ASCII/UTF-8 text runs from PDFs/text-bearing files purely in browser memory.
 * For scanned images/binary PDFs without a text layer, returns empty string so manual review is flagged.
 */
async function extractInMemoryText(file: File): Promise<string> {
  if (file.type.startsWith('text/') || file.type === 'application/pdf') {
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      // Extract only readable ASCII runs (>= 3 chars) to avoid binary noise
      const decoder = new TextDecoder('latin1');
      const raw = decoder.decode(bytes.subarray(0, Math.min(bytes.length, 512 * 1024)));
      const matches = raw.match(/[A-Za-z0-9@.,:/\-_ ]{4,120}/g) || [];
      return matches.slice(0, 600).join(' ').slice(0, 20000);
    } catch {
      return '';
    }
  }
  return '';
}

function runLocalConsistencyCheck(params: {
  applicantRole: 'athlete' | 'scout';
  fullName: string;
  dateOfBirth?: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  extractedText: string;
  organisationName?: string;
  identityDocRef?: string;
}): ZeroStorageVerificationReport {
  const flags: string[] = [];
  const checks: ZeroStorageConsistencyCheck[] = [];
  const textNorm = normalizeText(params.extractedText);
  const nameTokens = normalizeText(params.fullName)
    .split(' ')
    .filter((t) => t.length >= 2);

  let holderNameExtracted = 'Not extracted (scanned image/binary PDF — manual admin check)';
  if (textNorm.length > 0 && nameTokens.length > 0) {
    const matched = nameTokens.filter((t) => textNorm.includes(t));
    if (matched.length === nameTokens.length) {
      holderNameExtracted = params.fullName;
      checks.push({
        field: 'Full Name',
        status: 'MATCH',
        note: 'All profile name tokens matched in-memory document text.',
      });
    } else if (matched.length > 0) {
      holderNameExtracted = matched.join(' ');
      checks.push({
        field: 'Full Name',
        status: 'PARTIAL',
        note: `Partial name match (${matched.length}/${nameTokens.length} tokens). Admin check advised.`,
      });
      flags.push('Partial name match between profile and uploaded document.');
    } else {
      checks.push({
        field: 'Full Name',
        status: 'MISMATCH',
        note: 'Profile name was not found in extracted document text.',
      });
      flags.push('Name mismatch detected between profile and uploaded document.');
    }
  } else {
    checks.push({
      field: 'Full Name',
      status: 'MISSING',
      note: 'No selectable text layer detected (scanned image/PDF). Manual admin check required.',
    });
  }

  let dobExtracted = 'Not extracted';
  if (params.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(params.dateOfBirth)) {
    const [yyyy, mm, dd] = params.dateOfBirth.split('-');
    const candidateFormats = [
      `${yyyy}-${mm}-${dd}`,
      `${dd}/${mm}/${yyyy}`,
      `${dd}-${mm}-${yyyy}`,
      `${dd}.${mm}.${yyyy}`,
      `${Number(dd)}/${Number(mm)}/${yyyy}`,
      `${Number(dd)}-${Number(mm)}-${yyyy}`,
    ];
    if (textNorm.length > 0) {
      const lower = params.extractedText.toLowerCase();
      const hit = candidateFormats.find((f) => lower.includes(f));
      if (hit) {
        dobExtracted = params.dateOfBirth;
        checks.push({
          field: 'Date of Birth',
          status: 'MATCH',
          note: `Matched DOB (${hit}) in memory.`,
        });
      } else if (lower.includes(yyyy)) {
        dobExtracted = yyyy;
        checks.push({
          field: 'Date of Birth',
          status: 'PARTIAL',
          note: `Birth year ${yyyy} found; confirm exact date manually.`,
        });
        flags.push('Only birth year matched document text; verify exact DOB manually.');
      } else {
        checks.push({
          field: 'Date of Birth',
          status: 'MISMATCH',
          note: 'Profile DOB not found in extracted document text.',
        });
        flags.push('Date of Birth mismatch or unreadable DOB in document text.');
      }
    } else {
      checks.push({
        field: 'Date of Birth',
        status: 'MISSING',
        note: 'No text layer detected for DOB check. Manual admin confirmation required.',
      });
    }
  }

  if (params.byteSize > 0 && params.byteSize < 4 * 1024) {
    flags.push('Selected file is very small (<4 KB) and may be blank or cropped.');
  }

  const hasMismatch = checks.some((c) => c.status === 'MISMATCH');
  return {
    status:
      hasMismatch || flags.length >= 2 ? 'FLAGGED_FOR_ADMIN_REVIEW' : 'READY_FOR_ADMIN_CHECK',
    applicantRole: params.applicantRole,
    extractedDetails: {
      fileName: params.fileName.slice(0, 120),
      mimeType: params.mimeType.slice(0, 60),
      byteSizeDiscarded: params.byteSize,
      holderNameExtracted,
      dobExtracted,
      ...(params.organisationName ? { organisationRef: params.organisationName.slice(0, 120) } : {}),
      ...(params.identityDocRef ? { identityDocRef: params.identityDocRef.slice(0, 120) } : {}),
    },
    consistencyChecks: checks,
    suspiciousFlags: flags,
    zeroStorageConfirmed: true,
    rawFileBytesStored: 0,
    requiresAdminApproval: true,
    autoApproveAllowed: false,
    submittedAt: new Date().toISOString(),
  };
}

/**
 * Zero-Storage "Verify-and-Discard" workflow:
 * 1. Reads uploaded file strictly in memory.
 * 2. Validates Name & Date of Birth consistency (locally or via /api/verification/precheck-document).
 * 3. Immediately discards raw file buffers so 0 bytes of files are stored in any bucket or Firestore doc.
 * 4. Returns a lightweight (~1 KB) JSON verification report for Admin review.
 */
export async function runVerifyAndDiscardPrecheck(params: {
  file: File;
  applicantRole: 'athlete' | 'scout';
  fullName: string;
  dateOfBirth?: string;
  organisationName?: string;
  identityDocRef?: string;
  idToken?: string | null;
}): Promise<ZeroStorageVerificationReport> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!allowed.includes(params.file.type)) {
    throw new Error('Upload a PDF, JPG, PNG, or WebP document for in-memory verification.');
  }
  if (params.file.size > 5 * 1024 * 1024) {
    throw new Error('Document must be 5 MB or smaller.');
  }

  let extractedText = await extractInMemoryText(params.file);
  const fileName = params.file.name.slice(0, 120);
  const mimeType = params.file.type;
  const byteSize = params.file.size;

  try {
    if (params.idToken) {
      const response = await fetch('/api/verification/precheck-document', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Firebase-Auth': params.idToken,
        },
        body: JSON.stringify({
          applicantRole: params.applicantRole,
          fullName: params.fullName,
          dateOfBirth: params.dateOfBirth,
          fileName,
          mimeType,
          byteSize,
          extractedText,
          organisationName: params.organisationName,
          identityDocRef: params.identityDocRef,
        }),
      });
      if (response.ok) {
        const data = (await response.json()) as Partial<ZeroStorageVerificationReport> & {
          analyzedAt?: string;
        };
        if (data.status && data.extractedDetails && Array.isArray(data.consistencyChecks)) {
          return {
            status: data.status,
            applicantRole: params.applicantRole,
            extractedDetails: data.extractedDetails,
            consistencyChecks: data.consistencyChecks,
            suspiciousFlags: Array.isArray(data.suspiciousFlags) ? data.suspiciousFlags : [],
            zeroStorageConfirmed: true,
            rawFileBytesStored: 0,
            requiresAdminApproval: true,
            autoApproveAllowed: false,
            submittedAt: data.analyzedAt || new Date().toISOString(),
          };
        }
      }
    }
    return runLocalConsistencyCheck({
      applicantRole: params.applicantRole,
      fullName: params.fullName,
      dateOfBirth: params.dateOfBirth,
      fileName,
      mimeType,
      byteSize,
      extractedText,
      organisationName: params.organisationName,
      identityDocRef: params.identityDocRef,
    });
  } catch {
    return runLocalConsistencyCheck({
      applicantRole: params.applicantRole,
      fullName: params.fullName,
      dateOfBirth: params.dateOfBirth,
      fileName,
      mimeType,
      byteSize,
      extractedText,
      organisationName: params.organisationName,
      identityDocRef: params.identityDocRef,
    });
  } finally {
    // Immediately clear raw extracted text reference from memory (0 bytes stored)
    extractedText = '';
  }
}
