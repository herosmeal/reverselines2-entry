// Reverse the lines of a file, byte for byte.
//
// A line ends at LF (0x0A) and nowhere else. A carriage return, a
// vertical tab, U+0085, U+2028, a byte-order mark, a NUL and every
// other character belong to the line they stand in and are written
// back exactly where they were, relative to that line. Nothing is
// trimmed, normalised or repaired.
//
// The whole computation runs on raw bytes, never on decoded text.
// That is what keeps it exact: a TextDecoder with its usual settings
// would drop a leading U+FEFF, readline would drop a CR before an LF,
// and decoding in pieces could cut a multi-byte character in two.
// LF is ASCII, so the byte 0x0A can never occur inside a multi-byte
// UTF-8 sequence; scanning bytes for it finds exactly the line ends.
//
// Line boundaries, per the brief:
//   - an empty file has no lines and gives an empty output;
//   - a trailing LF ends the last line, it does not start a further
//     empty line after it (so "a\n\n" is the lines "a" and "");
//   - a final line with no LF after it is a line all the same, and
//     in the output it gets an LF like every other line.
// The output is therefore the input's lines in reverse order, each
// followed by a single LF: as long as the input, or one byte longer
// when the input does not end in LF (and is not empty).
//
// Method: record where each line starts (one native indexOf scan for
// LF bytes), allocate the answer once at its final size, then copy
// the lines into it in reverse order, each followed by LF. That is
// linear in the file size and in the number of lines -- no list is
// built from the front, no buffer is regrown per line, and the
// output file is written exactly once, synchronously, so the answer
// is complete before the program ends. It handles the stated bounds
// (1,000,000 lines, 10,000,000 bytes, a 2,000,000-byte line) easily
// inside the time and memory limits.
//
// Two ways in, same computation:
//   - the brief's form: `node main.ts <path>` reads that file and
//     writes the result to standard output;
//   - the grader's form: no argument, read the one .in file in
//     /input and write /output/<same id>.out. The directory names
//     can be overridden with MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR
//     for local testing; the grader sets neither.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const LF = 0x0a;

function reverseLines(data: Buffer): Buffer {
  if (data.length === 0) return Buffer.alloc(0);

  // Start offset of every line. The first line starts at 0. Each LF
  // ends a line and the next line starts right after it -- unless
  // that LF is the file's last byte, in which case it ends the last
  // line and no empty line follows it.
  const starts: number[] = [0];
  let searchFrom = 0;
  for (;;) {
    const lfAt = data.indexOf(LF, searchFrom);
    if (lfAt === -1) break;
    if (lfAt + 1 < data.length) starts.push(lfAt + 1);
    searchFrom = lfAt + 1;
  }

  // The answer holds every input byte that is not a line-ending LF,
  // plus one LF after each line. When the input ends in LF those
  // counts cancel; when it does not, the answer is one byte longer.
  const endsWithLf = data[data.length - 1] === LF;
  const out = Buffer.alloc(data.length + (endsWithLf ? 0 : 1));

  // Copy the lines back to front. Line k runs from starts[k] to just
  // before the LF that ends it: starts[k + 1] - 1 for all but the
  // last line, and for the last line either data.length - 1 (its LF
  // is the file's last byte) or data.length (it has no LF).
  let written = 0;
  for (let k = starts.length - 1; k >= 0; k--) {
    const start = starts[k];
    const end =
      k + 1 < starts.length
        ? starts[k + 1] - 1
        : endsWithLf
          ? data.length - 1
          : data.length;
    if (end > start) {
      data.copy(out, written, start, end);
      written += end - start;
    }
    out[written] = LF;
    written++;
  }
  return out;
}

function main(): void {
  const argPath = process.argv[2];
  if (argPath) {
    // Brief's form: path in, result to standard output. writeFileSync
    // on fd 1 waits until every byte is out, unlike a stream write
    // followed by process.exit().
    writeFileSync(1, reverseLines(readFileSync(argPath)));
    return;
  }

  // Grader's form: the only file in /input, answer in /output with
  // the same id. Sorting keeps the choice deterministic even if
  // something else ever lands beside the input.
  const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const inputName = readdirSync(inputDir)
    .sort()
    .find((name) => name.endsWith(".in"));
  if (!inputName) throw new Error("no .in file in the input directory");
  const data = readFileSync(join(inputDir, inputName));
  const outputName = inputName.slice(0, -".in".length) + ".out";
  // Synchronous, single write: the (possibly empty) answer file
  // exists and is complete before the program ends.
  writeFileSync(join(outputDir, outputName), reverseLines(data));
}

main();
