import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  applyEdits,
  modify,
  parse,
  printParseErrorCode,
  type FormattingOptions,
  type ParseError,
} from 'jsonc-parser';
import type { KeybindingEntry } from '../types/keybindings';

export const KEYFLOW_COMMAND_PREFIX = 'keyflow.';

export interface ReadKeybindingsResult {
  readonly ok: boolean;
  readonly exists: boolean;
  readonly filePath: string;
  readonly rawText: string;
  readonly contentHash: string;
  readonly entries: readonly KeybindingEntry[];
  readonly error?: string;
}

export interface WriteKeybindingsResult {
  readonly ok: boolean;
  readonly filePath: string;
  readonly backupPath?: string;
  readonly contentHash?: string;
  readonly modifiedCount: number;
  readonly errorCode?:
    | 'invalid_command'
    | 'malformed_jsonc'
    | 'external_modification'
    | 'io_error';
  readonly error?: string;
}

const DEFAULT_FORMATTING: FormattingOptions = {
  tabSize: 4,
  insertSpaces: true,
  eol: '\n',
};

function computeHash(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function detectFormatting(rawText: string): FormattingOptions {
  const eol = rawText.includes('\r\n') ? '\r\n' : '\n';
  const twoSpaceMatch = /^\s{2}"/m.test(rawText);
  const tabMatch = /^\t"/m.test(rawText);
  if (tabMatch) {
    return { tabSize: 4, insertSpaces: false, eol };
  }
  return {
    tabSize: twoSpaceMatch ? 2 : 4,
    insertSpaces: true,
    eol,
  };
}

function isKeybindingEntryLike(value: unknown): value is KeybindingEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.key === 'string' && typeof record.command === 'string';
}

export function isKeyFlowOwnedCommand(command: string): boolean {
  return command.startsWith(KEYFLOW_COMMAND_PREFIX);
}

export async function readKeybindingsFile(
  filePath: string,
): Promise<ReadKeybindingsResult> {
  let rawText = '';
  let exists = true;

  try {
    rawText = await fs.readFile(filePath, 'utf8');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      exists = false;
      rawText = '';
    } else {
      return {
        ok: false,
        exists: false,
        filePath,
        rawText: '',
        contentHash: computeHash(''),
        entries: [],
        error: `Failed to read keybindings.json: ${(err as Error).message}`,
      };
    }
  }

  const contentHash = computeHash(rawText);
  if (!exists || rawText.trim() === '') {
    return {
      ok: true,
      exists,
      filePath,
      rawText,
      contentHash,
      entries: [],
    };
  }

  const errors: ParseError[] = [];
  const parsed: unknown = parse(rawText, errors, {
    allowTrailingComma: true,
    disallowComments: false,
  });

  if (errors.length > 0) {
    const first = errors[0];
    return {
      ok: false,
      exists: true,
      filePath,
      rawText,
      contentHash,
      entries: [],
      error: `Malformed JSONC in keybindings.json (${printParseErrorCode(first.error)} at offset ${first.offset}).`,
    };
  }

  if (!Array.isArray(parsed)) {
    return {
      ok: false,
      exists: true,
      filePath,
      rawText,
      contentHash,
      entries: [],
      error: 'Malformed keybindings.json: root JSON value must be an array.',
    };
  }

  const entries = parsed.filter(isKeybindingEntryLike);
  return {
    ok: true,
    exists: true,
    filePath,
    rawText,
    contentHash,
    entries,
  };
}

async function createBackup(
  filePath: string,
  rawText: string,
): Promise<string> {
  const dir = path.dirname(filePath);
  const base = path.basename(filePath);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(dir, `${base}.keyflow-${stamp}.bak`);
  await fs.writeFile(backupPath, rawText, 'utf8');
  return backupPath;
}

