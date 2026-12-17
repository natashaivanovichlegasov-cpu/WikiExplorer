export interface InlineDiffSegment {
  type: 'equal' | 'added' | 'removed';
  text: string;
}

export interface SideBySideDiffRow {
  kind: 'context' | 'change' | 'separator';
  oldLineNumber: number | null;
  newLineNumber: number | null;
  oldSegments: InlineDiffSegment[] | null;
  newSegments: InlineDiffSegment[] | null;
  oldType: 'equal' | 'removed' | 'empty';
  newType: 'equal' | 'added' | 'empty';
  omittedCount?: number;
}

export interface UnifiedDiffRow {
  kind: 'context' | 'removed' | 'added' | 'separator';
  oldLineNumber: number | null;
  newLineNumber: number | null;
  segments: InlineDiffSegment[];
  omittedCount?: number;
}

export interface RevisionDiffResult {
  hasChanges: boolean;
  titleChanged: boolean;
  oldTitleSegments: InlineDiffSegment[];
  newTitleSegments: InlineDiffSegment[];
  addedLines: number;
  removedLines: number;
  charDelta: number;
  sideBySideRows: SideBySideDiffRow[];
  unifiedRows: UnifiedDiffRow[];
  allSideBySideRows: SideBySideDiffRow[];
  allUnifiedRows: UnifiedDiffRow[];
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

function splitLines(text: string): string[] {
  const norm = normalizeNewlines(text);
  if (norm === '') return [];
  return norm.split('\n');
}

function tokenizeWords(line: string): string[] {
  if (!line) return [];
  return line.match(/\s+|\w+|[^\s\w]+/gu) ?? [line];
}

function computeInlineDiff(
  oldLine: string,
  newLine: string
): { oldSegments: InlineDiffSegment[]; newSegments: InlineDiffSegment[] } {
  if (oldLine === newLine) {
    return {
      oldSegments: [{ type: 'equal', text: oldLine }],
      newSegments: [{ type: 'equal', text: newLine }],
    };
  }

  const oldTokens = tokenizeWords(oldLine);
  const newTokens = tokenizeWords(newLine);

  if (oldTokens.length * newTokens.length > 40000) {
    return {
      oldSegments: [{ type: 'removed', text: oldLine }],
      newSegments: [{ type: 'added', text: newLine }],
    };
  }

  let prefix = 0;
  while (
    prefix < oldTokens.length &&
    prefix < newTokens.length &&
    oldTokens[prefix] === newTokens[prefix]
  ) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < oldTokens.length - prefix &&
    suffix < newTokens.length - prefix &&
    oldTokens[oldTokens.length - 1 - suffix] ===
      newTokens[newTokens.length - 1 - suffix]
  ) {
    suffix++;
  }

  const midOld = oldTokens.slice(prefix, oldTokens.length - suffix);
  const midNew = newTokens.slice(prefix, newTokens.length - suffix);
  const m = midOld.length;
  const n = midNew.length;

  const oldSegs: InlineDiffSegment[] = [];
  const newSegs: InlineDiffSegment[] = [];

  if (prefix > 0) {
    const prefixText = oldTokens.slice(0, prefix).join('');
    oldSegs.push({ type: 'equal', text: prefixText });
    newSegs.push({ type: 'equal', text: prefixText });
  }

