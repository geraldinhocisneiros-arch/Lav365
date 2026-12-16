/** Reduz a foto no aparelho (máx. 1600px, JPEG) para caber no limite e economizar dados móveis. Só no navegador. */
export async function reduzirImagem(arquivo: File): Promise<Blob> {
  const bmp = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("falha ao processar a foto"))), "image/jpeg", 0.8),
  );
}
