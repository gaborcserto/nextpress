import "server-only";

const maxActiveImageProcessing = 2;
let activeImageProcessing = 0;

export function acquireImageProcessingSlot() {
  if (activeImageProcessing >= maxActiveImageProcessing) {
    return false;
  }

  activeImageProcessing++;

  return true;
}

export function releaseImageProcessingSlot() {
  activeImageProcessing--;
}