  if (m > 0 || n > 0) {
    const stride = n + 1;
    const dp = new Uint16Array((m + 1) * stride);
    for (let i = m - 1; i >= 0; i--) {
      const rowOffset = i * stride;
      const nextRowOffset = (i + 1) * stride;
      for (let j = n - 1; j >= 0; j--) {
        if (midOld[i] === midNew[j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + j + 1];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midOld[i] === midNew[j]) {
        oldSegs.push({ type: 'equal', text: midOld[i] });
        newSegs.push({ type: 'equal', text: midNew[j] });
        i++;
        j++;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
        oldSegs.push({ type: 'removed', text: midOld[i] });
        i++;
      } else {
        newSegs.push({ type: 'added', text: midNew[j] });
        j++;
      }
    }
    while (i < m) {
      oldSegs.push({ type: 'removed', text: midOld[i] });
      i++;
    }
    while (j < n) {
      newSegs.push({ type: 'added', text: midNew[j] });
      j++;
    }
  }

  if (suffix > 0) {
    const suffixText = oldTokens.slice(oldTokens.length - suffix).join('');
    oldSegs.push({ type: 'equal', text: suffixText });
    newSegs.push({ type: 'equal', text: suffixText });
  }

  return {
    oldSegments: mergeSegments(oldSegs),
    newSegments: mergeSegments(newSegs),
  };
}

function mergeSegments(segs: InlineDiffSegment[]): InlineDiffSegment[] {
  const out: InlineDiffSegment[] = [];
  for (const s of segs) {
    if (!s.text) continue;
    const prev = out[out.length - 1];
    if (prev && prev.type === s.type) {
      prev.text += s.text;
    } else {
      out.push({ ...s });
    }
  }
  return out;
}

interface RawLineOp {
  type: 'equal' | 'removed' | 'added';
  line: string;
  oldLineNumber: number | null;
  newLineNumber: number | null;
}

function computeLineOps(oldLines: string[], newLines: string[]): RawLineOp[] {
  let prefix = 0;
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < oldLines.length - prefix &&
    suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] ===
      newLines[newLines.length - 1 - suffix]
  ) {
    suffix++;
  }

  const ops: RawLineOp[] = [];
  for (let k = 0; k < prefix; k++) {
    ops.push({
      type: 'equal',
      line: oldLines[k],
      oldLineNumber: k + 1,
      newLineNumber: k + 1,
    });
  }

  const midOld = oldLines.slice(prefix, oldLines.length - suffix);
  const midNew = newLines.slice(prefix, newLines.length - suffix);
  const m = midOld.length;
  const n = midNew.length;

  if (m * n <= 160000) {
    const stride = n + 1;
    const dp = new Uint16Array((m + 1) * stride);
    for (let i = m - 1; i >= 0; i--) {
      const rowOffset = i * stride;
      const nextRowOffset = (i + 1) * stride;
      for (let j = n - 1; j >= 0; j--) {
        if (midOld[i] === midNew[j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + j + 1];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midOld[i] === midNew[j]) {
        ops.push({
          type: 'equal',
          line: midOld[i],
          oldLineNumber: prefix + i + 1,
          newLineNumber: prefix + j + 1,
        });
        i++;
        j++;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
        ops.push({
          type: 'removed',
          line: midOld[i],
          oldLineNumber: prefix + i + 1,
          newLineNumber: null,
        });
        i++;
      } else {
        ops.push({
          type: 'added',
          line: midNew[j],
          oldLineNumber: null,
          newLineNumber: prefix + j + 1,
        });
        j++;
      }
    }
    while (i < m) {
      ops.push({
        type: 'removed',
        line: midOld[i],
        oldLineNumber: prefix + i + 1,
        newLineNumber: null,
      });
      i++;
    }
    while (j < n) {
      ops.push({
        type: 'added',
        line: midNew[j],
        oldLineNumber: null,
        newLineNumber: prefix + j + 1,
      });
      j++;
    }
  } else {
    for (let i = 0; i < m; i++) {
      ops.push({
        type: 'removed',
        line: midOld[i],
        oldLineNumber: prefix + i + 1,
        newLineNumber: null,
      });
    }
    for (let j = 0; j < n; j++) {
      ops.push({
        type: 'added',
        line: midNew[j],
        oldLineNumber: null,
        newLineNumber: prefix + j + 1,
      });
    }
  }

  for (let k = 0; k < suffix; k++) {
    const oldIdx = oldLines.length - suffix + k;
    const newIdx = newLines.length - suffix + k;
    ops.push({
      type: 'equal',
      line: oldLines[oldIdx],
      oldLineNumber: oldIdx + 1,
      newLineNumber: newIdx + 1,
    });
  }

  return ops;
}

function collapseSideBySideContext(
  rows: SideBySideDiffRow[],
  contextRadius: number
): SideBySideDiffRow[] {
  const keep = new Array<boolean>(rows.length).fill(false);
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].kind === 'change') {
      const start = Math.max(0, i - contextRadius);
      const end = Math.min(rows.length - 1, i + contextRadius);
      for (let k = start; k <= end; k++) keep[k] = true;
    }
  }
  const result: SideBySideDiffRow[] = [];
  let i = 0;
  while (i < rows.length) {
    if (keep[i]) {
      result.push(rows[i]);
      i++;
    } else {
      let skipped = 0;
      while (i < rows.length && !keep[i]) {
        skipped++;
        i++;
      }
      result.push({
        kind: 'separator',
        oldLineNumber: null,
        newLineNumber: null,
        oldSegments: null,
        newSegments: null,
        oldType: 'empty',
        newType: 'empty',
        omittedCount: skipped,
      });
    }
  }
  return result;
}

function collapseUnifiedContext(
  rows: UnifiedDiffRow[],
  contextRadius: number
): UnifiedDiffRow[] {
  const keep = new Array<boolean>(rows.length).fill(false);
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].kind === 'removed' || rows[i].kind === 'added') {
      const start = Math.max(0, i - contextRadius);
      const end = Math.min(rows.length - 1, i + contextRadius);
      for (let k = start; k <= end; k++) keep[k] = true;
    }
  }
  const result: UnifiedDiffRow[] = [];
  let i = 0;
  while (i < rows.length) {
    if (keep[i]) {
      result.push(rows[i]);
      i++;
    } else {
      let skipped = 0;
      while (i < rows.length && !keep[i]) {
        skipped++;
        i++;
      }
      result.push({
        kind: 'separator',
        oldLineNumber: null,
        newLineNumber: null,
        segments: [],
        omittedCount: skipped,
      });
    }
  }
  return result;
}

