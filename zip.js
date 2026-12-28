// Gera um .zip sem compressão (as fotos já são comprimidas), sem bibliotecas externas.
const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABELA_CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function criarZip(arquivos) {
  const enc = new TextEncoder(), partes = [], central = [];
  let pos = 0;
  const bloco = (campos) => {
    const v = new DataView(new ArrayBuffer(campos.reduce((s, c) => s + c[0], 0)));
    let o = 0;
    for (const [tam, val] of campos) {
      if (tam === 2) v.setUint16(o, val, true); else v.setUint32(o, val, true);
      o += tam;
    }
    return new Uint8Array(v.buffer);
  };
  const agora = new Date();
  const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
  const dia = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
  for (const { nome, dados } of arquivos) {
    const n = enc.encode(nome);
    const b = new Uint8Array(dados instanceof Blob ? await dados.arrayBuffer() : enc.encode(dados));
    const crc = crc32(b);
    const comum = [[2, 20], [2, 0x800], [2, 0], [2, hora], [2, dia], [4, crc], [4, b.length], [4, b.length], [2, n.length], [2, 0]];
    partes.push(bloco([[4, 0x04034b50], ...comum]), n, b);
    central.push(bloco([[4, 0x02014b50], [2, 20], ...comum, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]), n);
    pos += 30 + n.length + b.length;
  }
  const tamCentral = central.reduce((s, p) => s + p.length, 0);
  const fim = bloco([[4, 0x06054b50], [2, 0], [2, 0], [2, arquivos.length], [2, arquivos.length], [4, tamCentral], [4, pos], [2, 0]]);
  return new Blob([...partes, ...central, fim], { type: "application/zip" });
}
