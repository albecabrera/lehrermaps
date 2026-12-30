export const CONTACT_PHOTO_MAX_LENGTH = 32768;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const IMAGE_EXTENSION = /\.(?:avif|gif|heic|heif|jpeg|jpg|png|webp)$/i;

// Only embedded raster images: no external requests containing pupil metadata.
export function validContactPhoto(photo) {
  if (photo === undefined || photo === '') return true;
  if (typeof photo !== 'string' || photo.length > CONTACT_PHOTO_MAX_LENGTH) return false;
  return /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo)
    || /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(photo)
    || /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(photo);
}

function decodeWithImage(file) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof URL?.createObjectURL !== 'function') {
      reject(new Error('Bildanzeige wird von diesem Browser nicht unterstützt.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Das Bildformat kann dieser Browser nicht öffnen. Bitte als JPG oder PNG speichern und erneut auswählen.'));
    };
    image.src = url;
  });
}

async function decodeFile(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return { image: bitmap, close: () => bitmap.close?.() };
    } catch {
      // Some mobile browsers cannot decode HEIC/HEIF via createImageBitmap but can via Image.
    }
  }
  const image = await decodeWithImage(file);
  return { image, close: () => {} };
}

export async function prepareContactPhoto(file) {
  if (!file || (file.type && !file.type.startsWith('image/')) || (!file.type && !IMAGE_EXTENSION.test(file.name || '')) || file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Bitte ein Bild bis 10 MB auswählen. Auf dem iPhone ggf. als JPG oder PNG exportieren.');
  }

  let decoded;
  try {
    decoded = await decodeFile(file);
  } catch (error) {
    if (error.message?.startsWith('Das Bildformat')) throw error;
    throw new Error('Das Foto konnte nicht geöffnet werden. Bitte ein anderes Bild oder eine JPG-/PNG-Version auswählen.');
  }

  try {
    const { image } = decoded;
    if (!image.width || !image.height) throw new Error('Das Foto hat keine gültigen Bildmaße.');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Die Bildverarbeitung wird von diesem Browser nicht unterstützt.');
    const size = Math.min(image.width, image.height);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 128, 128);
    context.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 128, 128);
    const photo = canvas.toDataURL('image/jpeg', 0.8);
    if (!validContactPhoto(photo)) throw new Error('Das Foto konnte nicht verarbeitet werden. Bitte ein anderes Bild auswählen.');
    return photo;
  } catch (error) {
    if (error instanceof Error && /Foto|Bild|Browser/.test(error.message)) throw error;
    throw new Error('Das Foto konnte nicht verarbeitet werden. Bitte ein anderes Bild auswählen.');
  } finally {
    decoded.close();
  }
}