export function computeRevisionDiff(
  oldTitle: string,
  oldContent: string,
  newTitle: string,
  newContent: string,
  contextRadius = 3
): RevisionDiffResult {
  const titleChanged = oldTitle !== newTitle;
  const titleInline = computeInlineDiff(oldTitle, newTitle);
  const oldLines = splitLines(oldContent);
  const newLines = splitLines(newContent);
  const ops = computeLineOps(oldLines, newLines);

  let addedLines = 0;
  let removedLines = 0;
  const allSideBySideRows: SideBySideDiffRow[] = [];
  const allUnifiedRows: UnifiedDiffRow[] = [];

  let idx = 0;
  while (idx < ops.length) {
    const op = ops[idx];
    if (op.type === 'equal') {
      const segs: InlineDiffSegment[] = [{ type: 'equal', text: op.line }];
      allSideBySideRows.push({
        kind: 'context',
        oldLineNumber: op.oldLineNumber,
        newLineNumber: op.newLineNumber,
        oldSegments: segs,
        newSegments: segs,
        oldType: 'equal',
        newType: 'equal',
      });
      allUnifiedRows.push({
        kind: 'context',
        oldLineNumber: op.oldLineNumber,
        newLineNumber: op.newLineNumber,
        segments: segs,
      });
      idx++;
      continue;
    }

    const removedBatch: RawLineOp[] = [];
    const addedBatch: RawLineOp[] = [];
    while (idx < ops.length && ops[idx].type !== 'equal') {
      if (ops[idx].type === 'removed') removedBatch.push(ops[idx]);
      else addedBatch.push(ops[idx]);
      idx++;
    }

    removedLines += removedBatch.length;
    addedLines += addedBatch.length;
    const pairedCount = Math.min(removedBatch.length, addedBatch.length);
    const maxCount = Math.max(removedBatch.length, addedBatch.length);

    const inlinePairs = [];
    for (let k = 0; k < pairedCount; k++) {
      inlinePairs.push(computeInlineDiff(removedBatch[k].line, addedBatch[k].line));
    }

    for (let k = 0; k < maxCount; k++) {
      const rem = removedBatch[k];
      const add = addedBatch[k];
      const inline = k < pairedCount ? inlinePairs[k] : null;
      allSideBySideRows.push({
        kind: 'change',
        oldLineNumber: rem ? rem.oldLineNumber : null,
        newLineNumber: add ? add.newLineNumber : null,
        oldSegments: rem
          ? inline
            ? inline.oldSegments
            : [{ type: 'removed', text: rem.line }]
          : null,
        newSegments: add
          ? inline
            ? inline.newSegments
            : [{ type: 'added', text: add.line }]
          : null,
        oldType: rem ? 'removed' : 'empty',
        newType: add ? 'added' : 'empty',
      });
    }

    for (let k = 0; k < removedBatch.length; k++) {
      const rem = removedBatch[k];
      const inline = k < pairedCount ? inlinePairs[k] : null;
      allUnifiedRows.push({
        kind: 'removed',
        oldLineNumber: rem.oldLineNumber,
        newLineNumber: null,
        segments: inline
          ? inline.oldSegments
          : [{ type: 'removed', text: rem.line }],
      });
    }

    for (let k = 0; k < addedBatch.length; k++) {
      const add = addedBatch[k];
      const inline = k < pairedCount ? inlinePairs[k] : null;
      allUnifiedRows.push({
        kind: 'added',
        oldLineNumber: null,
        newLineNumber: add.newLineNumber,
        segments: inline
          ? inline.newSegments
          : [{ type: 'added', text: add.line }],
      });
    }
  }

  const hasContentChanges = addedLines > 0 || removedLines > 0;
  const hasChanges = titleChanged || hasContentChanges;
  const charDelta =
    normalizeNewlines(newContent).length - normalizeNewlines(oldContent).length;

  return {
    hasChanges,
    titleChanged,
    oldTitleSegments: titleInline.oldSegments,
    newTitleSegments: titleInline.newSegments,
    addedLines,
    removedLines,
    charDelta,
    sideBySideRows: hasContentChanges
      ? collapseSideBySideContext(allSideBySideRows, contextRadius)
      : [],
    unifiedRows: hasContentChanges
      ? collapseUnifiedContext(allUnifiedRows, contextRadius)
      : [],
    allSideBySideRows,
    allUnifiedRows,
  };
}
