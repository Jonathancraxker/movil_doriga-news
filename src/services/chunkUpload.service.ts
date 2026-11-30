import axios from 'axios';
import { Preferences } from '@capacitor/preferences';

const API_URL = 'https://api-doriga.onrender.com/api';
const CHUNK_SIZE = 128 * 1024; // 128 KB por bloque para progreso granular y reanudación rápida

export interface UploadCheckpoint {
  uploadId: string;
  lastConfirmedChunk: number;
  totalChunks: number;
}

/**
 * Convierte un DataURL (base64 de Camera/Galería) a Blob binario real (.jpg o .png)
 */
export const dataUrlToBlob = (dataUrl: string): { blob: Blob; ext: 'jpg' | 'png'; mimeType: string } => {
  const [header, base64Data] = dataUrl.split(',');
  const isPng = header.includes('image/png');
  const mimeType = isPng ? 'image/png' : 'image/jpeg';
  const ext = isPng ? 'png' : 'jpg';

  const byteString = atob(base64Data);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }

  return { blob: new Blob([ab], { type: mimeType }), ext, mimeType };
};

/**
 * Genera una huella determinística del archivo para recuperar checkpoints tras caída de red
 */
const computeFileHash = (dataUrl: string, size: number, userId: number): string => {
  const sample = `${userId}_${size}_${dataUrl.slice(0, 120)}_${dataUrl.slice(-120)}`;
  let hash = 0;
  for (let i = 0; i < sample.length; i++) {
    hash = (hash << 5) - hash + sample.charCodeAt(i);
    hash |= 0;
  }
  return `file_${userId}_${size}_${Math.abs(hash).toString(16)}`;
};

/**
 * Sube una imagen en fragmentos multipart/form-data usando URL preasignada y checkpoints
 */
export const uploadImageChunked = async (
  dataUrl: string,
  userId: number,
  token: string,
  onProgress: (percent: number, statusText: string) => void
): Promise<string> => {
  const { blob, ext, mimeType } = dataUrlToBlob(dataUrl);
  const totalChunks = Math.max(1, Math.ceil(blob.size / CHUNK_SIZE));
  const fileHash = computeFileHash(dataUrl, blob.size, userId);
  const fileName = `noticia_${fileHash}.${ext}`;
  const checkpointKey = `upload_cp_${fileHash}`;

  // 1. Consultar checkpoint local previo (por si hubo corte de señal)
  let localLastChunk = -1;
  const { value: savedCp } = await Preferences.get({ key: checkpointKey });
  if (savedCp) {
    try {
      const parsed: UploadCheckpoint = JSON.parse(savedCp);
      if (parsed.totalChunks === totalChunks) {
        localLastChunk = parsed.lastConfirmedChunk;
      }
    } catch {
      localLastChunk = -1;
    }
  }

  onProgress(
    localLastChunk >= 0 ? Math.round(((localLastChunk + 1) / totalChunks) * 100) : 5,
    localLastChunk >= 0
      ? `Reanudando desde checkpoint (${localLastChunk + 1}/${totalChunks})...`
      : 'Solicitando URL preasignada...'
  );

  // 2. Obtener URL preasignada y sincronizar bloques ya confirmados en servidor
  const presignRes = await axios.post(
    `${API_URL}/uploads/presign`,
    { fileHash, fileName, mimeType, totalChunks },
    { headers: { Authorization: `Bearer ${token}` } }
  );

  const { uploadId, presignedUrl, uploadedChunks = [] } = presignRes.data;

  // Determinar desde qué bloque continuar
  const serverMaxChunk = uploadedChunks.length > 0 ? Math.max(...uploadedChunks) : -1;
  const resumeFromChunk = Math.max(localLastChunk, serverMaxChunk) + 1;

  if (resumeFromChunk > 0) {
    const resumedPercent = Math.round((resumeFromChunk / totalChunks) * 100);
    onProgress(resumedPercent, `Reanudando envío desde ${resumedPercent}% (bloque ${resumeFromChunk + 1}/${totalChunks})...`);
  }

  let finalUrl = '';

  // 3. Envío secuencial multipart/form-data bloque por bloque
  for (let chunkIndex = resumeFromChunk; chunkIndex < totalChunks; chunkIndex++) {
    const start = chunkIndex * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, blob.size);
    const chunkBlob = blob.slice(start, end, mimeType);

    const formData = new FormData();
    formData.append('chunk', chunkBlob, `part_${chunkIndex}.${ext}`);
    formData.append('chunkIndex', String(chunkIndex));
    formData.append('totalChunks', String(totalChunks));
    formData.append('fileName', fileName);

    try {
      const chunkRes = await axios.post(presignedUrl, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 20000
      });

      // Guardar checkpoint inmediatamente al confirmar el bloque
      const checkpoint: UploadCheckpoint = {
        uploadId,
        lastConfirmedChunk: chunkIndex,
        totalChunks
      };
      await Preferences.set({ key: checkpointKey, value: JSON.stringify(checkpoint) });

      const percent = Math.round(((chunkIndex + 1) / totalChunks) * 100);
      onProgress(percent, `Subiendo fragmento ${chunkIndex + 1} de ${totalChunks} (${percent}%)...`);

      if (chunkRes.data?.completed && chunkRes.data?.url) {
        finalUrl = chunkRes.data.url;
      }
    } catch (err) {
      const percentSaved = Math.round((chunkIndex / totalChunks) * 100);
      throw new Error(
        `Conexión interrumpida al ${percentSaved}%. Checkpoint guardado en bloque ${chunkIndex}/${totalChunks}; vuelve a presionar Publicar para reanudar sin reiniciar.`
      );
    }
  }

  // 4. Limpiar checkpoint al completar con éxito
  await Preferences.remove({ key: checkpointKey });
  return finalUrl;
};