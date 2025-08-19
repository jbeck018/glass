/**
 * Download Checksums Configuration
 * Static checksums and download URLs for external dependencies
 */

/**
 * Checksum entry for a downloadable resource
 */
export interface ChecksumEntry {
  /** Download URL for the resource */
  url: string;
  /** SHA256 checksum for verification (null skips verification) */
  sha256: string | null;
}

/**
 * Platform-specific download configuration
 */
export interface PlatformDownloads {
  /** macOS download configuration */
  mac?: ChecksumEntry;
  /** Windows download configuration */
  windows?: ChecksumEntry;
  /** Linux download configuration */
  linux?: ChecksumEntry;
  /** macOS DMG download configuration */
  dmg?: ChecksumEntry;
  /** Windows EXE download configuration */
  exe?: ChecksumEntry;
}

/**
 * Versioned binary downloads
 */
export interface VersionedBinaries {
  [version: string]: PlatformDownloads;
}

/**
 * Model downloads with checksums
 */
export interface ModelDownloads {
  [modelName: string]: ChecksumEntry;
}

/**
 * Provider download configuration
 */
export interface ProviderDownloads {
  /** Platform-specific installer downloads */
  dmg?: ChecksumEntry;
  exe?: ChecksumEntry;
  linux?: ChecksumEntry;
  /** Model files */
  models?: ModelDownloads;
  /** Versioned binary releases */
  binaries?: VersionedBinaries;
}

/**
 * Complete download checksums configuration
 */
export interface DownloadChecksums {
  /** Ollama provider downloads */
  ollama: ProviderDownloads;
  /** Whisper provider downloads */
  whisper: ProviderDownloads;
}

/**
 * Download checksums for external dependencies
 * TODO: Add actual checksums - null values skip checksum verification
 */
export const DOWNLOAD_CHECKSUMS: DownloadChecksums = {
  ollama: {
    dmg: {
      url: 'https://ollama.com/download/Ollama.dmg',
      sha256: null // TODO: 실제 체크섬 추가 필요 - null일 경우 체크섬 검증 스킵됨
    },
    exe: {
      url: 'https://ollama.com/download/OllamaSetup.exe',
      sha256: null // TODO: 실제 체크섬 추가 필요 - null일 경우 체크섬 검증 스킵됨
    },
    linux: {
      url: 'curl -fsSL https://ollama.com/install.sh | sh',
      sha256: null // TODO: 실제 체크섬 추가 필요 - null일 경우 체크섬 검증 스킵됨
    }
  },
  whisper: {
    models: {
      'whisper-tiny': {
        url: 'https://huggingface.co/ggml-org/whisper.cpp/resolve/main/ggml-tiny.bin',
        sha256: 'be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21'
      },
      'whisper-base': {
        url: 'https://huggingface.co/ggml-org/whisper.cpp/resolve/main/ggml-base.bin',
        sha256: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe'
      },
      'whisper-small': {
        url: 'https://huggingface.co/ggml-org/whisper.cpp/resolve/main/ggml-small.bin',
        sha256: '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b'
      },
      'whisper-medium': {
        url: 'https://huggingface.co/ggml-org/whisper.cpp/resolve/main/ggml-medium.bin',
        sha256: '6c14d5adee5f86394037b4e4e8b59f1673b6cee10e3cf0b11bbdbee79c156208'
      }
    },
    binaries: {
      'v1.7.6': {
        mac: {
          url: 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.7.6/whisper-cpp-v1.7.6-mac-x64.zip',
          sha256: null // TODO: 실제 체크섬 추가 필요 - null일 경우 체크섬 검증 스킵됨
        },
        windows: {
          url: 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.7.6/whisper-cpp-v1.7.6-win-x64.zip',
          sha256: null // TODO: 실제 체크섬 추가 필요 - null일 경우 체크섬 검증 스킵됨
        },
        linux: {
          url: 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.7.6/whisper-cpp-v1.7.6-linux-x64.tar.gz',
          sha256: null // TODO: 실제 체크섬 추가 필요 - null일 경우 체크섬 검증 스킵됨
        }
      }
    }
  }
};

/**
 * Type guard to check if a value is a valid checksum entry
 */
export function isValidChecksumEntry(value: unknown): value is ChecksumEntry {
  return (
    typeof value === 'object' &&
    value !== null &&
    'url' in value &&
    'sha256' in value &&
    typeof (value as ChecksumEntry).url === 'string' &&
    (typeof (value as ChecksumEntry).sha256 === 'string' || (value as ChecksumEntry).sha256 === null)
  );
}

/**
 * Get checksum entry for a specific provider and platform
 */
export function getChecksumEntry(
  provider: keyof DownloadChecksums,
  platform: string,
  version?: string
): ChecksumEntry | null {
  const providerConfig = DOWNLOAD_CHECKSUMS[provider];
  if (!providerConfig) return null;

  // Handle versioned binaries
  if (version && providerConfig.binaries?.[version]) {
    const versionConfig = providerConfig.binaries[version];
    const platformKey = platform as keyof PlatformDownloads;
    return versionConfig[platformKey] || null;
  }

  // Handle direct platform downloads
  const platformKey = platform as keyof ProviderDownloads;
  const entry = providerConfig[platformKey];
  return isValidChecksumEntry(entry) ? entry : null;
}

/**
 * Get model checksum entry
 */
export function getModelChecksumEntry(
  provider: keyof DownloadChecksums,
  modelName: string
): ChecksumEntry | null {
  const providerConfig = DOWNLOAD_CHECKSUMS[provider];
  if (!providerConfig?.models) return null;

  const entry = providerConfig.models[modelName];
  return isValidChecksumEntry(entry) ? entry : null;
}
