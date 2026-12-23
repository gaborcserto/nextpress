import "server-only";

function colorTableLength(flags: number) {
  return flags & 128 ? 3 * (2 << (flags & 7)) : 0;
}

function endOfSubBlocks(bytes: Buffer, offset: number) {
  while (offset < bytes.length) {
    const length = bytes[offset++];

    if (length === 0) {
      return offset;
    }

    offset += length;
  }

  throw new Error("Truncated GIF data");
}

/** Validates an image descriptor that starts after its separator and returns where its data ends. */
function imageFrameEnd(bytes: Buffer, offset: number) {
  const left = bytes.readUInt16LE(offset);
  const top = bytes.readUInt16LE(offset + 2);
  const width = bytes.readUInt16LE(offset + 4);
  const height = bytes.readUInt16LE(offset + 6);

  if (
    !width ||
    !height ||
    left + width > bytes.readUInt16LE(6) ||
    top + height > bytes.readUInt16LE(8)
  ) {
    throw new Error("GIF frame exceeds the image canvas");
  }

  return endOfSubBlocks(
    bytes,
    offset + 10 + colorTableLength(bytes[offset + 8]),
  );
}

/** Reads an extension at `start`; graphics controls and the standard loop extension are kept, other application data is dropped. */
function readExtension(bytes: Buffer, start: number) {
  const label = bytes[start + 1];
  const end = endOfSubBlocks(bytes, start + 2);
  const retained =
    (label === 0xf9 && end - start === 8) ||
    (label === 0xff &&
      end - start === 19 &&
      bytes[start + 2] === 11 &&
      bytes[start + 14] === 3 &&
      bytes[start + 15] === 1 &&
      ["NETSCAPE2.0", "ANIMEXTS1.0"].includes(
        bytes.toString("latin1", start + 3, start + 14),
      ));

  if (!retained && label !== 0xff && label !== 0xfe) {
    throw new Error("Unsupported GIF extension");
  }

  return { end, retained };
}

// Retain the original palettes, image data, graphics controls, and standard
// loop extension. Re-quantizing composited frames can change their colors.
export function stripGifMetadata(bytes: Buffer) {
  let offset = 13 + colorTableLength(bytes[10]);
  const output = [bytes.subarray(0, offset)];

  while (offset < bytes.length) {
    const start = offset++;
    const block = bytes[start];

    if (block === 0x3b) {
      output.push(bytes.subarray(start, offset));

      return Buffer.concat(output);
    }

    if (block === 0x2c && offset + 9 < bytes.length) {
      offset = imageFrameEnd(bytes, offset);
      output.push(bytes.subarray(start, offset));
      continue;
    }

    if (block !== 0x21 || offset + 2 >= bytes.length) {
      break;
    }

    const extension = readExtension(bytes, start);

    if (extension.retained) {
      output.push(bytes.subarray(start, extension.end));
    }

    offset = extension.end;
  }

  throw new Error("Invalid GIF block stream");
}
