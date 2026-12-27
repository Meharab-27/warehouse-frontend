/** Reads barcodes from the camera, with the browser's reader where it has one. */
type Reader = (video: HTMLVideoElement) => Promise<string | undefined>;
type Detector = {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
};
type DetectorClass = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats: () => Promise<string[]>;
};
const formats = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "itf",
  "qr_code",
];
async function builtIn(): Promise<Reader | undefined> {
  const Native = (window as unknown as { BarcodeDetector?: DetectorClass })
    .BarcodeDetector;
  if (!Native) return;
  const known = await Native.getSupportedFormats().catch((): string[] => []);
  const wanted = formats.filter((f) => known.includes(f));
  if (!wanted.includes("ean_13") || !wanted.includes("code_128")) return;
  const detector = new Native({ formats: wanted });
  return async (video) => (await detector.detect(video))[0]?.rawValue;
}
async function bundled(): Promise<Reader> {
  const z = await import("@zxing/library");
  const reader = new z.MultiFormatReader();
  reader.setHints(
    new Map<number, unknown>([
      [
        z.DecodeHintType.POSSIBLE_FORMATS,
        [
          z.BarcodeFormat.EAN_13,
          z.BarcodeFormat.EAN_8,
          z.BarcodeFormat.UPC_A,
          z.BarcodeFormat.UPC_E,
          z.BarcodeFormat.CODE_128,
          z.BarcodeFormat.CODE_39,
          z.BarcodeFormat.ITF,
          z.BarcodeFormat.QR_CODE,
        ],
      ],
      [z.DecodeHintType.TRY_HARDER, true],
    ]),
  );
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    const width = Math.min(960, video.videoWidth),
      scale = width / video.videoWidth;
    const height = Math.round(video.videoHeight * scale);
    if (!context || !width || !height) return;
    canvas.width = width;
    canvas.height = height;
    context.drawImage(video, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);
    const grey = new Uint8ClampedArray(width * height);
    for (let i = 0; i < grey.length; i++)
      grey[i] =
        (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8;
    try {
      const source = new z.RGBLuminanceSource(grey, width, height);
      return reader
        .decodeWithState(new z.BinaryBitmap(new z.HybridBinarizer(source)))
        .getText();
    } catch {
      return; // No code in this frame.
    }
  };
}
export type Camera = {
  stop: () => void;
  /** Turns the light on or off. Missing when the camera has none. */
  light?: (on: boolean) => Promise<void>;
};
/** Shows the camera in `video` and reports each code it sees. */
export async function openCamera(
  video: HTMLVideoElement,
  found: (code: string) => void,
): Promise<Camera> {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new Error("This browser can’t use the camera here.");
  const media = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: "environment" },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  });
  let timer: ReturnType<typeof setTimeout> | undefined,
    stopped = false;
  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    for (const track of media.getTracks()) track.stop();
    video.srcObject = null;
  };
  try {
    video.srcObject = media;
    await video.play();
    const read = (await builtIn()) ?? (await bundled());
    let last = "",
      seen = 0;
    const look = async () => {
      if (stopped) return;
      const code = await read(video).catch(() => undefined);
      const now = Date.now();
      if (code) {
        // One label held in view is one scan until it leaves for a moment.
        if (code !== last || now - seen > 1200) found(code);
        last = code;
        seen = now;
      }
      if (!stopped) timer = setTimeout(look, 90);
    };
    void look();
  } catch (e) {
    stop();
    throw e;
  }
  const [track] = media.getVideoTracks();
  const capabilities = track.getCapabilities?.() as
    | { torch?: boolean }
    | undefined;
  return {
    stop,
    light: capabilities?.torch
      ? (on) =>
          track.applyConstraints({
            advanced: [{ torch: on } as MediaTrackConstraintSet],
          })
      : undefined,
  };
}

let audio: AudioContext | undefined;
/** Browsers allow sound only after a tap, so call this from one. */
export function readySound() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // The scan still works without sound.
  }
}
/** A rising chirp for a good scan and a low buzz for a bad one. */
export function signal(good: boolean) {
  navigator.vibrate?.(good ? 60 : [90, 60, 90]);
  if (!audio || audio.state !== "running") return;
  const now = audio.currentTime;
  const notes = good ? [1046, 1568] : [196, 165];
  notes.forEach((pitch, i) => {
    if (!audio) return;
    const tone = audio.createOscillator(),
      level = audio.createGain();
    const start = now + i * (good ? 0.07 : 0.14),
      length = good ? 0.09 : 0.14;
    tone.type = good ? "sine" : "square";
    tone.frequency.value = pitch;
    level.gain.setValueAtTime(good ? 0.2 : 0.07, start);
    level.gain.exponentialRampToValueAtTime(0.001, start + length);
    tone.connect(level).connect(audio.destination);
    tone.start(start);
    tone.stop(start + length);
  });
}
