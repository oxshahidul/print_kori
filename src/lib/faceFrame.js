/**
 * Automatic passport / photo framing.
 *
 * Uses MediaPipe's bundled BlazeFace short-range detector (loaded from the
 * site's own /public assets, so nothing is uploaded and no internet is needed
 * after the page has loaded). If the detector cannot run or no face is found,
 * a safe centred framing is returned instead of guessing a crop.
 */

let detectorPromise = null;
let detectorFailed = false;

function assetBase() {
  const base = import.meta.env.BASE_URL || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

async function createDetector() {
  const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const wasmPath = `${assetBase()}mediapipe/wasm`;
  const modelPath = `${assetBase()}blaze_face_short_range.tflite`;
  const vision = await FilesetResolver.forVisionTasks(wasmPath);
  return FaceDetector.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: modelPath,
      delegate: 'CPU',
    },
    runningMode: 'IMAGE',
    minDetectionConfidence: 0.4,
    minSuppressionThreshold: 0.3,
  });
}

async function getDetector() {
  if (detectorFailed) return null;
  if (!detectorPromise) {
    detectorPromise = createDetector().catch((error) => {
      detectorFailed = true;
      detectorPromise = null;
      if (import.meta.env.DEV) {
        console.warn('[photo] Face detector unavailable:', error?.message || error);
      }
      return null;
    });
  }
  return detectorPromise;
}

function loadDetectableImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => resolve({ image, url });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not load this photo for face detection.'));
    };
    image.src = url;
  });
}

/**
 * Detects the largest/most confident face in a photo blob.
 * Returns { x, y, width, height, score } in source pixel coordinates, or null.
 */
export async function detectFace(blob) {
  if (!blob) return null;
  const detector = await getDetector();
  if (!detector) return null;
  let loaded = null;
  try {
    loaded = await loadDetectableImage(blob);
    const { image } = loaded;
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) return null;
    const result = detector.detect(image);
    const detections = Array.isArray(result?.detections) ? result.detections : [];
    const faces = detections
      .map((item) => {
        const box = item?.boundingBox;
        if (!box || !(box.width > 0) || !(box.height > 0)) return null;
        const score = Number(item?.categories?.[0]?.score ?? item?.score ?? 0) || 0;
        const area = box.width * box.height;
        return {
          x: box.originX,
          y: box.originY,
          width: box.width,
          height: box.height,
          score,
          area,
        };
      })
      .filter(Boolean)
      .filter((face) => face.area >= width * height * 0.008);
    if (!faces.length) return null;
    faces.sort((a, b) => b.score * Math.sqrt(b.area) - a.score * Math.sqrt(a.area));
    return faces[0];
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn('[photo] Face detection failed:', error?.message || error);
    }
    return null;
  } finally {
    if (loaded?.url) URL.revokeObjectURL(loaded.url);
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Solves the object-position percentage that puts an image point (fraction
 * 0..1) at the requested target fraction of the cell, given the current zoom.
 */
function solvePositionPercent(zoom, cellSize, coverSize, imageFraction, targetFraction) {
  const denominator = cellSize - zoom * coverSize;
  if (Math.abs(denominator) < 1e-6) return 50;
  const numerator = targetFraction * cellSize - zoom * coverSize * imageFraction;
  return clamp((numerator / denominator) * 100, 0, 100);
}

const FALLBACK_FRAME = { zoom: 1, posX: 50, posY: 35, detected: false };

/**
 * Converts a detected face into the zoom / posX / posY controls used by
 * PhotoSheet so the face sits naturally in a passport, stamp, custom-size or
 * enlarged single photo cell.
 */
export function computeAutoFrame({
  imageWidth,
  imageHeight,
  face,
  cellWidthMm,
  cellHeightMm,
  minZoom = 1,
  maxZoom = 2,
}) {
  if (!face || !imageWidth || !imageHeight || !cellWidthMm || !cellHeightMm) {
    return { ...FALLBACK_FRAME };
  }
  const cellRatio = cellWidthMm / cellHeightMm;
  const coverScale = Math.max(cellWidthMm / imageWidth, cellHeightMm / imageHeight);
  const displayedWidth = imageWidth * coverScale;
  const displayedHeight = imageHeight * coverScale;

  // Passport-style: the (tight) detector face box should be about 44% of
  // the cell width / 46% of the height, so the full head incl. hair sits at
  // ~65% of the height with shoulders visible instead of a cropped close-up.
  const landscapeCell = cellRatio > 1.15;
  const targetFaceWidth = landscapeCell ? 0.36 : 0.44;
  const targetFaceHeight = landscapeCell ? 0.44 : 0.46;
  const targetCenterX = 0.5;
  const targetCenterY = landscapeCell ? 0.46 : 0.44;

  const faceWidthFraction = face.width / imageWidth;
  const faceHeightFraction = face.height / imageHeight;
  if (!(faceWidthFraction > 0) || !(faceHeightFraction > 0)) {
    return { ...FALLBACK_FRAME };
  }

  const zoomForWidth = (targetFaceWidth * cellWidthMm) / (faceWidthFraction * displayedWidth);
  const zoomForHeight = (targetFaceHeight * cellHeightMm) / (faceHeightFraction * displayedHeight);
  // Fit inside both limits; never zoom out below the cover baseline.
  let zoom = Math.min(zoomForWidth, zoomForHeight);
  if (!Number.isFinite(zoom)) zoom = 1;
  zoom = clamp(zoom, minZoom, maxZoom);
  zoom = Math.round(zoom * 100) / 100;

  const faceCenterX = (face.x + face.width / 2) / imageWidth;
  const faceCenterY = (face.y + face.height / 2) / imageHeight;

  const posX = solvePositionPercent(zoom, cellWidthMm, displayedWidth, faceCenterX, targetCenterX);
  const posY = solvePositionPercent(zoom, cellHeightMm, displayedHeight, faceCenterY, targetCenterY);

  return {
    zoom,
    posX: Math.round(posX),
    posY: Math.round(posY),
    detected: true,
    faceCenterX: Math.round(faceCenterX * 100),
    faceCenterY: Math.round(faceCenterY * 100),
  };
}

/** Convenience: detect + compute in one call. */
export async function autoFramePhoto(blob, cellWidthMm, cellHeightMm) {
  const face = await detectFace(blob);
  if (!face) return { ...FALLBACK_FRAME };
  const loaded = await loadDetectableImage(blob);
  try {
    const width = loaded.image.naturalWidth || loaded.image.width;
    const height = loaded.image.naturalHeight || loaded.image.height;
    return computeAutoFrame({
      imageWidth: width,
      imageHeight: height,
      face,
      cellWidthMm,
      cellHeightMm,
    });
  } finally {
    URL.revokeObjectURL(loaded.url);
  }
}