async function applySafeMutation(
  filePath: string,
  expectedHash: string | undefined,
  mutator: (current: ReadKeybindingsResult) => {
    nextText: string;
    modifiedCount: number;
  },
): Promise<WriteKeybindingsResult> {
  // Re-read immediately before writing to detect external changes and malformed JSONC
  const latest = await readKeybindingsFile(filePath);
  if (!latest.ok) {
    return {
      ok: false,
      filePath,
      modifiedCount: 0,
      errorCode: 'malformed_jsonc',
      error: latest.error ?? 'Malformed JSONC in keybindings.json.',
    };
  }

  if (expectedHash !== undefined && latest.contentHash !== expectedHash) {
    return {
      ok: false,
      filePath,
      modifiedCount: 0,
      errorCode: 'external_modification',
      error:
        'Aborted write: keybindings.json was modified externally since it was last read.',
    };
  }

  const { nextText, modifiedCount } = mutator(latest);
  if (modifiedCount === 0) {
    return {
      ok: true,
      filePath,
      contentHash: latest.contentHash,
      modifiedCount: 0,
    };
  }

  try {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    let backupPath: string | undefined;
    if (latest.exists) {
      backupPath = await createBackup(filePath, latest.rawText);
    }
    await fs.writeFile(filePath, nextText, 'utf8');
    return {
      ok: true,
      filePath,
      backupPath,
      contentHash: computeHash(nextText),
      modifiedCount,
    };
  } catch (err) {
    return {
      ok: false,
      filePath,
      modifiedCount: 0,
      errorCode: 'io_error',
      error: `Failed to write keybindings.json: ${(err as Error).message}`,
    };
  }
}

export async function upsertKeyFlowBinding(
  filePath: string,
  entry: KeybindingEntry,
  expectedHash?: string,
): Promise<WriteKeybindingsResult> {
  if (!isKeyFlowOwnedCommand(entry.command)) {
    return {
      ok: false,
      filePath,
      modifiedCount: 0,
      errorCode: 'invalid_command',
      error: `Refusing to write non-KeyFlow command "${entry.command}" to keybindings.json.`,
    };
  }

  return applySafeMutation(filePath, expectedHash, (latest) => {
    const baseText =
      latest.rawText.trim() === '' ? '[\n]' : latest.rawText;
    const formatting =
      latest.rawText.trim() === ''
        ? DEFAULT_FORMATTING
        : detectFormatting(latest.rawText);

    const existingIndex = latest.entries.findIndex(
      (item) => item.command === entry.command,
    );

    const cleanEntry: KeybindingEntry = {
      key: entry.key,
      command: entry.command,
      ...(entry.when ? { when: entry.when } : {}),
    };

    const jsonPath =
      existingIndex >= 0 ? [existingIndex] : [latest.entries.length];
    const edits = modify(baseText, jsonPath, cleanEntry, {
      formattingOptions: formatting,
      isArrayInsertion: existingIndex < 0,
    });
    const nextText = applyEdits(baseText, edits);
    return { nextText, modifiedCount: 1 };
  });
}

export async function removeKeyFlowBinding(
  filePath: string,
  command: string,
  expectedHash?: string,
): Promise<WriteKeybindingsResult> {
  if (!isKeyFlowOwnedCommand(command)) {
    return {
      ok: false,
      filePath,
      modifiedCount: 0,
      errorCode: 'invalid_command',
      error: `Refusing to remove non-KeyFlow command "${command}" from keybindings.json.`,
    };
  }

  return applySafeMutation(filePath, expectedHash, (latest) => {
    const formatting = detectFormatting(latest.rawText);
    let currentText = latest.rawText;
    let modifiedCount = 0;

    // Remove in reverse index order so earlier indices remain valid
    for (let i = latest.entries.length - 1; i >= 0; i--) {
      if (latest.entries[i].command === command) {
        const edits = modify(currentText, [i], undefined, {
          formattingOptions: formatting,
        });
        currentText = applyEdits(currentText, edits);
        modifiedCount++;
      }
    }

    return { nextText: currentText, modifiedCount };
  });
}

export async function resetKeyFlowBindings(
  filePath: string,
  expectedHash?: string,
): Promise<WriteKeybindingsResult> {
  return applySafeMutation(filePath, expectedHash, (latest) => {
    const formatting = detectFormatting(latest.rawText);
    let currentText = latest.rawText;
    let modifiedCount = 0;

    for (let i = latest.entries.length - 1; i >= 0; i--) {
      if (isKeyFlowOwnedCommand(latest.entries[i].command)) {
        const edits = modify(currentText, [i], undefined, {
          formattingOptions: formatting,
        });
        currentText = applyEdits(currentText, edits);
        modifiedCount++;
      }
    }

    return { nextText: currentText, modifiedCount };
  });
}
