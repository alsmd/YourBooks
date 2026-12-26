import { MAX_IMAGE_BYTES } from '../../core/api/library.models';

const ACCEPTED_IMAGES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SIDE = 1800;

async function jpeg(source: CanvasImageSource, width: number, height: number): Promise<File> {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Este navegador não conseguiu preparar a foto.');

  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .87));
  if (!blob || blob.size > MAX_IMAGE_BYTES) {
    throw new Error('Escolha uma foto JPEG, PNG ou WebP de até 8 MiB.');
  }
  return new File([blob], 'capa.jpg', { type: 'image/jpeg' });
}

function expectedSignature(type: string, bytes: Uint8Array): boolean {
  if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === 'image/png') return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  return String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
}

export async function prepareImage(file: File): Promise<File> {
  if (file.size < 1 || (file.type && !file.type.startsWith('image/'))) {
    throw new Error('Selecione uma imagem da capa do livro.');
  }

  if (ACCEPTED_IMAGES.has(file.type) && file.size <= MAX_IMAGE_BYTES) {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (expectedSignature(file.type, header)) return file;
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return await jpeg(image, image.naturalWidth, image.naturalHeight);
  } catch {
    throw new Error('Não foi possível ler a imagem. Escolha uma foto JPEG, PNG ou WebP.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function captureFrame(video: HTMLVideoElement): Promise<File> {
  if (!video.videoWidth || !video.videoHeight || video.readyState < 2) {
    throw new Error('Aguarde a câmera ficar pronta antes de tirar a foto.');
  }
  return jpeg(video, video.videoWidth, video.videoHeight);
}
